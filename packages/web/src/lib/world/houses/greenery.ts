import type { Site } from "../site.ts";
import { DOOR_ZONE, STOREY } from "../site.ts";
import type { Front, House } from "./house.ts";

const LAYERS = [0.03, 0.065, 0.1] as const;
const SHORTEST = 0.4;
const LEAVES = [0x4c6b34, 0x5b7a3a, 0x3f5f3a, 0x74823c] as const;

export function climb({ stone }: Site, x0: number, x1: number, y0: number, y1: number, seed: number): void {
  const color = LEAVES[Math.floor(seed * LEAVES.length)]!;
  LAYERS.forEach((out, layer) => stone.upright(x0, x1, y0, y1 - layer * 0.12, out, { kind: "ivy", color, plan: [layer, 1, 0, seed] }));
}

export function climbFront(site: Site, { rnd, b }: House, { w, columns }: Front, hole: number): void {
  const bay = w / columns;
  const pier = bay - hole;
  const seed = rnd();
  const side = seed < 0.5 ? -1 : 1;
  const strip = (at: number, width: number, y0: number, y1: number) => climb(site, side * at - width / 2, side * at + width / 2, y0, y1, seed);
  const reach = DOOR_ZONE + (b.floors - 1) * STOREY * (0.5 + 0.45 * rnd());
  strip(w / 2 - pier * 0.45, pier * 0.9, 0, reach);
  for (let column = 1; column < Math.min(columns, 3); column += 1) {
    const top = reach - column * 1.1;
    if (top > DOOR_ZONE + SHORTEST) strip(w / 2 - column * bay, pier * 1.15, DOOR_ZONE, top);
  }
  const across = bay * (1.4 + rnd());
  strip(w / 2 - across / 2, across, DOOR_ZONE - 0.12, DOOR_ZONE + 0.62);
  if (b.floors > 3) strip(w / 2 - across * 0.4, across * 0.8, DOOR_ZONE + STOREY - 0.42, DOOR_ZONE + STOREY + 0.5);
}
