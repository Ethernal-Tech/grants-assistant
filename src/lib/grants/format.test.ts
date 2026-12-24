import { expect, test } from "vitest";
import { daysLeft, formatDate, formatEuro, formatFunding } from "./format";

test("unknown amounts are never zero", () => {
  expect(formatEuro(null)).toBe("Not published");
  expect(formatFunding(null, null)).toBe("Not published");
  expect(formatEuro(4_000_000)).toBe("€4,000,000");
});

test("funding per project uses the limits that exist", () => {
  expect(formatFunding(500_000, 1_000_000)).toBe("€500,000 to €1,000,000");
  expect(formatFunding(60_000, 60_000)).toBe("€60,000");
  expect(formatFunding(null, 60_000)).toBe("Up to €60,000");
  expect(formatFunding(60_000, null)).toBe("From €60,000");
});

test("dates and days left follow Brussels", () => {
  // 23:30 UTC is already the next day in Brussels.
  const now = new Date("2027-03-04T23:30:00Z");
  expect(formatDate("2027-03-05")).toBe("5 March 2027");
  expect(daysLeft("2027-03-05", now)).toBe(0);
  expect(daysLeft("2027-04-05", now)).toBe(31);
});
