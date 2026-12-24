// Banknotes for the grants: a colour for the money, and a pattern that no other grant has.
import type { Grant } from "@/lib/grants/types";

type Money = Pick<Grant, "minContributionEur" | "maxContributionEur" | "budgetEur">;

/** From the smallest. The names are classes in globals.css. */
export const papers = [
  { name: "paper-red", below: 100_000, label: "under €100k" },
  { name: "paper-blue", below: 1_000_000, label: "€100k to €1m" },
  { name: "paper-orange", below: 5_000_000, label: "€1m to €5m" },
  { name: "paper-green", below: 20_000_000, label: "€5m to €20m" },
  { name: "paper-yellow", below: 100_000_000, label: "€20m to €100m" },
  { name: "paper-purple", below: Infinity, label: "over €100m" },
] as const;
export const noPaper = { name: "paper-grey", label: "not published" } as const;

/** By the amount that the note shows: for one project, or else for the whole call. */
export function paperOf({ minContributionEur: min, maxContributionEur: max, budgetEur }: Money): string {
  const amount = max ?? min ?? budgetEur;
  if (amount === null) return noPaper.name;
  return papers.find(({ below }) => amount < below)!.name;
}

function numbers(text: string) {
  let state = 2166136261;
  for (const letter of text) state = Math.imul(state ^ letter.codePointAt(0)!, 16777619);
  return (count: number) => {
    state = Math.imul(state ^ (state >>> 15), 2246822507) ^ Math.imul(state ^ (state >>> 13), 3266489909);
    return (state >>> 0) % count;
  };
}

const path = (points: [number, number][]) =>
  `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;

/** One line that goes around until it meets its start, in a square of 200. */
function rosette(next: (count: number) => number): string {
  const rounds = [5, 7, 8, 9, 11][next(5)]!;
  // Without a common divisor, or it would close too soon.
  const loops = [31, 37, 41, 43, 47, 53][next(6)]!;
  const deep = 24 + next(26);
  const waves = 3 + next(6);
  const steps = loops * 14;
  return path(
    Array.from({ length: steps + 1 }, (_, i) => {
      const angle = (i / steps) * Math.PI * 2 * rounds;
      const wide = 99 - deep - 7 + deep * Math.cos((angle * loops) / rounds) + 7 * Math.cos(angle * waves);
      return [100 + wide * Math.cos(angle), 100 + wide * Math.sin(angle)];
    }),
  );
}

/** Lines that cross each other, in a box of 600 by 100. */
function band(next: (count: number) => number): string {
  const [long, short] = [2 + next(3), 5 + next(5)];
  return Array.from({ length: 9 }, (_, line) =>
    path(
      Array.from({ length: 61 }, (_, i) => {
        const at = (i / 60) * Math.PI * 2;
        const wave = 26 * Math.sin(at * long + line * 0.22) + 13 * Math.sin(at * short - line * 0.35);
        return [i * 10, 50 + wave * (1 - line * 0.09)];
      }),
    ),
  ).join("");
}

export function engrave(id: string): { rosette: string; band: string } {
  const next = numbers(id);
  return { rosette: rosette(next), band: band(next) };
}
