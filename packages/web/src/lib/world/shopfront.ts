import { SIGNS } from "./cityPlan.ts";
import type { Opening } from "./masonry.ts";
import type { Building } from "./plan.ts";
import { fitOut } from "./shopFittings.ts";
import { DOOR_ZONE, SHOP_ROOM, type Site, TRIM } from "./site.ts";

export const SIGN_ROW = 1 / (SIGNS.length + 1);
const REVEAL = 0.3;
const HEAD = 2.4;
const TRANSOM = 1.98;
const BRASS = 0xc9a053;
const CLOTHS = [0x9c3f38, 0x2f5d50, 0x2f4468, 0xb27a35, 0x7a4a5e, 0x4f6b3c] as const;

export type FrontStyle = "timber" | "arches" | "steel";

export function signBand({ stone }: Site, sign: number, x: number, y: number, w: number, h: number, z: number, color: number): void {
  stone.relief(x, y, w, h, 0.14, color, z - 0.14);
  stone.upright(x - w / 2, x + w / 2, y, y + h, z + 0.012, { kind: "sign", color, plan: [1 - (sign + 1) * SIGN_ROW, SIGN_ROW, 0, 0] });
}

function awning({ stone, shade }: Site, w: number, y: number, color: number): void {
  const [x0, x1, out, drop] = [-w / 2 + 0.2, w / 2 - 0.2, 1.05, 0.3];
  stone.quad([x0, y - drop, out], [x1, y - drop, out], [x1, y, 0.03], [x0, y, 0.03], "awning", color);
  stone.quad([x0, y - drop - 0.17, out], [x1, y - drop - 0.17, out], [x1, y - drop, out], [x0, y - drop, out], "awning", color, [1, 1, 0, 0]);
  for (const x of [x0, x1]) stone.quad([x, y - drop, out], [x, y - drop, 0.03], [x, y, 0.03], [x, y - 0.01, 0.05], "awning", color, [0, 1, 0, 0]);
  shade.quad([x0, y - drop, out], [x1, y - drop, out], [x1, y, 0], [x0, y, 0], "plain", 0);
}

function shopDoor({ stone, glass }: Site, { x, w }: Opening, color: number): void {
  const z = -REVEAL + 0.04;
  const [left, right] = [x - w / 2, x + w / 2];
  for (const side of [left + 0.06, right - 0.06]) stone.relief(side, 0.05, 0.12, HEAD - 0.05, 0.06, color, z);
  stone.relief(x, 0.05, w - 0.24, 0.72, 0.045, color, z);
  stone.relief(x, 0.18, w - 0.5, 0.44, 0.07, color, z);
  for (const y of [TRANSOM, HEAD - 0.09]) stone.relief(x, y, w - 0.24, 0.09, 0.06, color, z);
  stone.relief(right - 0.2, 0.86, 0.045, 0.34, 0.12, BRASS, z);
  stone.relief(x, 0, w, 0.05, 0.42, 0xb9ae9c, z);
  glass.upright(left + 0.12, right - 0.12, 0.77, HEAD - 0.09, z + 0.02, { kind: "plain", color: 0xffffff });
}

function shopWindow({ stone, glass }: Site, { x, y, w, h, arch = 0 }: Opening, style: FrontStyle, color: number): void {
  const z = -0.12;
  const bars = style === "steel" ? Math.max(3, Math.round(w / 0.5)) : w > 1.7 ? 2 : 1;
  for (let i = 1; i < bars; i += 1) stone.relief(x - w / 2 + (w * i) / bars, y, 0.045, h, 0.05, color, z);
  const rails = style === "steel" ? [y + h * 0.36, y + h * 0.7] : arch > 0 ? [y + h - arch - 0.05] : [TRANSOM];
  for (const rail of rails) stone.relief(x, rail, w, 0.055, 0.06, color, z);
  for (const side of [-1, 1]) stone.relief(x + side * (w / 2 - 0.03), y, 0.06, h, 0.07, color, z);
  stone.relief(x, y, w, 0.07, 0.09, color, z);
  glass.upright(x - w / 2, x + w / 2, y, y + h, z + 0.02, { kind: "plain", color: 0xffffff });
}

