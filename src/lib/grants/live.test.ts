import { expect, test } from "vitest";
import { summaryOf } from "../testing";
import { matchingGrants } from "./list";
import { entryClosed, isLive, nextDeadline, todayInBrussels } from "./live";
import { sampleGrants } from "./samples";
import type { Grant } from "./types";

const noon = new Date("2026-12-21T12:00:00Z");
/** Already 22 December in Brussels. */
const lateEvening = new Date("2026-12-21T23:30:00Z");

const listedIds = (grants: Grant[], now: Date) =>
  matchingGrants(grants.map(summaryOf), {}, null, now).map(({ id }) => id);

test("today follows Brussels in winter and summer", () => {
  expect(todayInBrussels(noon)).toBe("2026-12-21");
  expect(todayInBrussels(lateEvening)).toBe("2026-12-22");
  expect(todayInBrussels(new Date("2026-06-30T22:30:00Z"))).toBe("2026-07-01");
});

test("samples cover the cases the pages show", () => {
  const grants = sampleGrants(noon);
  const today = todayInBrussels(noon);

  expect(grants.length).toBeGreaterThanOrEqual(30);
  expect(new Set(grants.map((grant) => grant.id)).size).toBe(grants.length);
  expect(grants.every((grant) => /^[a-z0-9._-]+$/.test(grant.id))).toBe(true);
  expect(new Set(grants.map((grant) => grant.kind))).toEqual(
    new Set(["topic", "cascade", "external"]),
  );
  expect(grants.some((grant) => grant.deadlines.length === 0)).toBe(true);
  expect(grants.some((grant) => grant.deadlines.includes(today))).toBe(true);
  expect(grants.some((grant) => grant.continuous)).toBe(true);
  expect(grants.some((grant) => entryClosed(grant, noon))).toBe(true);
  expect(grants.some((grant) => grant.budgetEur === null)).toBe(true);
  expect(grants.filter((grant) => isLive(grant, noon)).length).toBeGreaterThan(25);
  expect(grants.filter((grant) => !isLive(grant, noon)).length).toBeGreaterThan(0);
});

test("two-stage stays but entry is closed", () => {
  const grant: Grant = {
    ...sampleGrants(noon)[0]!,
    portalStatus: "open",
    twoStage: true,
    deadlines: ["2026-11-01", "2027-04-01"],
  };

  expect(listedIds([grant], noon)).toEqual([grant.id]);
  expect(nextDeadline(grant, noon)).toBe("2027-04-01");
  expect(entryClosed(grant, noon)).toBe(true);
  // Entry is still open on the day of the first date, and for one-stage calls.
  expect(entryClosed({ ...grant, deadlines: ["2026-12-21", "2027-04-01"] }, noon)).toBe(false);
  expect(entryClosed({ ...grant, twoStage: false }, noon)).toBe(false);
  expect(entryClosed({ ...grant, deadlines: [] }, noon)).toBe(false);
  // With more than two dates nobody can tell which stage is open.
  const three = ["2026-11-01", "2027-04-01", "2027-09-01"];
  expect(entryClosed({ ...grant, deadlines: three }, noon)).toBe(false);
  expect(entryClosed({ ...grant, deadlines: ["2026-11-01"] }, noon)).toBe(false);
});

test("the late hour closes what was due that day", () => {
  const count = (now: Date) => sampleGrants(noon).filter((grant) => isLive(grant, now)).length;
  expect(count(lateEvening)).toBeLessThan(count(noon));
});
