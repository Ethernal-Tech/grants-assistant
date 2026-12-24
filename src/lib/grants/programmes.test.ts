import { expect, test } from "vitest";
import { programmeName } from "./programmes";

test("programmeName knows Horizon Europe", () => {
  expect(programmeName("43108390")).toBe("Horizon Europe");
});

test("programmeName falls back", () => {
  expect(programmeName("1")).toBe("Other EU programme");
  expect(programmeName(null)).toBe("Other EU programme");
  expect(programmeName("constructor")).toBe("Other EU programme");
});
