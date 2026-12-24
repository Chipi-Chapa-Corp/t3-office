import type { FacadeKind } from "../world/facadeShader.ts";
import { type Finish, type Opening } from "../world/masonry.ts";
import type { Quad } from "../world/plan.ts";
import type { Site } from "../world/site.ts";
import { type Doorway, openingsIn, PARTITION, type Side, SIDES, type WallLine, wallOf, type Window } from "./flat.ts";

const WINDOW_REVEAL = 0.1;
const SKIRTING = 0.09;
const FRAME = 0.075;

export interface Decor {
  readonly wall: number;
  readonly pattern: 0 | 1 | 2 | 3;
  readonly floor: Extract<FacadeKind, "planks" | "tiles">;
  readonly ground: number;
  readonly joinery: number;
  readonly ceiling: number;
}

export interface Room extends Quad {
  readonly decor: Decor;
}

export interface Alcove {
  readonly x: number;
  readonly half: number;
  readonly out: number;
  readonly sill: number;
  readonly hole: number;
}

export interface Shell {
  readonly height: number;
  readonly rooms: readonly Room[];
  readonly doors: readonly Doorway[];
  readonly windows: readonly Window[];
}

export const FLAT_PAINT = [0, 0, 0, 0] as const;

function board({ stone }: Site, x: number, y: number, z: number, w: number, h: number, d: number, color: number): void {
  const paint: Finish = { kind: "inside", color, plan: FLAT_PAINT };
  const [x0, x1, y1, z0, z1] = [x - w / 2, x + w / 2, y + h, z - d / 2, z + d / 2];
  stone.walls(x0, x1, z0, z1, y, y1, paint, paint, paint);
  stone.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], "inside", color, FLAT_PAINT);
  stone.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], "inside", color, FLAT_PAINT);
}

function frame(site: Site, { x, y, w, h }: Opening, depth: number, color: number): void {
  const [thick, out] = [FRAME, 0.022];
  for (const side of [-1, 1]) board(site, x + side * (w / 2 + thick / 2), y, (out - depth) / 2, thick, h + thick, out + depth, color);
  board(site, x, y + h, (out - depth) / 2, w, thick, out + depth, color);
  if (y > 0) board(site, x, y - 0.04, (0.1 - depth) / 2, w + 0.2, 0.04, 0.1 + depth, color);
}

function skirt(site: Site, length: number, doors: readonly Opening[], color: number): void {
  let from = 0;
  for (const { x, w } of [...doors, { x: length, w: 0 }]) {
    const to = x - w / 2 - (w > 0 ? FRAME : 0);
    if (to - from > 0.02) board(site, (from + to) / 2, 0, 0.0075, to - from, SKIRTING, 0.015, color);
    from = x + w / 2 + FRAME;
  }
}

function sash(site: Site, { x, y, w, h }: Opening, color: number): void {
  const bar = (at: number, from: number, wide: number, tall: number) => board(site, at, from, 0.02 - WINDOW_REVEAL, wide, tall, 0.035, color);
  for (const side of [-1, 1]) bar(x + side * (w / 2 - 0.025), y, 0.05, h);
  for (const at of [y, y + h * 0.62, y + h - 0.05]) bar(x, at, w, 0.05);
  bar(x, y, 0.03, h);
}

function raiseWall(site: Site, { length }: WallLine, height: number, decor: Decor, doors: readonly Opening[], windows: readonly Opening[]): void {
  const paper: Finish = { kind: "inside", color: decor.wall, plan: [decor.pattern, 0, 0, 0] };
  const { stone } = site;
  const holes = [...doors, ...windows].toSorted((a, b) => a.x - b.x);
  stone.pierced({ x0: 0, x1: length, y0: 0, y1: height }, holes, paper, null);
  skirt(site, length, doors, decor.joinery);
  for (const door of doors) frame(site, door, PARTITION / 2, decor.joinery);
  for (const window of windows) {
    frame(site, window, WINDOW_REVEAL, decor.joinery);
    sash(site, window, decor.joinery);
  }
}

