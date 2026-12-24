import type { FacadeKind } from "../world/facadeShader.ts";
import { BLANK, type Finish, type Opening } from "../world/masonry.ts";
import type { Quad } from "../world/plan.ts";
import type { Site } from "../world/site.ts";
import { CLEAR_HEIGHT, type Doorway, openingsIn, PARTITION, type Side, SIDES, type WallLine, wallOf, type Window } from "./flat.ts";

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
  readonly rooms: readonly Room[];
  readonly doors: readonly Doorway[];
  readonly windows: readonly Window[];
}

function skirt({ stone }: Site, length: number, doors: readonly Opening[], color: number): void {
  let from = 0;
  for (const { x, w } of [...doors, { x: length, w: 0 }]) {
    const to = x - w / 2 - (w > 0 ? FRAME : 0);
    if (to - from > 0.02) stone.relief((from + to) / 2, 0, to - from, SKIRTING, 0.015, color, 0, "inside");
    from = x + w / 2 + FRAME;
  }
}

function sash({ stone }: Site, { x, y, w, h }: Opening, color: number): void {
  const bar = (at: number, from: number, wide: number, tall: number) => stone.box(at, from, -WINDOW_REVEAL + 0.02, wide, tall, 0.035, color, "inside");
  for (const side of [-1, 1]) bar(x + side * (w / 2 - 0.025), y, 0.05, h);
  for (const at of [y, y + h * 0.62, y + h - 0.05]) bar(x, at, w, 0.05);
  bar(x, y, 0.03, h);
  stone.box(x, y - 0.035, 0.05, w + 0.16, 0.035, 0.24, color, "inside");
}

function raiseWall(site: Site, { length }: WallLine, { decor }: Room, doors: readonly Opening[], windows: readonly Opening[]): void {
  const paper: Finish = { kind: "inside", color: decor.wall, plan: [decor.pattern, 0, 0, 0] };
  const { stone } = site;
  const holes = [...doors, ...windows].toSorted((a, b) => a.x - b.x);
  stone.pierced({ x0: 0, x1: length, y0: 0, y1: CLEAR_HEIGHT }, holes, paper, { depth: WINDOW_REVEAL, color: decor.joinery });
  skirt(site, length, doors, decor.joinery);
  for (const door of doors) stone.lining(door, FRAME, 0.025, decor.joinery);
  for (const window of windows) {
    stone.lining(window, FRAME, 0.02, decor.joinery);
    sash(site, window, decor.joinery);
  }
}

const ALCOVE = { high: 2.44, wall: 0.12, front: -0.3 } as const;

export function openAlcove({ x, half, out }: Alcove): Doorway {
  return { x, z: ALCOVE.front, turn: 0, w: (half + out) * 2 - 0.36, h: ALCOVE.high };
}

export function raiseAlcove(site: Site, alcove: Alcove, { joinery, ground, floor }: Decor): void {
  const { x, half, out, sill, hole } = alcove;
  const { stone } = site;
  const { high, wall, front } = ALCOVE;
  const [wide, narrow, far] = [openAlcove(alcove).w / 2, half - 0.05, out - wall];
  const face = (width: number, pane: number) => {
    const window: Opening = { x: 0, y: sill, w: pane, h: Math.min(hole, high - sill - 0.08) };
    stone.pierced({ x0: -width / 2, x1: width / 2, y0: 0, y1: high }, [window], { kind: "inside", color: joinery, plan: [0, 0, 0, 0] }, { depth: WINDOW_REVEAL, color: joinery });
    stone.lining(window, FRAME * 0.7, 0.015, joinery);
    sash(site, window, joinery);
  };
  site.within(x, 0, far, Math.PI, () => face(narrow * 2, half * 1.42));
  for (const side of [-1, 1]) {
    site.within(x + side * (half + out / 2), 0, out / 2, (side * Math.PI) / 4, () => site.within(0, 0, -wall, Math.PI, () => face(out * Math.SQRT2, out * Math.SQRT2 * 0.62)));
    stone.quad([x + side * wide, 0, front], [x + side * wide, 0, 0], [x + side * wide, high, 0], [x + side * wide, high, front], "inside", joinery, [0, 0, 0, 0]);
  }
  stone.quad([x - wide, 0.003, front], [x + wide, 0.003, front], [x + narrow, 0.003, far], [x - narrow, 0.003, far], floor, ground, [3, 3, 1, 0]);
  stone.quad([x - wide, high, front], [x + wide, high, front], [x + narrow, high, far], [x - narrow, high, far], "inside", joinery, [0, 0, 0, 0]);
}

export function raiseRoom(site: Site, { doors, windows }: Shell, room: Room, sides: readonly Side[] = SIDES, hasCeiling = true): void {
  const { x0, x1, z0, z1, decor } = room;
  for (const side of sides) {
    const wall = wallOf(room, side);
    const openings = openingsIn(wall, windows).map(({ along, of }): Opening => ({ x: along, y: of.y, w: of.w, h: of.h, arch: of.arch }));
    const doorways = openingsIn(wall, doors).map(({ along, of }): Opening => ({ x: along, y: 0, w: of.w, h: of.h }));
    site.within(wall.x, 0, wall.z, wall.rotY, () => raiseWall(site, wall, room, doorways, openings));
  }
  site.stone.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], decor.floor, decor.ground, [x1 - x0, z1 - z0, 1, 0]);
  if (hasCeiling) site.stone.quad([x0, CLEAR_HEIGHT, z0], [x1, CLEAR_HEIGHT, z0], [x1, CLEAR_HEIGHT, z1], [x0, CLEAR_HEIGHT, z1], "inside", decor.ceiling, [0, 0, 0, 0]);
  for (const { x, z, turn, w } of doors) {
    if (Math.abs(x - (x0 + x1) / 2) > (x1 - x0) / 2 + PARTITION || Math.abs(z - (z0 + z1) / 2) > (z1 - z0) / 2 + PARTITION) continue;
    site.within(x, 0, z, turn, () => site.stone.quad([-w / 2, 0.004, PARTITION / 2], [w / 2, 0.004, PARTITION / 2], [w / 2, 0.004, -PARTITION / 2], [-w / 2, 0.004, -PARTITION / 2], "planks", decor.ground, [w, PARTITION, ...BLANK.slice(2)] as unknown as typeof BLANK));
  }
}
