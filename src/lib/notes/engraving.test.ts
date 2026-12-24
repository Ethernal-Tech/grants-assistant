import { expect, test } from "vitest";
import { engrave, paperOf } from "./engraving";

const money = (max: number | null, budgetEur: number | null = null) => ({
  minContributionEur: null,
  maxContributionEur: max,
  budgetEur,
});

test("the colour goes by the amount that the note shows", () => {
  expect(paperOf(money(null))).toBe("paper-grey");
  expect(paperOf(money(99_999, 1e9))).toBe("paper-red");
  expect(paperOf(money(100_000))).toBe("paper-blue");
  expect(paperOf(money(null, 5_000_000))).toBe("paper-green");
  expect(paperOf(money(null, 3e9))).toBe("paper-purple");
});

test("a grant always has the same pattern, and nearly always one of its own", () => {
  expect(engrave("topic-a")).toEqual(engrave("topic-a"));
  const all = Array.from({ length: 200 }, (_, i) => engrave(`topic-${i}`));
  expect(new Set(all.map(({ rosette, band }) => rosette + band)).size).toBeGreaterThan(195);
  for (const { rosette, band } of all) {
    expect(rosette + band).not.toMatch(/NaN|Infinity/);
    const [start, end] = [rosette.slice(1).split("L")[0], rosette.split("L").at(-1)];
    expect(end).toBe(start);
  }
});
