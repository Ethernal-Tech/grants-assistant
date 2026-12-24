import type { Grant, GrantDocument, GrantKind, PortalStatus } from "../grants/types";
import { cleanHtml } from "./html";
import {
  detailSchema,
  documentsSchema,
  fileCallSchema,
  fileKindSchema,
  fileSchema,
  identitySchema,
  rowSchema,
} from "./schema";

const KINDS: Record<string, Exclude<GrantKind, "eit">> = { "1": "topic", "2": "external", "8": "cascade" };
const STATUSES: Record<string, PortalStatus> = {
  "31094501": "forthcoming",
  "31094502": "open",
  "31094503": "closed",
};
const PORTAL = "https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/";

export interface Identity {
  id: string;
  kind: GrantKind;
  /** Milliseconds, to pick the newest of repeated rows */
  ingested: number;
}

/** `null` when the row has no id that is safe to store and to put in an address. */
export function identify(row: unknown): Identity | null {
  const parsed = identitySchema.safeParse(row);
  if (!parsed.success) return null;
  const { metadata } = parsed.data;
  const kind = KINDS[metadata.type[0] ?? ""];
  if (!kind) return null;
  const field = { topic: "identifier", cascade: "callccm2Id", external: "callIdentifier" } as const;
  const key = metadata[field[kind]][0]?.toLowerCase() ?? "";
  if (!/^[a-z0-9._-]*[a-z0-9][a-z0-9._-]*$/.test(key)) return null;
  const ingested = Date.parse(metadata.esDA_IngestDate[0] ?? "");
  return { id: `${kind}-${key}`, kind, ingested: Number.isNaN(ingested) ? 0 : ingested };
}

function day(value: string): string {
  const date = value.slice(0, 10);
  const time = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date) : NaN;
  // The round trip refuses days a month does not have.
  if (Number.isNaN(time) || !new Date(time).toISOString().startsWith(date)) {
    throw new Error("unreadable date");
  }
  return date;
}

/** The portal writes 0 where it publishes nothing. */
function known(value: number): number | null {
  return Number.isFinite(value) && value > 0 ? value : null;
}

function webUrl(value: string): string | null {
  const url = URL.parse(value);
  return url && (url.protocol === "http:" || url.protocol === "https:") ? url.href : null;
}

function documents(json: string | undefined): GrantDocument[] {
  if (!json) return [];
  return documentsSchema.parse(JSON.parse(json)).flatMap(({ nameDoc, docUrl }) => {
    const url = webUrl(docUrl);
    return url ? [{ title: nameDoc?.trim() || "Document", url }] : [];
  });
}

/**
 * Cascade calls often repeat one text in two fields. Each is cleaned on its own, so that an unclosed
 * comment cannot swallow the next.
 */
function joined(...fields: string[][]): string {
  return [...new Set(fields.map((field) => field[0] ?? ""))].map((html) => cleanHtml(html)).join("");
}

/** The address a search row carries opens nothing for cascade and external calls. */
function portalPage(kind: GrantKind, key: string, identifier: string): string {
  if (kind === "topic") return `${PORTAL}topic-details/${encodeURIComponent(identifier)}`;
  if (kind === "cascade") return `${PORTAL}competitive-calls-cs/${key}`;
  return `${PORTAL}prospect-details/${key}PROSPECTSEN`;
}

