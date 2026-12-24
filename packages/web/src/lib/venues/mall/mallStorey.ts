import { Carver } from "../../world/carver.ts";
import { blend } from "../../world/sculptor.ts";
import { LIT, UP } from "../../world/shopJoinery.ts";
import { RUN } from "./ballRun.ts";
import { BACK_PASSAGE, DECK, floorsAt, HALL, INSIDE, type Level, MALL, SIDE_DOOR, SIDE_PASSAGE, STAIRWELL, UNITS } from "./mallPlan.ts";

const TILE = 1.25;
const STONES = [0xbfb09a, 0xb7a78f, 0xc6b8a3, 0xb2a28b] as const;
const BRASS = 0xc9a053;
const NAVY = 0x2b3a57;
const CREAM = 0xf1e6d0;
const LATH = 0xc3925c;
const BOARD = 0x6e4c33;
const WALL = 0xd6c9b2;
const PAINT: Readonly<Record<string, readonly [number, number]>> = {
  STRIDE: [0x55677c, 0x6b747c],
  "SEVEN NOTES": [0x94697f, 0x7a5a4a],
  FLOWERS: [0x7f9a78, 0x9b8a6c],
  ECHO: [0x353a48, 0x4b515e],
  BOOKS: [0x4f7060, 0x7d5638],
  OH: [0xd3a63c, 0x8f8272],
  CLOTHES: [0xc88a70, 0xa9794f],
  PHOTO: [0x8d4a45, 0x6b5444],
  TOYS: [0x6fa3ba, 0xb98a5a],
  "FOOD COURT": [0x5f8079, 0x9a8a76],
  ARCADE: [0x4a3f78, 0x40395c],
  "BALL WORKSHOP": [0x8c5f45, 0x9b7048],
};
const WARM = 0xffd9a0;
const RINGS = [[3.0, 3.2, 0x2f4a5c], [3.2, 4.7, 0x5f8079], [4.7, 4.86, BRASS], [4.86, 5.5, 0x2f4a5c], [7.3, 7.45, BRASS], [7.45, 7.9, 0xa85f43]] as const;

function pave(a: Carver, level: Level, y: number): void {
  for (const piece of floorsAt(level)) {
    const [x0, x1, z0, z1] = [Math.max(piece.x0, HALL.x0), Math.min(piece.x1, HALL.x1), Math.max(piece.z0, HALL.z0), Math.min(piece.z1, HALL.z1)];
    for (let x = Math.floor(x0 / TILE) * TILE; x < x1; x += TILE) {
      for (let z = Math.floor(z0 / TILE) * TILE; z < z1; z += TILE) {
        const [l, r, n, f] = [Math.max(x, x0), Math.min(x + TILE, x1), Math.max(z, z0), Math.min(z + TILE, z1)];
        if (r - l < 0.01 || f - n < 0.01) continue;
        const stone = STONES[(((Math.round(x / TILE) * 7 + Math.round(z / TILE) * 5) % 4) + 4) % 4]!;
        a.quad(r - l, f - n, [(l + r) / 2, -(n + f) / 2, y], stone, { turn: [-UP, 0, 0] });
      }
    }
  }
}

function inlay(a: Carver): void {
  for (const [low, high, color] of RINGS) a.lathe([[high, 0], [low, 0]], [RUN.x, -RUN.z, 0.005], color, 56, { isOpen: true });
  for (let i = 0; i < 16; i += 1) {
    const turn = ((i + 0.5) / 16) * Math.PI * 2;
    a.at([RUN.x, -RUN.z, 0.008], [0, 0, turn], () => a.quad(0.09, 1.52, [0, 3.95, 0], BRASS, { turn: [-UP, 0, 0] }));
  }
  a.quad(5.4, 1.5, [0, 1.5, 0.006], 0x4b5560, { turn: [-UP, 0, 0] });
}

