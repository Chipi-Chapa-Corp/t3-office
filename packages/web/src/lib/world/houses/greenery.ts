import { DOOR_ZONE, type Site, type Span, STOREY } from "../site.ts";
import type { Front, House } from "./house.ts";

const LAYERS = [0.03, 0.065, 0.1] as const;
const SHORTEST = 1.2;
const NARROWEST = 0.34;
const BERTH = 0.14;
const AHEAD = 0.012;
const LEAVES = [0x4c6b34, 0x5b7a3a, 0x3f5f3a, 0x74823c] as const;

export function grow({ stone }: Site, { x0, x1, y0, y1 }: Span, seed: number, ahead: number): void {
  if (x1 - x0 < NARROWEST || y1 - y0 < SHORTEST) return;
  const color = LEAVES[Math.floor(seed * LEAVES.length)]!;
  LAYERS.forEach((out, layer) => stone.upright(x0, x1, y0, y1 - layer * 0.12, out + ahead, { kind: "ivy", color, plan: [layer, 1, 0, seed] }));
}

export function climb(site: Site, x0: number, x1: number, y0: number, y1: number, seed: number): void {
  const openings = site
    .openingsHere()
    .map((opening) => ({ x0: opening.x0 - BERTH, x1: opening.x1 + BERTH, y0: opening.y0 - BERTH, y1: opening.y1 + BERTH }))
    .filter((opening) => opening.x1 > x0 && opening.x0 < x1 && opening.y1 > y0 && opening.y0 < y1)
    .toSorted((a, b) => a.x0 - b.x0);
  let from = x0;
  for (const opening of openings) {
    grow(site, { x0: from, x1: opening.x0, y0, y1 }, seed, 0);
    from = Math.max(from, opening.x1);
  }
  grow(site, { x0: from, x1, y0, y1 }, seed, 0);
  if (openings.length > 0) grow(site, { x0, x1, y0, y1: Math.min(...openings.map((opening) => opening.y0)) }, seed, AHEAD);
}

export function climbFront(site: Site, { rnd, b }: House, { w, columns }: Front): void {
  const bay = w / columns;
  const seed = rnd();
  const side = seed < 0.5 ? -1 : 1;
  const strip = (at: number, width: number, y0: number, y1: number) => climb(site, side * at - width / 2, side * at + width / 2, y0, y1, seed);
  const reach = DOOR_ZONE + (b.floors - 1) * STOREY * (0.5 + 0.45 * rnd());
  strip(w / 2 - bay * 0.3, bay * 0.6, 0, reach);
  for (let column = 1; column < Math.min(columns, 3); column += 1) {
    const top = reach - column * 1.1;
    if (top > DOOR_ZONE + SHORTEST) strip(w / 2 - column * bay, bay, DOOR_ZONE, top);
  }
}
