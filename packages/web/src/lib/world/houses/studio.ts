import { roundBalcony } from "./bays.ts";
import { type Front, glazePane, type Hole, type House, raiseStoreys, REVEAL } from "./house.ts";
import { furnish, IRON, sill } from "./ornaments.ts";
import { DOOR_ZONE, type Site, STOREY } from "../site.ts";

export const LOFT_STONE = 0xb5a690;
const DECO: Hole = { w: 1.9, h: 1.5, sill: 0.72, arch: 0 };
const DOOR: Hole = { w: 1.9, h: 2.06, sill: 0.16, arch: 0 };
const LOFT: Hole = { w: 1.95, h: 2.02, sill: 0.42, arch: 0.24 };

function stairWindow(site: Site, house: House, w: number): void {
  const { stone, trim } = site;
  const { b, top, joinery, rnd } = house;
  const seed = rnd();
  for (let floor = 1; floor < b.floors; floor += 1) {
    const y = DOOR_ZONE + (floor - 1) * STOREY;
    site.glaze({ x: 0, y: y + 0.1, w, h: STOREY - 0.1 }, 0.03, { width: 2.4, sill: 0.1, seed }, "grid", house.sash);
    stone.relief(0, y, w, 0.12, 0.09, joinery);
  }
  for (const side of [-1, 1]) for (const [at, wide, out, over] of [[0.13, 0.26, 0.34, 1.9], [0.36, 0.2, 0.2, 1.45]] as const) {
    stone.relief(side * (w / 2 + at), DOOR_ZONE, wide, top - DOOR_ZONE + over, out, trim);
  }
}

export function dressDeco(site: Site, house: House, front: Front): void {
  const { stone, trim } = site;
  const { w, columns, isStreet } = front;
  const bay = w / columns;
  const hasStair = isStreet && columns % 2 === 1;
  const middle = (columns - 1) / 2;
  const hasBalcony = (floor: number) => isStreet && (floor + Math.round(house.character)) % 2 === 1;
  const shape = (floor: number, column: number) => (hasStair && column === middle ? null : { ...(hasBalcony(floor) ? DOOR : DECO), w: Math.min(DECO.w, bay - 0.4) });
  raiseStoreys(site, house, front, { depth: REVEAL, color: trim }, shape, (pane) => {
    const y = DOOR_ZONE + (pane.floor - 1) * STOREY;
    glazePane(site, house, pane, bay);
    if (pane.column === 0) stone.relief(0, pane.y + pane.h, w, 0.12, 0.1, trim);
    if (!hasBalcony(pane.floor)) {
      stone.relief(pane.x, y + 0.2, pane.w, 0.3, 0.05, house.joinery);
      return stone.relief(pane.x, pane.y - 0.1, pane.w + 0.24, 0.1, 0.16, trim);
    }
    const bulge = { x: pane.x, half: bay / 2 - 0.72, out: 0.6 };
    roundBalcony(site, bulge, y + 0.16);
    furnish(site, pane.x, y + 0.16, bulge.half * 2, bulge.out, house.rnd);
  });
  if (hasStair) stairWindow(site, house, bay * 0.42);
  for (const side of [-1, 1]) stone.relief(side * (w / 2 - 0.14), DOOR_ZONE, 0.28, house.top - DOOR_ZONE + 0.5, 0.12, trim);
}

function fireEscape(site: Site, x: number, floors: number): void {
  const { stone, shade } = site;
  const [w, out] = [2.5, 0.85];
  for (let floor = 1; floor < floors; floor += 1) {
    const y = DOOR_ZONE + (floor - 1) * STOREY + 0.24;
    stone.box(x, y - 0.06, out / 2 + 0.04, w, 0.06, out, IRON);
    const top = y + 0.9;
    stone.quad([x - w / 2, y, out], [x + w / 2, y, out], [x + w / 2, top, out], [x - w / 2, top, out], "rail", IRON);
    for (const side of [-1, 1]) {
      stone.quad([x + (side * w) / 2, y, out], [x + (side * w) / 2, y, 0], [x + (side * w) / 2, top, 0], [x + (side * w) / 2, top, out], "rail", IRON);
      stone.box(x + (side * w) / 2, y, out, 0.05, 0.92, 0.05, IRON);
    }
    shade.box(x, y - 0.06, out / 2, w, 0.06, out, 0);
    if (floor === floors - 1) continue;
    const lean = floor % 2 ? 1 : -1;
    const [from, to] = [[x - lean * 0.85, y], [x + lean * 0.75, y + STOREY]] as const;
    for (const z of [out - 0.42, out - 0.08]) stone.beam(from, to, 0.07, 0.03, IRON, z);
    for (let step = 1; step < 11; step += 1) stone.box(from[0] + ((to[0] - from[0]) * step) / 11, y + (STOREY * step) / 11, out - 0.24, 0.2, 0.03, 0.34, IRON);
  }
}

export function dressLoft(site: Site, house: House, front: Front): void {
  const { stone } = site;
  const { b, character, top } = house;
  const { w, columns, isStreet } = front;
  const bay = w / columns;
  raiseStoreys(site, house, front, { depth: REVEAL, color: b.color }, () => ({ ...LOFT, w: Math.min(LOFT.w, bay - 0.34) }), (pane) => {
    glazePane(site, house, pane, bay);
    stone.archway(pane, 0.16, 0.05, 0xbfa58c);
    sill(site, pane, LOFT_STONE);
  });
  for (let floor = 1; floor < b.floors; floor += 1) stone.relief(0, DOOR_ZONE + (floor - 1) * STOREY - 0.06, w, 0.1, 0.06, LOFT_STONE);
  for (let i = 0; i <= columns; i += 1) stone.relief(Math.max(-w / 2 + 0.14, Math.min(w / 2 - 0.14, i * bay - w / 2)), DOOR_ZONE, 0.28, top - DOOR_ZONE, 0.12, b.color, 0, "brick");
  if (isStreet && b.floors > 2) fireEscape(site, (Math.floor(character * columns) + 0.5) * bay - w / 2, b.floors);
}
