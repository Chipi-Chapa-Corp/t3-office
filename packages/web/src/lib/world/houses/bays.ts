import type { Bulge } from "./groundPlan.ts";
import type { House } from "./house.ts";
import { BLANK, type Finish, type Opening } from "../masonry.ts";
import { IRON, surround } from "./ornaments.ts";
import { DOOR_ZONE, type Site, STOREY } from "../site.ts";

export interface Level {
  readonly y: number;
  readonly h: number;
  readonly sill: number;
  readonly hole: number;
}

export interface Bay extends Bulge {
  readonly levels: readonly Level[];
  readonly cap: "slab" | "hip" | "balcony";
}

export const BAY_CLEAR = 2.32;

export function alcoveBehind({ x, half, out }: Bulge, y: number): Opening {
  return { x, y, w: (half + out) * 2 - 0.1, h: BAY_CLEAR };
}

export function reaches({ levels }: Bay, top: number): boolean {
  const { y, h } = levels.at(-1)!;
  return y + h > top - 0.1;
}

export function upperLevels(from: number, to: number, sillAt = 0.72, hole = 1.6): Level[] {
  return Array.from({ length: to - from + 1 }, (_, i) => ({ y: DOOR_ZONE + (from + i - 1) * STOREY, h: STOREY, sill: sillAt, hole }));
}

function slab({ stone, trim }: Site, { x, half, out }: Bulge, y: number, h: number, grow: number): void {
  const [a, c, front] = [half + out + grow, half + grow * 0.5, out + grow];
  for (const level of [y, y + h]) stone.quad([x - a, level, 0], [x + a, level, 0], [x + c, level, front], [x - c, level, front], "plain", trim);
  stone.quad([x - c, y, front], [x + c, y, front], [x + c, y + h, front], [x - c, y + h, front], "plain", trim);
  for (const side of [-1, 1]) stone.quad([x + side * c, y, front], [x + side * a, y, 0], [x + side * a, y + h, 0], [x + side * c, y + h, front], "plain", trim);
}

function railing({ stone }: Site, { x, half, out }: Bulge, y: number): void {
  const [a, c, front, high] = [half + out + 0.1, half + 0.05, out + 0.1, y + 0.84];
  stone.quad([x - c, y, front], [x + c, y, front], [x + c, high, front], [x - c, high, front], "rail", IRON);
  for (const side of [-1, 1]) stone.quad([x + side * a, y, 0], [x + side * c, y, front], [x + side * c, high, front], [x + side * a, high, 0], "rail", IRON);
}

export function roundBalcony(site: Site, bulge: Bulge, y: number): void {
  slab(site, bulge, y - 0.16, 0.16, 0.14);
  railing(site, bulge, y);
  site.shade.box(bulge.x, y - 0.16, bulge.out / 2, bulge.half * 2 + bulge.out, 0.16, bulge.out, 0);
}

function cap(site: Site, bay: Bay, top: number, slate: number): void {
  const { stone } = site;
  const { x, half, out } = bay;
  slab(site, bay, top - 0.02, 0.16, 0.14);
  const y = top + 0.14;
  const [a, c, front] = [half + out + 0.1, half + 0.05, out + 0.1];
  if (bay.cap === "hip") {
    const [peak, inner] = [y + 0.62, half * 0.7];
    stone.quad([x - c, y, front], [x + c, y, front], [x + inner, peak, 0], [x - inner, peak, 0], "slate", slate);
    for (const side of [-1, 1]) stone.quad([x + side * a, y, 0], [x + side * c, y, front], [x + side * inner, peak, 0], [x + side * inner, peak, 0], "slate", slate);
  } else if (bay.cap === "balcony") railing(site, bay, y);
}

export function raiseBay(site: Site, house: House, bay: Bay, slate: number): void {
  const { stone, shade, trim } = site;
  const { x, half, out, levels } = bay;
  const { b, rnd, glazing, sash } = house;
  const finish: Finish = { ...house.finish, plan: BLANK };
  const wing = out * Math.SQRT2;
  const [low, high] = [levels[0]!.y, levels.at(-1)!];
  const top = high.y + high.h;
  if (low > 0) {
    slab(site, bay, low - 0.12, 0.16, 0.08);
    if (b.sign < 0) for (const side of [-1, 1]) stone.relief(x + side * half * 0.8, low - 0.56, 0.14, 0.44, out * 0.7, trim);
  }
  for (const level of levels) {
    site.alcoves.push({ ...site.stance.at(x, level.y, 0), half, out, sill: level.sill, hole: level.hole });
    const seed = rnd();
    const face = (width: number, hole: number) => {
      const opening: Opening = { x: 0, y: level.y + level.sill, w: hole, h: level.hole, arch: 0 };
      stone.pierced({ x0: -width / 2, x1: width / 2, y0: level.y, y1: level.y + level.h }, [opening], finish, { depth: 0.1, color: trim });
      site.glaze(opening, -0.1, { width: 3, sill: 0.7, seed }, glazing, sash);
      surround(site, opening, 0.08, 0.04);
      stone.relief(0, opening.y - 0.08, width, 0.08, 0.1, trim);
      stone.relief(0, level.y + level.h - 0.2, width, 0.12, 0.05, trim);
    };
    stone.within(x, 0, out, 0, () => face(half * 2, half * 1.42));
    for (const side of [-1, 1]) stone.within(x + side * (half + out / 2), 0, out / 2, (side * Math.PI) / 4, () => face(wing, wing * 0.62));
  }
  cap(site, bay, top, slate);
  shade.box(x, low, out / 2, half * 2 + out, top - low, out, 0);
}

export function openLeaves({ stone }: Site, { x, y, w, h }: Opening, color: number, turn: number): void {
  for (const side of [-1, 1]) {
    stone.within(x + side * (w / 2 - 0.02), 0, -0.04, side * (Math.PI - turn), () => {
      stone.quad([0, y + 0.03, 0], [(side * w) / 2 - 0.02, y + 0.03, 0], [(side * w) / 2 - 0.02, y + h - 0.03, 0], [0, y + h - 0.03, 0], "pane", color, [2, 1, 0, 0.99]);
    });
  }
}

