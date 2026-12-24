import { BOARDS, FILM_TITLE } from "./cityPlan.ts";
import type { Finish, Masonry, Opening } from "./masonry.ts";
import type { Building } from "./plan.ts";
import { seeded } from "./random.ts";
import { AWNING, cellCentre, DOOR, type FrontStyle, planShop, REVEAL, SHOP, type Shop } from "./shopPlan.ts";
import { DOOR_ZONE, joineryOf, type Site, TRIM } from "./site.ts";

export const SIGN_ROW = 1 / (BOARDS.length + 1);
const IRON = 0x23272e;
const HEAD = DOOR.h;
const TRANSOM = 1.98;
const SILL = 0.2;
const BEAM_STEP = 1.25;
const ARM_IN = 0.03;
const CEILING = 0xcfc6b6;
const CUT_EDGE = 0x3a3230;
const CLOTHS = [0x9c3f38, 0x2f5d50, 0x2f4468, 0xb27a35, 0x7a4a5e, 0x4f6b3c] as const;

export function signBand({ stone }: Site, sign: number, x: number, y: number, w: number, h: number, z: number, color: number): void {
  stone.relief(x, y, w, h, 0.14, color, z - 0.14);
  signPaint(stone, sign, x, y, w, h, z, color);
}

export function signPaint(stone: Masonry, sign: number, x: number, y: number, w: number, h: number, z: number, color: number): void {
  stone.upright(x - w / 2, x + w / 2, y, y + h, z + 0.012, { kind: "sign", color, plan: [1 - (sign + 1) * SIGN_ROW, SIGN_ROW, 0, 0] });
}

export function awning(site: Site, w: number, y: number, color: number): void {
  const { stone, shade } = site;
  const { out, drop } = AWNING;
  const [x0, x1] = [-w / 2 + 0.2, w / 2 - 0.2];
  stone.quad([x0, y - drop, out], [x1, y - drop, out], [x1, y, 0.03], [x0, y, 0.03], "awning", color);
  stone.quad([x0, y - drop - 0.17, out], [x1, y - drop - 0.17, out], [x1, y - drop, out], [x0, y - drop, out], "awning", color, [1, 1, 0, 0]);
  for (const x of [x0, x1]) stone.quad([x, y - drop, out], [x, y - drop, 0.03], [x, y, 0.03], [x, y - 0.01, 0.05], "awning", color, [0, 1, 0, 0]);
  shade.quad([x0, y - drop, out], [x1, y - drop, out], [x1, y, 0], [x0, y, 0], "plain", 0);
  site.hang("awning_rail", 0, y, 0, [x1 - x0, 1, 1]);
  for (const x of [x0 + ARM_IN, x1 - ARM_IN]) site.hang("awning_arm", x, y, 0);
}

function doorway({ stone, glass }: Site, { x, w }: Opening, color: number): void {
  const bar = (at: number, y: number, width: number, h: number, deep: number) => stone.box(at, y, DOOR.z, width, h, deep, color);
  for (const side of [-1, 1]) bar(x + side * (w - DOOR.jamb) / 2, SHOP.floor, DOOR.jamb, HEAD - SHOP.floor, 0.12);
  for (const y of [DOOR.leaf + SHOP.floor, HEAD - 0.09]) bar(x, y, w - DOOR.jamb * 2, 0.09, 0.1);
  stone.relief(x, 0, w, SHOP.floor, 0.42, 0xb9ae9c, SHOP.front);
  glass.upright(x - w / 2 + DOOR.jamb, x + w / 2 - DOOR.jamb, DOOR.leaf + SHOP.floor + 0.09, HEAD - 0.09, DOOR.z, { kind: "plain", color: 0xffffff });
}

function shopWindow({ stone, glass }: Site, { x, y, w, h, arch = 0 }: Opening, style: FrontStyle, color: number): void {
  const z = -0.1;
  const bar = (at: number, from: number, width: number, tall: number, deep: number) => stone.box(at, from, z, width, tall, deep, color);
  const bars = style === "steel" ? Math.max(3, Math.round(w / 0.5)) : w > 1.7 ? 2 : 1;
  for (let i = 1; i < bars; i += 1) bar(x - w / 2 + (w * i) / bars, y, 0.045, h, 0.06);
  const rails = style === "steel" ? [y + h * 0.36, y + h * 0.7] : arch > 0 ? [y + h - arch - 0.05] : [TRANSOM];
  for (const rail of rails) bar(x, rail, w, 0.055, 0.07);
  for (const side of [-1, 1]) bar(x + side * (w / 2 - 0.03), y, 0.06, h, 0.08);
  bar(x, y, w, 0.07, 0.1);
  glass.upright(x - w / 2, x + w / 2, y, y + h, z, { kind: "plain", color: 0xffffff });
}

