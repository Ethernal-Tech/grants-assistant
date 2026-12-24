// The only place for the rules on which grants are live.
import type { Grant } from "./types";

// en-CA writes dates as YYYY-MM-DD.
const brusselsDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Brussels",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Deadlines are dates on the portal's side of the clock, so "today" is Brussels's. */
export function todayInBrussels(now: Date): string {
  return brusselsDate.format(now);
}

/** The first deadline from today on. */
export function nextDeadline(grant: Pick<Grant, "deadlines">, now: Date): string | null {
  const today = todayInBrussels(now);
  return grant.deadlines.find((date) => date >= today) ?? null;
}

/** The portal leaves many calls marked open after their last deadline, so dates count too. */
export function isLive(grant: Pick<Grant, "deadlines" | "portalStatus">, now: Date): boolean {
  if (grant.portalStatus === "closed") return false;
  return grant.deadlines.length === 0 || nextDeadline(grant, now) !== null;
}

/** A two-stage call past its first date takes no new applicants. More dates tell nothing. */
export function entryClosed(grant: Pick<Grant, "deadlines" | "twoStage">, now: Date): boolean {
  const [first] = grant.deadlines;
  return grant.twoStage && grant.deadlines.length === 2 && first! < todayInBrussels(now);
}

/** For grants that were suggested or saved earlier: why it is too late to apply, if it is. */
export function entryNote(
  grant: Pick<Grant, "deadlines" | "portalStatus" | "twoStage">,
  now: Date,
): string | null {
  if (!isLive(grant, now)) return "This grant has closed since.";
  if (entryClosed(grant, now)) {
    return "Stage 2, invited applicants only. New applicants can no longer enter.";
  }
  return null;
}
