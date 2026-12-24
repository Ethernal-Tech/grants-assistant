// The filters, the order and the pages of the list.
import type { GrantSummary, SearchWords } from "../data";
import { isInArea } from "./areas";
import { entryClosed, isLive, nextDeadline } from "./live";
import type { GrantQuery } from "./types";
import { splitWords } from "./words";

const PAGE = 30;
const MOST_WORDS = 20;

/** Nobody new can apply: greyed, and after the others. */
export const isQuiet = (grant: GrantSummary, now: Date) => grant.cancelled || entryClosed(grant, now);

/**
 * Does each word start a word of the grant? Otherwise "ai" would also find "maintain". A single
 * character has to be the whole word, or it would match nearly everything.
 */
function matches(grant: GrantSummary, wanted: string[], words: SearchWords | null): boolean {
  if (wanted.length === 0) return true;
  const { identifier, title, callTitle, keywords, opening } = grant;
  // Until the words are loaded, the start of the description stands in for them.
  const own = splitWords([identifier, title, callTitle, ...keywords, opening].join(" ")).join(" ");
  const text = ` ${own} ${words?.[grant.id] ?? ""} `;
  return wanted.every((word) => text.includes(word.length > 1 ? ` ${word}` : ` ${word} `));
}

/** Unknown values last, whatever the order. */
function compare(a: string | number | null, b: string | number | null, direction: 1 | -1): number {
  if (a === null || b === null) return Number(a === null) - Number(b === null);
  if (a === b) return 0;
  return a < b ? -direction : direction;
}

export interface GrantPage {
  items: GrantSummary[];
  total: number;
  page: number;
  pages: number;
}

/** What the filters leave, in order. The month is left out, so that its filter can count. */
export function matchingGrants(
  grants: GrantSummary[],
  q: GrantQuery,
  words: SearchWords | null,
  now: Date,
): GrantSummary[] {
  const wanted = [...new Set(splitWords(q.text ?? ""))].slice(0, MOST_WORDS);
  const { area } = q;
  const found = grants.filter((grant) => {
    if (!isLive(grant, now)) return false;
    if (area && area !== "all" && !isInArea(grant.areas, area)) return false;
    if (q.programmeId && grant.programmeId !== q.programmeId) return false;
    if (q.programmeNotIn && grant.programmeId && q.programmeNotIn.includes(grant.programmeId)) {
      return false;
    }
    if (q.kind && grant.kind !== q.kind) return false;
    if (q.status && grant.portalStatus !== q.status) return false;
    return matches(grant, wanted, words);
  });
  const order = (a: GrantSummary, b: GrantSummary) => {
    if (q.sort === "budget") return compare(a.budgetEur, b.budgetEur, -1);
    if (q.sort === "newest") return compare(a.opensOn, b.opensOn, -1);
    return compare(nextDeadline(a, now), nextDeadline(b, now), 1);
  };
  found.sort(
    (a, b) =>
      Number(isQuiet(a, now)) - Number(isQuiet(b, now)) ||
      order(a, b) ||
      a.title.localeCompare(b.title, "en") ||
      (a.id < b.id ? -1 : 1),
  );
  return found;
}

export const pageOf = (found: GrantSummary[], page = 1): GrantPage => ({
  items: found.slice((page - 1) * PAGE, page * PAGE),
  total: found.length,
  page,
  pages: Math.ceil(found.length / PAGE),
});
