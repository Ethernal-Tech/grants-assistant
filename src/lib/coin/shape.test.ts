import { expect, test } from "vitest";
import { areas } from "@/lib/grants/areas";
import { coinOf, firstRow, metal, piecesOf, piles } from "./shape";

test("each grant has its own place on the coin, however many there are", () => {
  for (const count of [0, 1, 5, 33, 599, 1500]) {
    const { places, radius } = coinOf(count);
    expect(places).toHaveLength(count);
    for (const [i, a] of places.entries()) {
      expect(Math.hypot(a.x, a.y)).toBeLessThan(1);
      const near = places.slice(i + 1).filter((b) => Math.hypot(a.x - b.x, a.y - b.y) < radius * 1.7);
      expect(near).toEqual([]);
    }
  }
  const signs = coinOf(599).places.filter((place) => place.metal === metal.gold).length;
  expect(signs).toBeGreaterThan(70);
});

test("a pile is as high as its area has grants", () => {
  const pieces = piecesOf([{ areas: ["ai", "energy"] }, { areas: null }, { areas: ["energy"] }]);
  expect(pieces.slice(0, 3).map(({ owner, extra }) => [owner, extra])).toEqual([
    [0, false],
    [1, false],
    [2, false],
  ]);
  const energy = pieces.filter(({ pile }) => piles[pile] === "energy");
  expect(energy.map(({ level }) => level).sort()).toEqual([0, 1]);
  expect(pieces.filter(({ extra }) => extra)).toHaveLength(1);
  expect(new Set(piles).size).toBe(areas.length + 1);
  expect(piles[firstRow]).toBe("open");
});
