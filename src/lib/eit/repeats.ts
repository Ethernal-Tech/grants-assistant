// EIT puts many of its calls on the EU portal too, under a slightly different name.
import type { Grant } from "../grants/types";

type Named = Pick<Grant, "title" | "deadlines">;

const small = new Set(["a", "an", "and", "at", "by", "for", "in", "of", "on", "the", "to"]);
const wordsOf = (title: string) =>
  new Set((title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => !small.has(word)));

/** They share a deadline, and every word of the shorter title is in the longer one. */
function isAlike(a: Named, b: Named): boolean {
  if (!a.deadlines.some((date) => b.deadlines.includes(date))) return false;
  const [short, long] = [wordsOf(a.title), wordsOf(b.title)].sort((x, y) => x.size - y.size);
  return short!.size > 0 && short!.isSubsetOf(long!);
}
const isSame = (a: Named, b: Named) =>
  isAlike(a, b) && wordsOf(a.title).size === wordsOf(b.title).size;

/** The calls that are not on the EU portal. EIT also lists some twice; the first one stays. */
export function withoutRepeats<T extends Named>(calls: T[], onPortal: Named[]): T[] {
  const single: T[] = [];
  for (const call of calls) {
    if (!single.some((other) => isSame(call, other))) single.push(call);
  }
  const repeats = new Set<T>();
  for (const project of onPortal) {
    const same = single.filter((call) => isSame(call, project));
    const alike = same.length > 0 ? same : single.filter((call) => isAlike(call, project));
    // A title such as "Call for Proposals 2026" can fit several calls. Twice is better than hidden.
    if (alike.length === 1) repeats.add(alike[0]!);
  }
  return single.filter((call) => !repeats.has(call));
}
