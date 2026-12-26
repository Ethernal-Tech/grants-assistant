import { z } from "zod";
import type { Grant, PortalResult } from "../grants/types";
import { identify, normalise, rowsOfFile, type Identity } from "./normalise";
import { identitySchema, searchPageSchema } from "./schema";

const SEARCH = "https://api.tech.ec.europa.eu/search-api/prod/rest/search?apiKey=SEDIA&text=***&pageSize=100";
const DETAILS = "https://ec.europa.eu/info/funding-tenders/opportunities/data/topicDetails/";
/** Every call the portal ever had, more than 100 MB. Read only when the search does not answer. */
const FILE = "https://ec.europa.eu/info/funding-tenders/opportunities/data/referenceData/grantsTenders.json";
const FILE_DAYS = 7;
const FILE_MS = 4 * 60_000;
const STATUSES = ["31094501", "31094502"];
// Sorting by deadline repeats some rows and omits others, so each query sorts by a key unique to it.
const QUERIES = [
  { name: "topics and external", types: ["1", "2"], sort: "identifier" },
  { name: "cascade", types: ["8"], sort: "callccm2Id" },
];
const PARALLEL = 4;
const ATTEMPTS = 3;
const REQUEST_MS = 60_000;
// Far more than usual, because the portal has slow days.
const TOTAL_MS = 15 * 60_000;

