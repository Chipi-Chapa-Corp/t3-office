import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { allAiry } from "../airy.ts";
import { farCarver } from "../night.ts";
import { DRAPERY, FURNITURE } from "./furnitureModels.ts";
import { HEARTH_MODELS } from "./hearthModels.ts";
import { PICTURES } from "./pictureModels.ts";
import { PANE, RECESS, ROOM } from "./plan.ts";

const WOOD = { oak: 0x7a5236, dark: 0x4a3024, floor: 0x8d6646 } as const;
const PAPER = 0x7f9486;
const PLASTER = 0xe6dcc6;
const BRASS = 0xc79a4b;
const SKY = 0xaab6bf;
const FLAT = { turn: [-Math.PI / 2, 0, 0] } as const;
const { half, back, front, tall } = ROOM;

function room(): Carver {
  const a = new Carver(1701, 0.4);
  const deep = front - back;
  const middle = -(front + back) / 2;
  for (let i = 0; i < 18; i += 1) a.quad(deep, (half * 2) / 18 - 0.012, [-half + ((i + 0.5) * half * 2) / 18, middle, 0], blend(WOOD.floor, WOOD.dark, a.random() * 0.4), { turn: [-Math.PI / 2, 0, Math.PI / 2] });
  a.quad(half * 2, deep, [0, middle, -0.02], WOOD.dark, FLAT);
  a.quad(half * 2, deep, [0, middle, tall], PLASTER, { turn: [Math.PI / 2, 0, 0] });
  const wall = (long: number, at: Vec, turn: number) => a.at(at, [0, 0, turn], () => {
    a.box([long, 0.06, tall], [0, 0.03, tall / 2], PAPER);
    for (let x = -long / 2 + 0.2; x < long / 2; x += 0.4) a.box([0.03, 0.006, tall - 1.2], [x, -0.002, 1.1 + (tall - 1.2) / 2], blend(PAPER, 0xc9cfae, 0.45));
    a.box([long, 0.03, 0.95], [0, -0.01, 0.48], PLASTER);
    a.box([long, 0.06, 0.06], [0, -0.03, 0.98], PLASTER, 0.012);
    a.box([long, 0.05, 0.14], [0, -0.025, 0.07], PLASTER, 0.01);
    a.box([long, 0.12, 0.1], [0, -0.06, tall - 0.05], PLASTER, 0.03);
  });
  wall(half * 2, [0, -front, 0], Math.PI);
  for (const side of [-1, 1]) {
    wall(deep, [side * half, middle, 0], side > 0 ? -Math.PI / 2 : Math.PI / 2);
    wall(half - RECESS.half, [(side * (half + RECESS.half)) / 2, -back, 0], 0);
    a.box([0.09, RECESS.deep, RECESS.head], [side * (RECESS.half + 0.045), -back + RECESS.deep / 2, RECESS.head / 2], PLASTER, 0.01);
    a.box([0.16, 0.05, RECESS.head + 0.1], [side * (RECESS.half + 0.06), -back - 0.035, (RECESS.head + 0.1) / 2], PLASTER, 0.012);
  }
  a.box([RECESS.half * 2, 0.06, tall - RECESS.head], [0, -back + 0.03, (tall + RECESS.head) / 2], PAPER);
  a.box([RECESS.half * 2 + 0.4, 0.09, 0.16], [0, -back - 0.05, RECESS.head + 0.08], PLASTER, 0.02);
  a.box([RECESS.half * 2, RECESS.deep, 0.05], [0, -back + RECESS.deep / 2, RECESS.head + 0.02], PLASTER);
  a.box([RECESS.half * 2, 0.05, RECESS.sill - 0.04], [0, -back + 0.02, (RECESS.sill - 0.04) / 2], PLASTER, 0.01);
  for (const x of [-0.52, 0.52]) a.box([0.82, 0.02, 0.28], [x, -back - 0.012, 0.24], blend(PLASTER, 0x9a8f78, 0.25), 0.008);
  a.box([RECESS.half * 2, RECESS.deep, 0.04], [0, -back + RECESS.deep / 2, RECESS.sill - 0.02], WOOD.oak, 0.01);
  a.tube([[-RECESS.half - 0.3, -back - 0.12, RECESS.head - 0.02], [RECESS.half + 0.3, -back - 0.12, RECESS.head - 0.02]], 0.022, BRASS, 8);
  a.box([0.95, 0.05, 2.1], [-1.3, -front + 0.03, 1.05], WOOD.oak, 0.01);
  for (const up of [0.55, 1.5]) for (const x of [-1.52, -1.08]) a.box([0.32, 0.02, 0.7], [x, -front + 0.06, up], WOOD.dark, 0.008);
  a.ball(0.035, [-0.92, -front + 0.09, 1.02], BRASS, 2);
  return a;
}

function sash(): Carver {
  const a = new Carver(1702, 0);
  const y = -PANE;
  const [low, high] = [RECESS.sill, RECESS.head];
  for (const x of [-RECESS.half, 0, RECESS.half]) a.box([0.07, 0.08, high - low], [x, y, (low + high) / 2], PLASTER, 0.012);
  for (const up of [low + 0.03, 1.55, high - 0.03]) a.box([RECESS.half * 2, 0.08, 0.07], [0, y, up], PLASTER, 0.012);
  for (const x of [-0.7, -0.35, 0.35, 0.7]) a.box([0.022, 0.04, high - low], [x, y, (low + high) / 2], PLASTER);
  for (const up of [1.02, 2.07]) a.box([RECESS.half * 2, 0.04, 0.022], [0, y, up], PLASTER);
  a.box([RECESS.half * 2 + 0.3, 0.34, 0.07], [0, y + 0.18, low - 0.02 + 0.12], 0x9c978b, 0.015);
  return a;
}