export function raiseShopfront(site: Site, b: Building, style: FrontStyle, joinery: number, rnd: () => number): void {
  const { w, sign, wall, color } = b;
  const { stone } = site;
  const cells = Math.max(2, Math.round((w - 0.4) / 2.15));
  const bay = (w - 0.4) / cells;
  const door = Math.floor(rnd() * cells);
  const isTimber = style === "timber";
  const front = isTimber ? joinery : style === "steel" ? 0x2c3038 : wall === "stone" ? color : 0xcfc5b3;
  const frame = isTimber ? joinery : style === "steel" ? 0x23272e : joinery;
  const centre = (cell: number) => -w / 2 + 0.2 + (cell + 0.5) * bay;
  const gap = isTimber ? 0.26 : style === "steel" ? 0.16 : 0.5;
  const openings = Array.from({ length: cells }, (_, cell): Opening => {
    if (cell === door) return { x: centre(cell), y: 0, w: Math.min(1.2, bay - 0.3), h: HEAD };
    const base = isTimber ? 0.55 : style === "steel" ? 0.24 : 0.42;
    const span = bay - gap;
    return { x: centre(cell), y: base, w: span, h: HEAD - base, arch: style === "arches" ? Math.min(0.62, span / 2) : 0 };
  });
  stone.pierced({ x0: -w / 2, x1: w / 2, y0: 0, y1: DOOR_ZONE }, openings, { kind: style === "arches" ? "stone" : "plain", color: front, plan: [99, 99, 1, 0] }, { depth: REVEAL, color: frame });
  openings.forEach((opening, cell) => {
    if (cell === door) return shopDoor(site, opening, frame);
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
  signBand(site, sign, 0, 2.46, w - 0.5, 0.52, 0.12, style === "arches" ? joinery : front);
  stone.relief(0, DOOR_ZONE - 0.1, w + 0.12, 0.13, 0.3, TRIM);
  const teeth = Math.round(w / 0.32);
  if (style !== "steel") for (let i = 0; i < teeth; i += 1) stone.relief(-w / 2 + ((i + 0.5) * w) / teeth, DOOR_ZONE - 0.18, 0.12, 0.08, 0.22, TRIM);
  if (style !== "arches" && rnd() < 0.62) awning(site, w, 2.48, CLOTHS[Math.floor(rnd() * CLOTHS.length)]!);
  else {
    for (let i = 0; i < cells; i += 1) {
      stone.beam([centre(i), 3.12], [centre(i), 3.2], 0.04, 0.5, 0x23272e);
      stone.box(centre(i), 3.02, 0.5, 0.2, 0.1, 0.2, 0xffc878, "lamp");
    }
  }
  furnishRoom(site, b, { cells, bay, door }, rnd);
}

export function furnishRoom(site: Site, { w, sign }: Building, front: { readonly cells: number; readonly bay: number; readonly door: number }, rnd: () => number): void {
  const { stone } = site;
  const { depth, height, wall, floor } = SHOP_ROOM;
  const [x0, x1, back, near] = [-w / 2 + wall, w / 2 - wall, -depth, -REVEAL + 0.02];
  const look = fitOut(site, SIGNS[sign]!, { halfWidth: x1, ...front }, rnd);
  const inside = { kind: "inside", color: look.wall, plan: [look.pattern, 1, 0, 0] } as const;
  stone.walls(x0, x1, back, near, floor, height, null, inside, inside);
  stone.upright(x0, x1, floor, height, back, inside);
  stone.quad([x0, floor, near], [x1, floor, near], [x1, floor, back], [x0, floor, back], look.floor, look.ground);
  stone.quad([x0, height, near], [x1, height, near], [x1, height, back], [x0, height, back], "inside", 0xcfc6b6, [0, 1, 0, 0]);
}