function reason(error: unknown): string {
  if (error instanceof z.ZodError) {
    return `unexpected shape at ${error.issues.map((i) => i.path.join(".")).join(", ")}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/** `topicsAt` is when the saved topics are from. A file of the portal that is older is not read. */
export async function fetchCurrentGrants(
  fetchFn: typeof fetch = fetch,
  topicsAt: Date | null = null,
): Promise<PortalResult> {
  const stopAt = Date.now() + TOTAL_MS;
  const errors: string[] = [];

  async function ask<T>(
    url: string,
    read: (response: Response) => Promise<T>,
    { init, ms = REQUEST_MS }: { init?: () => RequestInit; ms?: number } = {},
  ): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const left = stopAt - Date.now();
      if (left <= 0) throw new Error("the 15 minute limit was reached");
      // Not AbortSignal.timeout, whose clock tests cannot drive.
      const controller = new AbortController();
      const timer = setTimeout(
        () => controller.abort(new Error("the request timed out")),
        Math.min(ms, left),
      );
      try {
        const response = await fetchFn(url, { ...init?.(), signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await read(response);
      } catch (error) {
        if (attempt === ATTEMPTS) throw error;
        await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
      } finally {
        clearTimeout(timer);
      }
    }
  }

  const getJson = (url: string, options?: { init?: () => RequestInit; ms?: number }) =>
    ask<unknown>(url, (response) => response.json(), options);

  function searchRequest({ types, sort }: (typeof QUERIES)[number]): RequestInit {
    const body = new FormData();
    const parts = {
      query: { bool: { must: [{ terms: { type: types } }, { terms: { status: STATUSES } }] } },
      languages: ["en"],
      sort: { field: sort, order: "ASC" },
    };
    for (const [name, value] of Object.entries(parts)) {
      body.set(name, new Blob([JSON.stringify(value)], { type: "application/json" }));
    }
    return { method: "POST", body };
  }

  async function search(query: (typeof QUERIES)[number]) {
    const rows: unknown[] = [];
    // A repeated row can stand in for a missing one, so only distinct rows are counted.
    const distinct = new Set<string>();
    let total: number | undefined;
    // A row withdrawn between two pages shifts the later ones, so one is never fetched.
    let shifted = false;
    let answered = true;
    for (let page = 1; ; page++) {
      try {
        const data = searchPageSchema.parse(
          await getJson(`${SEARCH}&pageNumber=${page}`, { init: () => searchRequest(query) }),
        );
        if (total !== undefined && data.totalResults !== total) shifted = true;
        total = data.totalResults;
        for (const row of data.results) {
          rows.push(row);
          const seen = identitySchema.safeParse(row).data;
          if (seen?.reference) distinct.add(`${seen.reference}|${seen.metadata.esDA_IngestDate[0]}`);
        }
        if (data.results.length === 0 || rows.length >= total) break;
      } catch (error) {
        errors.push(`${query.name} search, page ${page}: ${reason(error)}`);
        // One missing page makes the whole answer unusable.
        answered = false;
        break;
      }
    }
    const arrived = total !== undefined && distinct.size >= total;
    if (!arrived && total !== undefined) {
      errors.push(`${query.name} search: ${distinct.size} of ${total} rows arrived`);
    }
    if (shifted) errors.push(`${query.name} search: the total changed between pages`);
    return { rows, answered, complete: arrived && !shifted };
  }

  /** The topics that are open or coming, as rows of the search. */
  async function topicsOfFile(): Promise<{ rows: unknown[]; changed: string } | null> {
    try {
      // The portal tells the date only when it is asked for nothing else.
      const header = await ask(FILE, async ({ headers }) => headers.get("last-modified"), {
        init: () => ({ method: "HEAD" }),
      });
      const changed = Date.parse(header ?? "");
      if (!(changed > Date.now() - FILE_DAYS * 86_400_000)) {
        throw new Error(`it is too old (${header ?? "no date"})`);
      }
      if (topicsAt && changed < topicsAt.getTime()) {
        throw new Error(`it is older than the saved calls (${header})`);
      }
      const rows = rowsOfFile(await getJson(FILE, { ms: FILE_MS }));
      return { rows, changed: new Date(changed).toISOString() };
    } catch (error) {
      errors.push(`file of the portal: ${reason(error)}`);
      return null;
    }
  }

  let rows: unknown[] = [];
  let complete = true;
  let answered = true;
  for (const query of QUERIES) {
    const result = await search(query);
    rows.push(...result.rows);
    complete &&= result.complete;
    answered = result.answered;
    // The other search is not worth waiting for.
    if (!answered) break;
  }
  // An answer that is only incomplete is worth another try later, and the file is not.
  const fromFile = answered ? null : await topicsOfFile();
  if (fromFile) {
    rows = fromFile.rows;
    complete = true;
  }

  let unreadable = 0;
  const newest = new Map<string, Identity & { row: unknown }>();
  for (const row of rows) {
    const identity = identify(row);
    if (!identity) {
      unreadable++;
      const reference = identitySchema.safeParse(row).data?.reference.slice(0, 80);
      errors.push(`row without a usable id (reference ${reference || "unknown"})`);
      continue;
    }
    const kept = newest.get(identity.id);
    if (!kept || identity.ingested > kept.ingested) newest.set(identity.id, { ...identity, row });
  }

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date());
  // The portal leaves years-old calls without a deadline marked open.
  const staleBefore = new Date(Date.parse(today) - 365 * 86_400_000).toISOString().slice(0, 10);
  const seenIds: string[] = [];
  const grants: Grant[] = [];
  const topics: { row: unknown; id: string; identifier: string }[] = [];
  for (const { id, kind, row } of newest.values()) {
    try {
      const grant = normalise(row);
      const last = grant.deadlines.at(-1);
      const stale = !grant.continuous && grant.opensOn !== null && grant.opensOn < staleBefore;
      if (last ? last < today : stale) continue;
      seenIds.push(id);
      if (kind === "topic") topics.push({ row, id, identifier: grant.identifier });
      else grants.push(grant);
    } catch (error) {
      // Still on the portal: a row we cannot read must not look withdrawn.
      seenIds.push(id);
      errors.push(`${id}: ${reason(error)}`);
    }
  }

  let failedDetails = 0;
  const queue = topics.values();
  // The workers share one iterator, so each topic is taken once.
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (const { row, id, identifier } of queue) {
        try {
          const detail = await getJson(`${DETAILS}${encodeURIComponent(identifier.toLowerCase())}.json`);
          grants.push(normalise(row, detail));
        } catch (error) {
          failedDetails++;
          errors.push(`${id}: detail failed, ${reason(error)}`);
        }
      }
    }),
  );

  return {
    grants,
    seenIds,
    complete: Date.now() < stopAt && complete,
    topicsFrom: fromFile?.changed ?? null,
    unreadable,
    failedDetails,
    errors,
  };
}