const ALCOVE = { high: 2.32, wall: 0.12, front: -0.3 } as const;

export function openAlcove({ x, half, out }: Alcove): Doorway {
  return { x, z: ALCOVE.front, turn: 0, w: (half + out) * 2 - 0.36, h: ALCOVE.high };
}

export function raiseAlcove(site: Site, alcove: Alcove, { joinery, ground, floor }: Decor): void {
  const { x, half, out, sill, hole } = alcove;
  const { stone } = site;
  const { high, wall, front } = ALCOVE;
  const [wide, narrow, far] = [openAlcove(alcove).w / 2, half - 0.05, out - wall];
  const rim = half + out;
  const face = (width: number, pane: number) => {
    const window: Opening = { x: 0, y: sill, w: pane, h: Math.min(hole, high - sill - 0.08) };
    stone.pierced({ x0: -width / 2, x1: width / 2, y0: 0, y1: high }, [window], { kind: "inside", color: joinery, plan: FLAT_PAINT }, null);
    frame(site, window, WINDOW_REVEAL, joinery);
    sash(site, window, joinery);
  };
  site.within(x, 0, far, Math.PI, () => face(narrow * 2, half * 1.42));
  for (const side of [-1, 1]) {
    site.within(x + side * (half + out / 2), 0, out / 2, (side * Math.PI) / 4, () => site.within(0, 0, -wall, Math.PI, () => face(out * Math.SQRT2, out * Math.SQRT2 * 0.62)));
    stone.quad([x + side * wide, 0, front], [x + side * wide, 0, 0], [x + side * wide, high, 0], [x + side * wide, high, front], "inside", joinery, FLAT_PAINT);
  }
  for (const [near, end, from, to] of [[wide, wide, front, 0], [rim, half, 0, out]] as const) {
    stone.quad([x - end, 0, to], [x + end, 0, to], [x + near, 0, from], [x - near, 0, from], floor, ground, [3, 3, 1, 0]);
    stone.quad([x - near, high, from], [x + near, high, from], [x + end, high, to], [x - end, high, to], "inside", joinery, FLAT_PAINT);
  }
}

export function raiseRoom(site: Site, { height, doors, windows }: Shell, room: Room, sides: readonly Side[] = SIDES, hasCeiling = true): void {
  const { x0, x1, z0, z1, decor } = room;
  for (const side of sides) {
    const wall = wallOf(room, side);
    const openings = openingsIn(wall, windows).map(({ along, of }): Opening => ({ x: along, y: of.y, w: of.w, h: of.h, arch: of.arch }));
    const doorways = openingsIn(wall, doors).map(({ along, of }): Opening => ({ x: along, y: 0, w: of.w, h: of.h }));
    site.within(wall.x, 0, wall.z, wall.rotY, () => raiseWall(site, wall, height, decor, doorways, openings));
  }
  site.stone.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], decor.floor, decor.ground, [x1 - x0, z1 - z0, 1, 0]);
  if (hasCeiling) site.stone.quad([x0, height, z0], [x1, height, z0], [x1, height, z1], [x0, height, z1], "inside", decor.ceiling, FLAT_PAINT);
  for (const { x, z, turn, w } of doors) {
    if (Math.abs(x - (x0 + x1) / 2) > (x1 - x0) / 2 + PARTITION || Math.abs(z - (z0 + z1) / 2) > (z1 - z0) / 2 + PARTITION) continue;
    site.within(x, 0, z, turn, () => site.stone.quad([-w / 2, 0.004, PARTITION / 2], [w / 2, 0.004, PARTITION / 2], [w / 2, 0.004, -PARTITION / 2], [-w / 2, 0.004, -PARTITION / 2], "planks", decor.ground, [w, PARTITION, 1, 0]));
  }
}
