// Where the pieces of the big coin lie: rows inside, with a euro sign in them, and three rings around.
import type { GrantSummary } from "@/lib/data";
import { areaGroups, isInArea, otherAreas, type AreaFilter } from "@/lib/grants/areas";

/** What a piece is made of. */
export const metal = { base: 0, gold: 1, silver: 2 } as const;

export interface Place {
  x: number;
  y: number;
  /** Towards the visitor. */
  z: number;
  metal: number;
}
/** The coin reaches from -1 to 1. */
export interface Coin {
  places: Place[];
  /** Of one piece. */
  radius: number;
}

function lay(wide: number): { rings: Place[]; inner: Place[]; edge: number } {
  const rings: Place[] = [];
  let edge = 1;
  for (let i = 0; i < 3 && edge > wide * 1.5; i++) {
    const r = edge - wide / 2;
    const count = Math.max(1, Math.floor((2 * Math.PI * r) / (wide * 1.01)));
    for (let k = 0; k < count; k++) {
      const angle = (k / count) * Math.PI * 2 + i * 0.7;
      rings.push({ x: r * Math.cos(angle), y: r * Math.sin(angle), z: 0.035, metal: metal.silver });
    }
    edge -= wide * 1.05;
  }
  edge -= wide * 0.85;
  const inner: Place[] = [];
  const reach = Math.ceil(edge / (wide * 0.85)) + 1;
  for (let row = -reach; row <= reach; row++) {
    for (let k = -reach; k <= reach; k++) {
      const x = (k + (row & 1) / 2) * wide;
      const y = row * wide * 0.866;
      if (Math.hypot(x, y) < edge) inner.push({ x, y, z: 0, metal: metal.base });
    }
  }
  inner.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  return { rings, inner, edge };
}

/** As large as the pieces can be, when each grant has one. */
export function coinOf(count: number): Coin {
  let wide = 0.9;
  let laid = lay(wide);
  while (laid.rings.length + laid.inner.length < count) laid = lay((wide *= 0.995));
  const { rings, inner, edge } = laid;
  // Only a few are too many, and they are missed least at the border between the two parts.
  const places = [...rings.slice(0, count), ...inner.slice(0, Math.max(0, count - rings.length))];
  for (const place of places) {
    if (place.metal !== metal.base) continue;
    const [x, y] = [place.x / edge, place.y / edge];
    const [fromMiddle, angle] = [Math.hypot(x - 0.125, y), Math.abs(Math.atan2(y, x - 0.125))];
    const arc = fromMiddle > 0.465 && fromMiddle < 0.695 && angle > 0.82;
    const bar = Math.abs(Math.abs(y) - 0.165) < 0.046 && x > -0.78 && x < 0.22;
    if (arc || bar) Object.assign(place, { metal: metal.gold, z: 0.065 });
  }
  return { places, radius: wide / 2 };
}

/** One pile for each area, in two rows on a wide screen. */
export const piles: readonly AreaFilter[] = [
  ...areaGroups.digital.areas,
  ...areaGroups["deep-tech"].areas,
  "open",
  ...areaGroups.industries.areas,
  otherAreas,
];
export const firstRow = areaGroups.digital.areas.length + areaGroups["deep-tech"].areas.length;

export interface Piece {
  /** Its grant, by number. */
  owner: number;
  pile: number;
  /** In the pile, from below. */
  level: number;
  /** A grant of more than one area has more pieces. They are seen only in the piles. */
  extra: boolean;
}

export function piecesOf(grants: Pick<GrantSummary, "areas">[]): Piece[] {
  const heights = piles.map(() => 0);
  const first: Piece[] = [];
  const more: Piece[] = [];
  grants.forEach(({ areas }, owner) => {
    piles.forEach((area, pile) => {
      if (!isInArea(areas, area)) return;
      const extra = first.length > owner;
      (extra ? more : first).push({ owner, pile, level: heights[pile]!++, extra });
    });
  });
  // The first ones have the numbers of their grants.
  return [...first, ...more];
}
