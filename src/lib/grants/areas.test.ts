import { expect, test } from "vitest";
import { areaGroups, areas, areaText, isInArea, otherAreas, tidyAreas } from "./areas";

test("every area is in one group, except the open one", () => {
  const grouped = Object.values(areaGroups).flatMap((group) => [...group.areas]);
  expect([...grouped, "open"].sort()).toEqual([...areas].sort());
  expect(isInArea(["space"], "space")).toBe(true);
  expect(isInArea(["ai", "chips"], "deep-tech")).toBe(true);
  expect(isInArea(["ai"], "deep-tech")).toBe(false);
  expect(isInArea(null, "digital")).toBe(false);
  expect([null, [], ["ai" as const]].map((one) => isInArea(one, otherAreas))).toEqual([true, true, false]);
});

test("a grant has three areas at most, and open stands alone", () => {
  expect(tidyAreas(["ai", "ai", "space", "health", "energy"])).toEqual(["ai", "space", "health"]);
  expect(tidyAreas(["open", "ai"])).toEqual(["ai"]);
  expect(tidyAreas(["open"])).toEqual(["open"]);
  expect(tidyAreas([])).toEqual([]);
});

test("the areas are said in words", () => {
  expect(areaText(["ai"])).toBe("Area: AI and data");
  expect(areaText(["chips", "ai"])).toBe("Areas: Chips, quantum and photonics; AI and data");
  expect(areaText(["open"])).toBe("Open to any area");
  expect(areaText([])).toBeNull();
  expect(areaText(null)).toBeNull();
});