function ceil(a: Carver, level: Level): void {
  const y = (level + 1) * MALL.storey - MALL.slab;
  for (const piece of floorsAt((level + 1) as Level | 3)) {
    a.quad(piece.x1 - piece.x0, piece.z1 - piece.z0, [(piece.x0 + piece.x1) / 2, -(piece.z0 + piece.z1) / 2, y], BOARD, { turn: [UP, 0, 0] });
    const [x0, x1, z0, z1] = [Math.max(piece.x0, HALL.x0), Math.min(piece.x1, HALL.x1), Math.max(piece.z0, HALL.z0), Math.min(piece.z1, HALL.z1)];
    if (x1 - x0 < 0.5 || z1 - z0 < 0.1) continue;
    for (let x = x0 + 0.2; x < x1; x += 0.4) {
      a.quad(0.25, z1 - z0, [x, -(z0 + z1) / 2, y - 0.09], LATH, { turn: [UP, 0, 0] });
      for (const side of [-1, 1]) a.quad(0.09, z1 - z0, [x + side * 0.125, -(z0 + z1) / 2, y - 0.045], blend(LATH, 0, 0.3), { turn: [UP, -side * UP, 0] });
    }
  }
  for (const side of [-1, 1]) for (let z = -4.6; z > -25; z -= 2.6) a.cylinder(0.15, 0.03, [side * 8.3, -z, y - 0.12], WARM, 0, 12, LIT);
}

function clock(a: Carver): void {
  const [y, z] = [-HALL.z0 - 0.11, 2.35];
  a.lathe([[0, 0], [0.72, 0], [0.8, 0.05], [0.72, 0.1]], [0, y + 0.02, z], NAVY, 32, { isOpen: true, turn: [UP, 0, 0] });
  a.cylinder(0.7, 0.03, [0, y - 0.05, z], CREAM, 0, 32, { turn: [UP, 0, 0] });
  for (let i = 0; i < 12; i += 1) a.at([0, y - 0.09, z], [0, (i / 12) * Math.PI * 2, 0], () => a.box([i % 3 ? 0.025 : 0.05, 0.01, 0.12], [0, 0, 0.58], NAVY));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i += 1) a.box([0.62, 0.05, 0.14 + 2.5 * Math.abs(Math.sin(i * 1.7 + side))], [side * (1.9 + i * 0.72), y, 0.6 + 1.25 * Math.abs(Math.sin(i * 1.7 + side))], [0x7f9a78, 0x5f8079, 0xc9a053, 0xb9654c][(i + (side + 1)) % 4]!);
  }
}

function wall(a: Carver, [x0, z0]: readonly [number, number], [x1, z1]: readonly [number, number], low: number, high: number, color: number): void {
  const long = Math.hypot(x1 - x0, z1 - z0);
  a.box([long, 0.14, high - low], [(x0 + x1) / 2, -(z0 + z1) / 2, (low + high) / 2], color, 0, { turn: [0, 0, Math.atan2(-(z1 - z0), x1 - x0)] });
}

