import { expect, test } from "vitest";
import type { EitResult, Grant, GrantKind, PortalResult } from "../src/lib/grants/types";
import { baseGrant } from "../src/lib/testing";
import { combine } from "./combine";

const now = new Date("2026-12-23T12:00:00Z");
const many = (kind: GrantKind, count: number, changes: Partial<Grant> = {}): Grant[] =>
  Array.from({ length: count }, (_, i) => ({
    ...baseGrant,
    id: `${kind}-${i}`,
    kind,
    identifier: `${kind}-${i}`,
    title: `${kind} number${i}`,
    portalStatus: "open",
    deadlines: ["2027-06-01"],
    ...changes,
  }));
const all = [...many("topic", 250), ...many("cascade", 40)];
const calls = many("eit", 8);
const portal = (grants = all, changes: Partial<PortalResult> = {}): PortalResult => ({
  grants,
  seenIds: grants.map(({ id }) => id),
  complete: true,
  unreadable: 0,
  failedDetails: 0,
  errors: [],
  ...changes,
});
const eit = (grants = calls, changes: Partial<EitResult> = {}): EitResult => ({
  grants,
  listed: grants,
  complete: true,
  broken: false,
  errors: [],
  ...changes,
});
const last = [...all, ...calls];
const idsOf = (result: { grants: Grant[] }) => new Set(result.grants.map(({ id }) => id));

test("a grant whose details failed stays as it was, and a withdrawn one leaves", () => {
  const read = all.slice(2);
  const result = combine(portal(read, { seenIds: all.slice(1).map(({ id }) => id), failedDetails: 1 }), eit(), last, now);
  expect(result.kept).toBe(1);
  expect(idsOf(result).has("topic-1")).toBe(true);
  expect(idsOf(result).has("topic-0")).toBe(false);
  expect(result.grants).toHaveLength(last.length - 1);
  // An unreadable row could be the missing one.
  expect(idsOf(combine(portal(read, { unreadable: 1 }), eit(), last, now)).has("topic-0")).toBe(true);
});

test("what has closed since is not kept", () => {
  const closed = many("topic", 1, { id: "topic-old", deadlines: ["2026-12-22"] });
  const seen = portal(all, { seenIds: [...all, ...closed].map(({ id }) => id) });
  expect(idsOf(combine(seen, eit(), [...last, ...closed], now)).has("topic-old")).toBe(false);
});

test("calls of EIT stay when its website fails or suddenly shows few", () => {
  const none = eit([], { complete: false, broken: true });
  expect(combine(portal(), none, last, now)).toMatchObject({ kept: 8, missedEit: true });
  const few = combine(portal(), eit(calls.slice(0, 2)), last, now);
  expect(few).toMatchObject({ kept: 6, missedEit: true });
  // One that failed stays, one that left the list goes.
  const usual = combine(portal(), eit(calls.slice(2), { listed: calls.slice(1) }), last, now);
  expect(usual).toMatchObject({ kept: 1, missedEit: false });
  expect(idsOf(usual).has("eit-1")).toBe(true);
  expect(idsOf(usual).has("eit-0")).toBe(false);
});

test.each<[string, PortalResult]>([
  ["did not give everything", portal(all, { complete: false })],
  ["only 0 grants", portal([])],
  ["0 of kind cascade", portal(many("topic", 250))],
  ["details failed", portal(all, { failedDetails: 40 })],
  ["could be read", portal(all.slice(0, 100), { seenIds: all.map(({ id }) => id) })],
])("an answer that looks wrong is refused: %s", (reason, answer) => {
  expect(() => combine(answer, eit(), last, now)).toThrow(reason);
});

test("the first refresh has nothing to compare with", () => {
  expect(combine(portal(), eit(), [], now)).toMatchObject({ kept: 0, missedEit: false });
});
