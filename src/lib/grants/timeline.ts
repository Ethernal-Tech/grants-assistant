// The months in which grants close, for the filter.
import { nextDeadline, todayInBrussels } from "./live";
import type { Grant } from "./types";

/** This month and the same one next year, with all between them. */
const MONTHS = 13;
/** What does not fit, and what has no date. */
export const later = "later";
export const undated = "none";

/** The months of the timeline, such as "2027-01". */
export function monthsFrom(now: Date): string[] {
  const [year, month] = todayInBrussels(now).split("-").map(Number) as [number, number];
  return Array.from({ length: MONTHS }, (_, i) =>
    new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0, 7),
  );
}

/** One of the months, or `later` or `undated`. */
export function monthOf(grant: Pick<Grant, "deadlines">, now: Date): string {
  const next = nextDeadline(grant, now);
  if (next === null) return undated;
  const month = next.slice(0, 7);
  return month > monthsFrom(now).at(-1)! ? later : month;
}

const long = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export function monthName(month: string): string {
  if (month === later) return "Later";
  if (month === undated) return "No date";
  return long.format(new Date(`${month}-01T00:00:00Z`));
}
