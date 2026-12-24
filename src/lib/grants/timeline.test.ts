import { expect, test } from "vitest";
import { monthName, monthOf, monthsFrom } from "./timeline";

const now = new Date("2026-12-23T12:00:00Z");
const on = (...deadlines: string[]) => ({ deadlines });

test("the months run from this month to the same one next year", () => {
  const months = monthsFrom(now);
  expect([months[0], months[1], months.at(-1)]).toEqual(["2026-12", "2027-01", "2027-12"]);
  expect(months).toHaveLength(13);
  // Already the next month in Brussels.
  expect(monthsFrom(new Date("2026-12-31T23:30:00Z"))[0]).toBe("2027-01");
});

test("a grant counts at its next deadline", () => {
  expect(monthOf(on("2026-11-01", "2027-02-02"), now)).toBe("2027-02");
  expect(monthOf(on("2027-12-31"), now)).toBe("2027-12");
  expect(monthOf(on("2028-01-01"), now)).toBe("later");
  expect(monthOf(on(), now)).toBe("none");
  expect(["2027-01", "later", "none"].map(monthName)).toEqual(["January 2027", "Later", "No date"]);
});
