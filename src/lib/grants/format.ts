// How grant facts read on screen, so the list and the details say the same.
import { todayInBrussels } from "./live";
import type { Grant, GrantKind } from "./types";

export const kindLabels: Record<GrantKind, string> = {
  topic: "EU call",
  cascade: "Sub-grant from an EU project",
  external: "Outside-EU programme",
  eit: "EIT call",
};

export const notPublished = "Not published";

const euro = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const shortFormat = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumSignificantDigits: 3,
});
/** For the list, such as "€2.5M". The details have the exact amount. */
export const shortEuro = (amount: number) => shortFormat.format(amount);

const dates = {
  long: new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }),
  short: new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }),
};

/** An unknown amount is never shown as zero. */
export function formatEuro(amount: number | null): string {
  return amount === null ? notPublished : euro.format(amount);
}

/** The funding one project can get, from whichever limits the call states. */
export const formatFunding = (min: number | null, max: number | null) =>
  funding(min, max, euro.format);
export const shortFunding = (min: number | null, max: number | null) =>
  funding(min, max, shortEuro);

function funding(
  min: number | null,
  max: number | null,
  format: (amount: number) => string,
): string {
  if (min === null && max === null) return notPublished;
  if (min === null) return `Up to ${format(max!)}`;
  if (max === null) return `From ${format(min)}`;
  return format(min) === format(max) ? format(min) : `${format(min)} to ${format(max)}`;
}

/** What one project gets, or else the money of the whole call. Null when neither is published. */
export function moneyOf({
  minContributionEur: min,
  maxContributionEur: max,
  budgetEur,
}: Pick<Grant, "minContributionEur" | "maxContributionEur" | "budgetEur">): string | null {
  if (min !== null || max !== null) return `${shortFunding(min, max)} for one project`;
  return budgetEur === null ? null : `${shortEuro(budgetEur)} for the whole call`;
}

/** Takes YYYY-MM-DD and gives, for example, "5 March 2027", or "5 Mar 2027". */
export function formatDate(date: string, style: keyof typeof dates = "long"): string {
  return dates[style].format(new Date(`${date}T00:00:00Z`));
}

/** Whole days from today in Brussels until the date: 0 means today. */
export function daysLeft(date: string, now: Date): number {
  return Math.round((Date.parse(date) - Date.parse(todayInBrussels(now))) / 86_400_000);
}