function part(a: Carver, level: Level): void {
  const [low, high] = [level * MALL.storey, (level + 1) * MALL.storey - MALL.slab];
  for (const { quad: { x0, x1, z0, z1 }, opens } of UNITS.filter((unit) => unit.level === level)) {
    if (opens === "front") {
      wall(a, [x0, z0], [x0, z1], low, high, WALL);
      wall(a, [x1, z0], [x1, z1], low, high, WALL);
      continue;
    }
    if (z1 < INSIDE.z1) wall(a, [x0, z1], [x1, z1], low, high, WALL);
    if (z0 > INSIDE.z0) wall(a, [x0, z0], [x1, z0], low, high, WALL);
  }
  if (level === 0) wall(a, [HALL.x0, HALL.z0], [HALL.x1, HALL.z0], low, high, 0x3f5a63);
  if (level === 0) clock(a);
  wall(a, [STAIRWELL.x1, INSIDE.z0], [STAIRWELL.x1, STAIRWELL.z1], low, high, WALL);
  const shell = 0xd9cdb8;
  for (const x of [INSIDE.x0 - 0.05, INSIDE.x1 + 0.05]) {
    const isDoored = level === 0 && x < 0;
    if (!isDoored) wall(a, [x, INSIDE.z0], [x, INSIDE.z1], low, high, shell);
    else {
      wall(a, [x, INSIDE.z0], [x, SIDE_DOOR.z0], low, high, shell);
      wall(a, [x, SIDE_DOOR.z1], [x, INSIDE.z1], low, high, shell);
      wall(a, [x, SIDE_DOOR.z0], [x, SIDE_DOOR.z1], low + SIDE_DOOR.h, high, shell);
    }
  }
  wall(a, [INSIDE.x0, INSIDE.z0 - 0.05], [INSIDE.x1, INSIDE.z0 - 0.05], low, high, shell);
  for (const side of [-1, 1]) {
    const [near, far] = [side * 6.5, side * INSIDE.x1];
    wall(a, [near, 0], [far, 0], low, low + 0.5, shell);
    wall(a, [near, 0], [far, 0], high - 0.6, high, shell);
    for (const x of [near, (near + far) / 2, far]) a.box([0.34, 0.24, high - low], [x, 0, (low + high) / 2], shell);
  }
}

function paintUnits(a: Carver, level: Level, y: number): void {
  const [low, high] = [y + 0.004, y + MALL.storey - MALL.slab - 0.01];
  for (const { name, quad: { x0, x1, z0, z1 }, opens } of UNITS.filter((unit) => unit.level === level)) {
    const [paint, floor] = PAINT[name]!;
    const [wide, deep, x, z, up] = [x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2, (low + high) / 2];
    a.quad(wide, deep, [x, -z, low], floor, { turn: [-UP, 0, 0] });
    a.quad(wide, deep, [x, -z, high], blend(paint, 0xffffff, 0.25), { turn: [UP, 0, 0] });
    const inset = 0.09;
    if (opens !== "left") a.quad(deep, high - low, [x0 + inset, -z, up], paint, { turn: [0, 0, UP] });
    else a.quad(deep, high - low, [x1 - inset, -z, up], paint, { turn: [0, 0, -UP] });
    if (opens === "front") a.quad(deep, high - low, [x1 - inset, -z, up], paint, { turn: [0, 0, -UP] });
    else a.quad(wide, high - low, [x, -z1 + inset, up], paint, { turn: [0, 0, Math.PI] });
    a.quad(wide, high - low, [x, -z0 - inset, up], paint);
  }
}

function paveRest(a: Carver, level: Level, y: number): void {
  for (const { x0, x1, z0, z1 } of [SIDE_PASSAGE, BACK_PASSAGE, STAIRWELL, { ...HALL, z0: INSIDE.z0, z1: HALL.z0 }]) {
    if (level > 0 && x0 === SIDE_PASSAGE.x0 && z1 === SIDE_PASSAGE.z1) continue;
    a.quad(x1 - x0, z1 - z0, [(x0 + x1) / 2, -(z0 + z1) / 2, y - 0.004], STONES[1], { turn: [-UP, 0, 0] });
  }
}

const storeyAt = (level: Level) => () => {
  const a = new Carver(3400 + level, 0);
  const y = level * MALL.storey;
  pave(a, level, y);
  if (level === 0) inlay(a);
  paintUnits(a, level, y);
  paveRest(a, level, y);
  ceil(a, level);
  part(a, level);
  return a;
};

export const STOREY_PROPS: Readonly<Record<string, () => Carver>> = {
  mall_storey_0: storeyAt(0),
  mall_storey_1: storeyAt(1),
  mall_storey_2: storeyAt(2),
  mall_deck: () => {
    const a = new Carver(3410, 0);
    for (const { x0, x1, z0, z1 } of floorsAt(3)) a.quad(x1 - x0, z1 - z0, [(x0 + x1) / 2, -(z0 + z1) / 2, DECK], 0xb98f68, { turn: [-UP, 0, 0] });
    return a;
  },
};