function outside(): Carver {
  const a = farCarver(1708, 0.6);
  const y = -PANE;
  a.quad(70, 26, [0, y + 44, 12], SKY, { glow: true, foot: 0xcfd6d6 });
  a.quad(70, 46, [0, y + 22, -0.9], 0x6f7f5e, FLAT);
  a.quad(5, 18, [-3, y + 9, -0.88], 0x8d8874, { turn: [-Math.PI / 2, 0, 0.4] });
  for (let i = 0; i < 9; i += 1) a.ball(5 + a.random() * 3, [-28 + i * 7, y + 36, -1.5], blend(0x8f9c97, SKY, 0.55), 1, { stretch: [1.3, 0.6, 0.8], smooth: 80 });
  for (const [x, far, high] of [[-4.6, 10, 6.5], [3.4, 8, 5.4], [7.5, 15, 7.5], [-10, 18, 8]] as const) {
    a.tube([[x, y + far, -1], [x + 0.2, y + far, high * 0.4], [x - 0.1, y + far, high * 0.72]], 0.17, 0x4b4440, 6);
    for (let i = 0; i < 9; i += 1) {
      const angle = i * 2.4;
      const [from, long] = [high * (0.32 + i * 0.045), 1.6 - i * 0.09];
      a.tube([[x + 0.1, y + far, from], [x + Math.cos(angle) * long * 0.6, y + far + Math.sin(angle) * long * 0.6, from + long * 0.6], [x + Math.cos(angle) * long, y + far + Math.sin(angle) * long, from + long * 1.25]], 0.05, 0x4b4440, 4);
    }
  }
  for (let i = 0; i < 16; i += 1) a.ball(0.6 + a.random() * 0.4, [-9 + i * 1.25, y + 6.2 + a.random(), -0.6], blend(0x4f5a43, 0x6d6a4c, a.random()), 1, { rough: 0.2, smooth: 80 });
  return a;
}

function rain(): Carver {
  const a = new Carver(1709, 0);
  const TILE = 2.4;
  const drops = Array.from({ length: 70 }, () => [(a.random() - 0.5) * 5, -PANE + 0.6 + a.random() * 5, a.random() * TILE, 0.16 + a.random() * 0.2] as const);
  for (const tile of [0, 1, 2]) for (const [x, y, up, long] of drops) a.quad(0.008, long, [x, y, tile * TILE + up - 1], 0xe9f1f4, { glow: true });
  return a;
}

function robin(): Carver {
  const a = new Carver(1710, 0);
  a.ball(0.055, [0, 0, 0.075], 0x7a6249, 2, { stretch: [0.9, 1.25, 1], smooth: 80 });
  a.ball(0.042, [0, -0.028, 0.08], 0xd8622c, 2, { stretch: [0.9, 1, 1.05], smooth: 80 });
  a.ball(0.036, [0, -0.045, 0.135], 0x7a6249, 2, { smooth: 80 });
  a.ball(0.027, [0, -0.058, 0.13], 0xd8622c, 2, { smooth: 80 });
  a.lathe([[0.008, 0], [0, 0.026]], [0, -0.078, 0.137], 0x3a322b, 5, { turn: [Math.PI / 2, 0, 0] });
  for (const side of [-1, 1]) {
    a.ball(0.006, [side * 0.024, -0.066, 0.148], 0x14110f, 1);
    a.tube([[side * 0.018, 0, 0.04], [side * 0.018, -0.006, 0]], 0.0035, 0x3a322b, 4);
  }
  a.box([0.032, 0.09, 0.008], [0, 0.09, 0.075], 0x5d4a38, 0.002, { turn: [0.35, 0, 0] });
  return a;
}

function tea(): Carver {
  const a = new Carver(1711, 0);
  const china = 0xf3eee2;
  a.lathe([[0.03, 0], [0.075, 0.012], [0.08, 0.018], [0.035, 0.012]], [0, 0, 0], china, 20, { smooth: 50 });
  a.lathe([[0.02, 0.012], [0.036, 0.024], [0.046, 0.06], [0.047, 0.066], [0.041, 0.06], [0.03, 0.03]], [0, 0, 0], china, 18, { smooth: 60, isOpen: true });
  a.cylinder(0.041, 0.002, [0, 0, 0.054], 0x9a5a2c, 0, 18);
  a.ring(0.016, 0.004, [0.058, 0, 0.042], china, 12, 5, [Math.PI / 2, 0, 0]);
  a.ring(0.047, 0.0014, [0, 0, 0.066], BRASS, 20, 4);
  return a;
}

export const MODELS = {
  ...FURNITURE,
  ...allAiry({ seat_room: room, seat_sash: sash, seat_outside: outside, seat_rain: rain, seat_robin: robin, seat_tea: tea, ...DRAPERY, ...HEARTH_MODELS, ...PICTURES }),
};
