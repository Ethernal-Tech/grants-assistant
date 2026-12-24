// The filters as they stand in the address, which anyone can type into.
import { areaFilters } from "./areas";
import { knownProgrammeIds } from "./programmes";
import { later, undated } from "./timeline";
import type { GrantKind, GrantQuery } from "./types";

export const maxTextLength = 200;
/** One filter entry for every grant whose programme has no name here. */
export const otherProgramme = "other";

const kinds: readonly GrantKind[] = ["topic", "cascade", "external", "eit"];
const statuses = ["open", "forthcoming"] as const;
const sorts = ["deadline", "budget", "newest"] as const;

function oneOf<T extends string>(allowed: readonly T[], value: string | undefined): T | undefined {
  return allowed.find((item) => item === value);
}

export function parseQuery(params: URLSearchParams): GrantQuery {
  const value = (name: string) => params.get(name) ?? undefined;
  const query: GrantQuery = {};

  const text = value("text")?.trim().slice(0, maxTextLength);
  // Without a letter or digit there is nothing to search for, and every grant would show.
  if (text && /[\p{L}\p{N}]/u.test(text)) query.text = text;

  const programme = value("programme");
  if (programme === otherProgramme) query.programmeNotIn = knownProgrammeIds;
  else if (oneOf(knownProgrammeIds, programme)) query.programmeId = programme;

  const kind = oneOf(kinds, value("kind"));
  if (kind) query.kind = kind;
  const area = oneOf([...areaFilters, "all" as const], value("area"));
  if (area) query.area = area;
  const status = oneOf(statuses, value("status"));
  if (status) query.status = status;
  const sort = oneOf(sorts, value("sort"));
  if (sort) query.sort = sort;

  const month = value("month");
  if (month === later || month === undated || (month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month))) {
    query.month = month;
  }

  const page = value("page");
  if (page && /^[1-9]\d*$/.test(page) && Number.isSafeInteger(Number(page))) {
    query.page = Number(page);
  }

  return query;
}

/** The address of one page of the list with the same filters, and a grant in the side window. */
export function listHref(query: GrantQuery, page: number, grant?: string): string {
  const params = new URLSearchParams();
  const programme = query.programmeNotIn ? otherProgramme : query.programmeId;
  for (const [name, value] of Object.entries({
    text: query.text,
    area: query.area,
    programme,
    kind: query.kind,
    status: query.status,
    month: query.month,
    sort: query.sort,
    page: page > 1 ? String(page) : undefined,
    grant,
  })) {
    if (value) params.set(name, value);
  }
  return params.size ? `/?${params}` : "/";
}
