import { type Finish, fromLeft, type Opening } from "../world/masonry.ts";
import type { Site } from "../world/site.ts";

const DADO = 1.12;
const RAIL = 0.06;

export interface Lining {
  readonly dado: Finish;
  readonly wall: Finish;
  readonly wood: number;
  readonly thick: number;
}

export interface LinedWall {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly reach: number;
  readonly low: number;
  readonly high: number;
  readonly openings: readonly Opening[];
}

export function lineWall({ stone }: Site, { x, z, turn, reach, low, high, openings }: LinedWall, { dado, wall, wood, thick }: Lining): void {
  const rail = low + DADO;
  const holes = openings.toSorted(fromLeft);
  stone.within(x, 0, z, turn, () => {
    stone.pierced({ x0: -reach, x1: reach, y0: low, y1: rail }, holes.map((opening) => ({ ...opening, h: Math.min(opening.h, rail - opening.y) })).filter(({ h }) => h > 0), dado, null);
    stone.pierced({ x0: -reach, x1: reach, y0: rail, y1: high }, holes.map((opening) => ({ ...opening, y: Math.max(opening.y, rail), h: opening.y + opening.h - Math.max(opening.y, rail) })), wall, null);
    for (const { x: middle, y, w, h } of holes) stone.pierced({ x0: middle - w / 2, x1: middle + w / 2, y0: y, y1: y + h }, [{ x: middle, y, w, h }], wall, { depth: thick, color: wood });
    if (openings.length === 0) stone.relief(0, rail - RAIL / 2, reach * 2, RAIL, 0.03, wood);
  });
}