/** A grant from its search row alone. Throws when the row has an unexpected shape. */
function fromRow(row: unknown, { id, kind }: Identity): Grant {
  const { metadata: m } = rowSchema.parse(row);
  const identifier = m.identifier[0];
  const title = ((kind === "cascade" && m.caName[0]) || m.title[0])?.trim();
  const portalStatus = STATUSES[m.status[0] ?? ""];
  if (!identifier || !title || !portalStatus) {
    throw new Error("identifier, title or status is missing");
  }
  const euros = kind !== "topic" && (m.currency[0] ?? "EUR") === "EUR";

  return {
    id,
    kind,
    identifier,
    title,
    callTitle: (kind === "cascade" ? m.title[0] : m.callTitle[0])?.trim() || null,
    programmeId: m.frameworkProgramme[0] ?? null,
    actionTypes: m.typesOfAction,
    keywords: m.keywords,
    portalStatus,
    opensOn: m.startDate[0] ? day(m.startDate[0]) : null,
    deadlines: [...new Set(m.deadlineDate.map(day))].sort(),
    continuous: m.deadlineModel.includes("continuous"),
    twoStage: m.deadlineModel.includes("two-stage"),
    budgetEur: euros ? known(Number(m.budget[0])) : null,
    minContributionEur: null,
    maxContributionEur: null,
    expectedGrants: null,
    // Topics get their text from the detail; external rows carry none.
    descriptionHtml: kind === "cascade" ? joined(m.description, m.furtherInformation) : "",
    conditionsHtml: kind === "cascade" ? joined(m.beneficiaryAdministration, m.destinationDetails) : "",
    documents: kind === "external" ? documents(m.publicationDocuments[0]) : [],
    portalUrl: portalPage(kind, id.slice(kind.length + 1), identifier),
  };
}

function withDetail(grant: Grant, response: unknown): Grant {
  const detail = detailSchema.parse(response).TopicDetails;
  // The map can hold every topic of the call.
  const entries = Object.values(detail.budgetOverviewJSONItem?.budgetTopicActionMap ?? {})
    .flat()
    .filter((entry) => entry.action.startsWith(`${grant.identifier} - `));
  const sum = (numbers: number[]) => known(numbers.reduce((a, b) => a + b, 0));
  const published = (numbers: (number | null | undefined)[]) =>
    numbers.filter((n): n is number => typeof n === "number" && n > 0);
  const min = published(entries.map((e) => e.minContribution));
  const max = published(entries.map((e) => e.maxContribution));

  return {
    ...grant,
    continuous: grant.continuous || entries.some((e) => e.deadlineModel === "continuous"),
    twoStage: grant.twoStage || entries.some((e) => e.deadlineModel === "two-stage"),
    budgetEur: sum(entries.flatMap((e) => Object.values(e.budgetYearMap ?? {}))),
    minContributionEur: min.length ? Math.min(...min) : null,
    maxContributionEur: max.length ? Math.max(...max) : null,
    expectedGrants: sum(published(entries.map((e) => e.expectedGrants))),
    descriptionHtml: cleanHtml(detail.description ?? ""),
    conditionsHtml: cleanHtml(detail.conditions ?? ""),
  };
}

/** A call of the portal's file, written as a row of its search. */
function rowOfCall(call: unknown): unknown {
  const parsed = fileCallSchema.safeParse(call);
  // Counted as unreadable, like a search row without an id.
  if (!parsed.success) return null;
  const { data } = parsed;
  const dates = (times: number[]) => times.map((time) => new Date(time).toISOString());
  const present = (...texts: (string | null | undefined)[]) => texts.filter((text) => text != null);
  return {
    reference: data.identifier,
    metadata: {
      type: ["1"],
      identifier: [data.identifier],
      title: [data.title],
      callTitle: present(data.callTitle),
      frameworkProgramme: data.frameworkProgramme ? [String(data.frameworkProgramme.id)] : [],
      typesOfAction: (data.topicActions ?? []).map(({ description }) => description),
      keywords: present(data.identifier, data.callIdentifier, ...(data.keywords ?? [])),
      status: [String(data.status.id)],
      startDate: dates(data.plannedOpeningDateLong ? [data.plannedOpeningDateLong] : []),
      deadlineDate: dates(data.deadlineDatesLong ?? []),
    },
  };
}

/** The open and coming topics of the portal's file, as rows of its search. */
export function rowsOfFile(file: unknown): unknown[] {
  return fileSchema.parse(file).fundingData.GrantTenderObj.flatMap((call) => {
    const { data } = fileKindSchema.safeParse(call);
    const status = STATUSES[data?.status.id ?? ""];
    return data?.type === 1 && status && status !== "closed" ? [rowOfCall(call)] : [];
  });
}

export function normalise(row: unknown, detail?: unknown): Grant {
  const identity = identify(row);
  if (!identity) throw new Error("no usable id");
  const grant = fromRow(row, identity);
  return detail === undefined ? grant : withDetail(grant, detail);
}
