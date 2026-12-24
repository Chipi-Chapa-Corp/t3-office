import { BOARDS } from "../../cityPlan.ts";
import type { Opening } from "../../masonry.ts";
import { awning, signBand } from "../../shopfront.ts";
import type { Site } from "../../site.ts";
import { drape } from "../ornaments.ts";

export const TRADE = { coral: 0xc4553f, mustard: 0xc08a2c, teal: 0x2b7276, plum: 0x6b4264 } as const;
export const COLOURS = Object.values(TRADE);
const POLE = 0xb58b4a;
const BLIND = { above: 0.06, wider: 0.5, out: 0.1 } as const;

export function nameBoard(site: Site, name: (typeof BOARDS)[number], x: number, y: number, w: number, z: number, color: number, h = w / 8): void {
  signBand(site, BOARDS.indexOf(name), x, y, w, h, z, color);
}

export function shade(site: Site, { x, w }: Opening, top: number, color: number): void {
  site.within(x, 0, BLIND.out, 0, () => awning(site, w + BLIND.wider, top + BLIND.above, color));
}

export function banner({ stone }: Site, x: number, top: number, z: number, w: number, h: number, color: number): void {
  stone.box(x, top, z, w + 0.24, 0.06, 0.06, POLE);
  drape(stone, x - w / 2, top, z, w, h, color);
}

export function gonfalon(site: Site, x: number, y: number, z: number, color: number): void {
  const { stone } = site;
  stone.box(x, y, z, 0.09, 3.2, 0.09, POLE);
  stone.tube(x, y + 3.2, z, 0.26, 0.09, 0.02, 6, POLE);
  banner(site, x, y + 2.95, z + 0.08, 0.95, 1.9, color);
}
