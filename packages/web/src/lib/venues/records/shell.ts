import { Carver } from "../../world/carver.ts";
import { IRON, LIT, OAK, TAU, UP, WALNUT } from "../../world/shopJoinery.ts";
import { blend } from "../../world/sculptor.ts";
import type { Recipes } from "../venue.ts";
import { DOOR, PIT, ROOM } from "./sizes.ts";

const PLASTER = 0x2f5a63;
const PLASTER_TOP = 0x3a6a72;
const TRIM = 0xe9d8b8;
const PLANK = 0.18;
const BOARD = 0.3;
const WAINSCOT = 1.05;
const THICK = 0.16;
const HOLE = PIT.rim - 0.06;
const WINDOWS = [{ x: -2.35, w: 4.5 }, { x: 3.55, w: 2.3 }] as const;
const SILL = 0.5;
const HEAD = 3.1;

function plank(a: Carver, x0: number, x1: number, z: number): void {
  const joint = x0 + (x1 - x0) * (0.25 + a.random() * 0.5);
  for (const [from, to] of [[x0, joint], [joint, x1]] as const) a.box([to - from, PLANK, 0.05], [(from + to) / 2, -z, -0.025], blend(0xb98a5a, 0xd2a673, a.random()));
}

function wainscot(a: Carver, length: number): void {
  const count = Math.round(length / BOARD);
  const step = length / count;
  a.box([length, 0.012, WAINSCOT], [0, -0.006, WAINSCOT / 2], 0x4a3226);
  for (let i = 0; i < count; i += 1) a.box([step - 0.012, 0.03, WAINSCOT], [-length / 2 + (i + 0.5) * step, -0.015, WAINSCOT / 2], blend(WALNUT, 0x7d563b, a.random()), 0.006);
  a.box([length, 0.075, 0.05], [0, -0.03, WAINSCOT + 0.02], OAK, 0.01);
  a.box([length, 0.05, 0.12], [0, -0.03, 0.06], IRON, 0.008);
}

const wall = (seed: number, length: number) => () => {
  const a = new Carver(seed, 0);
  a.box([length, THICK, ROOM.height], [0, THICK / 2, ROOM.height / 2], PLASTER);
  a.box([length, 0.012, 0.5], [0, -0.004, ROOM.height - 0.25], PLASTER_TOP);
  a.box([length, 0.09, 0.09], [0, -0.035, ROOM.height - 0.52], TRIM, 0.02);
  wainscot(a, length);
  return a;
};

export const SHELL = {
  floor: () => {
    const a = new Carver(1301, 0);
    for (let z = -PLANK / 2; z > -ROOM.d; z -= PLANK) {
      const reach = HOLE ** 2 - Math.max(0, Math.abs(z - PIT.z) - PLANK / 2) ** 2;
      if (reach <= 0) plank(a, -ROOM.w / 2, ROOM.w / 2, z);
      else {
        plank(a, -ROOM.w / 2, PIT.x - Math.sqrt(reach), z);
        plank(a, PIT.x + Math.sqrt(reach), ROOM.w / 2, z);
      }
    }
    return a;
  },
  wall_back: wall(1302, ROOM.w),
  wall_side: wall(1303, ROOM.d),
  wall_front: () => {
    const a = new Carver(1304, 0);
    const piers: [number, number, number, number][] = [];
    const openings = [{ x: DOOR.x, w: DOOR.w, from: 0, to: DOOR.h }, ...WINDOWS.map(({ x, w }) => ({ x, w, from: SILL, to: HEAD }))].sort((one, other) => one.x - other.x);
    let from = -ROOM.w / 2;
    for (const { x, w, from: low, to } of openings) {
      piers.push([from, x - w / 2, 0, ROOM.height], [x - w / 2, x + w / 2, to, ROOM.height]);
      if (low > 0) piers.push([x - w / 2, x + w / 2, 0, low]);
      from = x + w / 2;
    }
    piers.push([from, ROOM.w / 2, 0, ROOM.height]);
    for (const [x0, x1, z0, z1] of piers) a.box([x1 - x0, THICK, z1 - z0], [(x0 + x1) / 2, -THICK / 2, (z0 + z1) / 2], PLASTER);
    for (const { x, w, from: low, to } of openings) {
      for (const side of [-1, 1]) a.box([0.1, THICK + 0.08, to - low], [x + side * (w / 2 - 0.03), -THICK / 2, (low + to) / 2], TRIM, 0.015);
      a.box([w + 0.1, THICK + 0.08, 0.1], [x, -THICK / 2, to - 0.02], TRIM, 0.015);
      if (low === 0) continue;
      a.box([w + 0.14, THICK + 0.3, 0.06], [x, -THICK / 2 + 0.06, low], OAK, 0.012);
      for (let i = 1; i < Math.round(w / 1.4); i += 1) a.box([0.045, 0.05, to - low], [x - w / 2 + (i * w) / Math.round(w / 1.4), -THICK / 2, (low + to) / 2], IRON);
    }
    return a;
  },
  ceiling: () => {
    const a = new Carver(1305, 0);
    a.box([ROOM.w, ROOM.d, 0.08], [0, ROOM.d / 2, 0.04], 0x4a3a33);
    for (let i = 0; i < 6; i += 1) a.box([0.16, ROOM.d, 0.24], [-ROOM.w / 2 + 1 + i * 2, ROOM.d / 2, -0.12], WALNUT, 0.02);
    return a;
  },
  neon: () => {
    const a = new Carver(1306, 0);
    a.write("SLOW", 0.46, [0, -0.05, 0.62], 0xff7a5c, [0, 0, 0], 0.021, LIT);
    a.write("NEEDLE", 0.46, [0, -0.05, 0], 0xffc27a, [0, 0, 0], 0.021, LIT);
    a.at([1.62, -0.05, 0.36], [UP, 0, 0], () => {
      for (const radius of [0.42, 0.3, 0.12]) a.ring(radius, 0.016, [0, 0, 0], 0x7fe0e0, 28, 5);
      a.ball(0.03, [0, 0, 0], 0xff7a5c, 1, { glow: true });
    });
    a.tube(Array.from({ length: 9 }, (_, i) => [1.62 + 0.52 - i * 0.045, -0.07, 0.86 - i * 0.045 - Math.sin((i / 8) * TAU) * 0.02]), 0.014, 0xfff3d6, 5, LIT);
    return a;
  },
} satisfies Recipes;
