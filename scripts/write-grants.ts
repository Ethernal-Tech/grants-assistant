// Writes the grants as the files that the browser reads.
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { isGrantId, type GrantList, type GrantSummary, type SearchWords } from "../src/lib/data";
import type { Area } from "../src/lib/grants/areas";
import { htmlToText } from "../src/lib/grants/text";
import type { Grant } from "../src/lib/grants/types";
import { splitWords } from "../src/lib/grants/words";

/** One endless text must not make the search slow for everybody. */
const SEARCHED_CHARACTERS = 250_000;

export function summaryOf(grant: Grant, areas: Area[] | null): GrantSummary {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- left out of the list
  const { descriptionHtml, conditionsHtml, documents, ...rest } = grant;
  return {
    ...rest,
    areas,
    cancelled: /\bcancell?ed\b/i.test(`${grant.title}\n${grant.identifier}`),
    opening: htmlToText(descriptionHtml).replace(/\s+/g, " ").slice(0, 300),
  };
}

export function searchWords(grants: Grant[]): SearchWords {
  return Object.fromEntries(
    grants.map((grant) => {
      const text = htmlToText(grant.descriptionHtml).slice(0, SEARCHED_CHARACTERS);
      return [grant.id, [...new Set(splitWords(text))].sort().join(" ")];
    }),
  );
}

/** Replaces the whole folder, and only once everything is written. */
export async function writeGrants(
  target: string,
  grants: Grant[],
  areas: Record<string, Area[]>,
  { now, missedEit, searchDown }: { now: Date } & Pick<GrantList, "missedEit" | "searchDown">,
): Promise<void> {
  const fresh = `${target}.new`;
  await rm(fresh, { recursive: true, force: true });
  await mkdir(path.join(fresh, "grants"), { recursive: true });
  for (const grant of grants) {
    // It becomes a file name.
    if (!isGrantId(grant.id)) throw new Error("A grant has an unusable id");
    await writeFile(path.join(fresh, "grants", `${grant.id}.json`), JSON.stringify(grant));
  }
  const list: GrantList = {
    refreshedAt: now.toISOString(),
    missedEit,
    searchDown,
    grants: grants.map((grant) => summaryOf(grant, areas[grant.id] ?? null)),
  };
  await writeFile(path.join(fresh, "grants.json"), JSON.stringify(list));
  await writeFile(path.join(fresh, "words.json"), JSON.stringify(searchWords(grants)));
  await rm(target, { recursive: true, force: true });
  await rename(fresh, target);
}
