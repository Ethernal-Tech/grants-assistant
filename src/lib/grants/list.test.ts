import { expect, test } from "vitest";
import type { GrantSummary } from "../data";
import { baseGrant, summaryOf } from "../testing";
import { matchingGrants, pageOf } from "./list";
import type { GrantQuery } from "./types";

const now = new Date("2026-12-23T12:00:00Z");
const grant = (id: string, changes: Partial<GrantSummary> = {}): GrantSummary => ({
  ...summaryOf(baseGrant),
  id,
  title: `Title ${id}`,
  identifier: id,
  deadlines: ["2027-06-01"],
  opening: "",
  ...changes,
});
const ids = (grants: GrantSummary[], q: GrantQuery, words: Record<string, string> | null = null) =>
  matchingGrants(grants, q, words, now).map(({ id }) => id);

test("words are found where a word starts, without accents and in any order", () => {
  const grants = [
    grant("a", { title: "Artificial intelligence for č villages" }),
    grant("b", { title: "Maintain roads" }),
    grant("c", { keywords: ["Vitamin-B"], opening: "Health & food" }),
  ];
  expect(ids(grants, { text: "ai" })).toEqual([]);
  expect(ids(grants, { text: "INTEL artif" })).toEqual(["a"]);
  expect(ids(grants, { text: "vitamin-b food" })).toEqual(["c"]);
  // A single character is a whole word.
  expect(ids(grants, { text: "c" })).toEqual(["a", "c"]);
  expect(ids(grants, { text: "v" })).toEqual([]);
  expect(ids(grants, { text: "bridges" }, { b: "bridges tunnels" })).toEqual(["b"]);
});

test("every filter leaves out what does not match", () => {
  const grants = [
    grant("a", { programmeId: "43108390", kind: "topic", areas: ["ai"] }),
    grant("b", { programmeId: null, kind: "eit", areas: ["space"], portalStatus: "forthcoming" }),
    grant("c", { programmeId: "99999999", kind: "cascade", areas: [], deadlines: [] }),
    grant("closed", { portalStatus: "closed" }),
    grant("past", { deadlines: ["2026-12-22"] }),
  ];
  expect(ids(grants, {})).toEqual(["a", "b", "c"]);
  expect(ids(grants, { programmeId: "43108390" })).toEqual(["a"]);
  expect(ids(grants, { programmeNotIn: ["43108390"] })).toEqual(["b", "c"]);
  expect(ids(grants, { kind: "eit" })).toEqual(["b"]);
  expect(ids(grants, { status: "forthcoming" })).toEqual(["b"]);
  expect(ids(grants, { area: "digital" })).toEqual(["a"]);
  expect(ids(grants, { area: "other" })).toEqual(["c"]);
  expect(ids(grants, { area: "all" })).toEqual(["a", "b", "c"]);
});

test("what nobody new can apply for comes last, and unknown values after known ones", () => {
  const grants = [
    grant("invited", { twoStage: true, deadlines: ["2026-01-01", "2027-01-01"], budgetEur: 9 }),
    grant("cancelled", { cancelled: true, deadlines: ["2027-01-02"], budgetEur: 8 }),
    grant("unknown", { deadlines: [], budgetEur: null, opensOn: null }),
    grant("late", { deadlines: ["2027-09-01"], budgetEur: 5, opensOn: "2026-02-01" }),
    grant("soon", { deadlines: ["2027-02-01"], budgetEur: 3, opensOn: "2026-01-01" }),
  ];
  const last = ["invited", "cancelled"];
  expect(ids(grants, {})).toEqual(["soon", "late", "unknown", ...last]);
  expect(ids(grants, { sort: "budget" })).toEqual(["late", "soon", "unknown", ...last]);
  expect(ids(grants, { sort: "newest" }).slice(0, 3)).toEqual(["late", "soon", "unknown"]);
});

test("a page has 50 grants, and one that does not exist has none", () => {
  const grants = Array.from({ length: 40 }, (_, i) => grant(`g${i}`));
  expect(pageOf(grants, 2)).toMatchObject({ total: 40, page: 2, pages: 2 });
  expect(pageOf(grants, 2).items).toHaveLength(10);
  expect(pageOf(grants, 3).items).toEqual([]);
});