export function raiseShopfront(site: Site, b: Building): void {
  const { w, sign, wall, color } = b;
  const { stone } = site;
  const rnd = seeded(b.seed + 5);
  const shop = planShop(b);
  const { style, cells, bay, door } = shop;
  const joinery = joineryOf(b);
  const isTimber = style === "timber";
  const front = isTimber ? joinery : style === "steel" ? 0x2c3038 : wall === "stone" ? color : 0xcfc5b3;
  const frame = style === "steel" ? IRON : joinery;
  const gap = isTimber ? 0.26 : style === "steel" ? 0.16 : 0.5;
  const openings = Array.from({ length: cells }, (_, cell): Opening => {
    const x = cellCentre(shop, cell);
    if (cell === door) return { x, y: 0, w: DOOR.w, h: HEAD };
    const base = isTimber ? 0.55 : style === "steel" ? 0.24 : 0.42;
    const span = bay - gap;
    return { x, y: base, w: span, h: HEAD - base, arch: style === "arches" ? Math.min(0.62, span / 2) : 0 };
  });
  stone.pierced({ x0: -w / 2, x1: w / 2, y0: 0, y1: DOOR_ZONE }, openings, { kind: style === "arches" ? "stone" : "plain", color: front, plan: [99, 99, 1, 0] }, { depth: REVEAL, color: frame });
  openings.forEach((opening, cell) => {
    if (cell === door) return doorway(site, opening, frame);
    shopWindow(site, opening, style, frame);
    if (isTimber) for (const side of [-1, 1]) stone.relief(opening.x + side * opening.w * 0.25, 0.14, opening.w * 0.42, 0.3, 0.035, joinery);
    if (style === "arches") stone.archway(opening, 0.14, 0.06, TRIM);
  });
  if (isTimber) {
    for (let i = 0; i <= cells; i += 1) {
      const x = Math.max(-w / 2 + 0.11, Math.min(w / 2 - 0.11, -w / 2 + 0.2 + i * bay));
      stone.relief(x, 0, 0.2, 0.42, 0.13, joinery);
      stone.relief(x, 0.42, 0.15, HEAD - 0.42, 0.08, joinery);
      if (i % cells === 0) stone.relief(x, HEAD - 0.06, 0.22, 0.62, 0.17, joinery);
    }
  }
  signBand(site, b.kind === "cinema" ? BOARDS.indexOf(FILM_TITLE) : sign, 0, 2.46, w - 0.5, 0.52, 0.12, style === "arches" ? joinery : front);
  stone.relief(0, DOOR_ZONE - 0.1, w + 0.12, 0.13, 0.3, TRIM);
  const teeth = Math.round(w / 0.32);
  if (style !== "steel") for (let i = 0; i < teeth; i += 1) stone.relief(-w / 2 + ((i + 0.5) * w) / teeth, DOOR_ZONE - 0.18, 0.12, 0.08, 0.22, TRIM);
  if (style !== "arches" && rnd() < 0.62) awning(site, w, 2.48, CLOTHS[Math.floor(rnd() * CLOTHS.length)]!);
  else for (let i = 0; i < cells; i += 1) site.hang("sign_lamp", cellCentre(shop, i), DOOR_ZONE + 0.09, 0);
  raiseRoom(site, shop, openings);
}

function raiseRoom({ stone }: Site, { building, halfWidth, back, lampStep, decor }: Shop, openings: readonly Opening[]): void {
  const { w, d } = building;
  const { front, floor, height, cut } = SHOP;
  const [x0, x1] = [-halfWidth, halfWidth];
  const papered = (step: number): Finish => ({ kind: "inside", color: decor.wall, plan: [decor.pattern, step, 0, 0] });
  stone.walls(x0, x1, back, front, floor, height, null, papered(lampStep[1]), papered(lampStep[0]));
  stone.pierced({ x0, x1, y0: floor, y1: height, z: front }, openings.map((opening) => ({ ...opening, y: Math.max(floor, opening.y), h: opening.h - Math.max(0, floor - opening.y) })), papered(lampStep[0]), null);
  stone.quad([x0, floor, front], [x1, floor, front], [x1, floor, back], [x0, floor, back], decor.floor, decor.ground, [...lampStep, 1, 0]);
  stone.quad([x0, height, front], [x1, height, front], [x1, height, back], [x0, height, back], "inside", CEILING, [0, 0, 0, 0]);
  const beams = Math.floor((front - back) / BEAM_STEP);
  stone.indoors(() => {
    for (let i = 1; i < beams; i += 1) stone.box(0, height - 0.11, front - ((front - back) * i) / beams, halfWidth * 2, 0.11, 0.13, 0x6b4a35);
  });
  for (const y of [SILL, cut]) {
    for (const side of [-1, 1]) stone.quad([side * halfWidth, y, 0], [(side * w) / 2, y, 0], [(side * w) / 2, y, -d], [side * halfWidth, y, -d], "plain", CUT_EDGE);
    stone.quad([x0, y, back], [x1, y, back], [x1, y, -d], [x0, y, -d], "plain", CUT_EDGE);
  }
}
