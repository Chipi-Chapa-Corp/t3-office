import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { along, BRASS, CREAM, IRON, LIT, OAK, SIDES, TAU, UP, WALNUT } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { DEN, LEDGE, ROOM } from "./sizes.ts";

const BOARD = 0x3a3f42;

function paw(a: Carver, x: number, z: number, size: number, y: number, color: number): void {
  a.ball(size, [x, y, z], color, 1, { stretch: [1.05, 0.12, 0.85] });
  for (const [out, up] of [[-1.05, 0.75], [-0.4, 1.35], [0.4, 1.35], [1.05, 0.75]] as const) a.ball(size * 0.42, [x + out * size, y, z + up * size], color, 1, { stretch: [0.8, 0.2, 1] });
}

export const SHELL = {
  floor: () => {
    const a = new Carver(4401, 0);
    for (const x of SIDES) for (const y of SIDES) a.box([0.494, 0.494, 0.05], [x * 0.25, y * 0.25, -0.026], x === y ? 0xcfae80 : 0x7d5a42, 0.004);
    a.box([1, 1, 0.02], [0, 0, -0.045], 0x4a372b);
    return a;
  },
  ledge: () => {
    const a = new Carver(4403, 0);
    a.box([ROOM.w, 0.24, 0.05], [0, 0.12, -0.025], OAK, 0.008);
    for (const x of [-4.6, -1.05, 1.05, 4.6]) a.box([0.05, 0.2, 0.14], [x, 0.1, -0.11], WALNUT, 0.01);
    return a;
  },
  beam: () => {
    const a = new Carver(4405, 0);
    a.box([ROOM.w, 0.16, 0.2], [0, 0, -0.1], WALNUT, 0.02);
    for (const x of [-3.4, 0, 3.4]) a.box([0.05, 0.05, 0.58], [x, 0, 0.29], IRON);
    return a;
  },
  sign: () => {
    const a = new Carver(4406, 0);
    const letter = (x: number, strokes: readonly (readonly Vec[])[]) => a.at([x, 0, 0], [0, 0, 0], () => {
      for (const stroke of strokes) {
        a.tube(stroke, 0.034, 0x7a3f26, 4, { smooth: 80 });
        a.tube(stroke.map(([u, v, w]): Vec => [u, v - 0.034, w]), 0.015, 0xffc27a, 4, { smooth: 80, glow: true });
      }
    });
    const bow = (wide: number, high: number, up: number, from: number, to: number): Vec[] => Array.from({ length: 13 }, (_, i) => {
      const turn = from + ((to - from) * i) / 12;
      return [Math.cos(turn) * wide, 0, up + Math.sin(turn) * high];
    });
    const round = bow(0.15, 0.2, 0, 0, TAU);
    letter(-1.3, [[...bow(0.15, 0.2, 0, 0.75, TAU - 0.35), [0.15, 0, 0.0], [0.03, 0, 0.0]]]);
    for (const x of [-0.9, -0.5]) letter(x, [round]);
    letter(-0.17, [[[-0.08, 0, 0.2], [-0.08, 0, -0.2]], [[-0.08, 0, 0.2], ...bow(0.17, 0.2, 0, UP, -UP), [-0.08, 0, -0.2]]]);
    letter(0.47, [[[-0.08, 0, 0.2], [-0.08, 0, -0.2]], [[-0.08, 0, 0.2], ...bow(0.12, 0.095, 0.105, UP, -UP), [-0.08, 0, 0.01]], [[-0.08, 0, 0.01], ...bow(0.15, 0.105, -0.095, UP, -UP), [-0.08, 0, -0.2]]]);
    letter(0.84, [round]);
    letter(1.23, [[[-0.14, 0, 0.2], [0, 0, 0], [0, 0, -0.2]], [[0.14, 0, 0.2], [0, 0, 0]]]);
    for (const side of SIDES) paw(a, side * 1.72, -0.02, 0.12, -0.02, 0xff8a6a);
    for (const x of [-1.1, 1.1]) a.tube([[x, 0.02, 0.21], [x, 0.02, 0.36]], 0.008, IRON, 6);
    return a;
  },
  den_floor: () => {
    const a = new Carver(4417, 0);
    a.box([1, 1, 0.002], [0, 0, 0.001], 0x2f251e);
    along(5, 1, (x) => a.box([0.194, 1, 0.012], [x, 0, 0.002], blend(0x4a3a2e, 0x5f4a38, a.random()), 0.003));
    return a;
  },
  socket: () => {
    const a = new Carver(4418, 0);
    a.box([0.17, 0.012, 0.09], [0, -0.006, 0], CREAM, 0.004);
    for (const x of SIDES) {
      a.cylinder(0.026, 0.004, [x * 0.04, -0.012, 0], 0xd9cdb8, 0, 14, { turn: [UP, 0, 0] });
      for (const up of SIDES) a.cylinder(0.0045, 0.004, [x * 0.04 + up * 0.01, -0.0145, 0], 0x2b2624, 0, 5, { turn: [UP, 0, 0] });
    }
    return a;
  },
  den_side: () => {
    const a = new Carver(4407, 0);
    a.box([1, 0.08, DEN.height], [0, 0, DEN.height / 2], BOARD);
    along(5, 1, (x) => a.box([0.186, 0.1, DEN.height - 0.1], [x, 0, DEN.height / 2 + 0.02], blend(BOARD, 0x4c5355, a.random()), 0.008));
    a.box([1, 0.13, 0.08], [0, 0, 0.04], WALNUT);
    return a;
  },
  den_front: () => {
    const a = new Carver(4408, 0);
    const { door, x0, x1, height } = DEN;
    const [left, right] = [door.x - door.w / 2, door.x + door.w / 2];
    for (const [from, to] of [[x0, left], [right, x1]] as const) {
      const boards = Math.max(2, Math.round((to - from) / 0.19));
      a.box([to - from, 0.08, height], [(from + to) / 2, 0, height / 2], BOARD);
      a.at([(from + to) / 2, 0, 0], [0, 0, 0], () => along(boards, to - from, (x) => a.box([(to - from) / boards - 0.01, 0.1, height - 0.1], [x, 0, height / 2 + 0.02], blend(BOARD, 0x4c5355, a.random()), 0.008)));
    }
    a.box([door.w, 0.08, height - door.h], [door.x, 0, (height + door.h) / 2], BOARD);
    for (const x of [left, right]) a.box([0.08, 0.15, door.h], [x, 0, door.h / 2], OAK, 0.01);
    a.box([door.w + 0.16, 0.15, 0.09], [door.x, 0, door.h + 0.03], OAK, 0.01);
    a.box([0.86, 0.03, 0.2], [door.x, -0.075, door.h + 0.32], CREAM, 0.01);
    a.print("STAFF ONLY", 0.088, [door.x, -0.095, door.h + 0.32], 0xb83a34, [0, 0, 0], 0.007);
    a.tube([[left + 0.02, 0.0, door.h - 0.06], [right - 0.02, 0, door.h - 0.06]], 0.014, BRASS, 6);
    return a;
  },
  den_roof: () => {
    const a = new Carver(4409, 0);
    a.box([DEN.x1 - DEN.x0 + 0.05, DEN.z1 - DEN.z0 + 0.06, 0.05], [0, -0.03, -0.025], BOARD, 0.008);
    return a;
  },
  curtain: () => {
    const a = new Carver(4410, 0);
    const [wide, tall, folds] = [DEN.door.w / 2, DEN.door.h - 0.1, 5];
    along(folds, wide, (x, i) => a.cylinder(wide / folds / 1.7, tall, [x, i % 2 ? 0.012 : -0.012, 0.03], i % 2 ? 0x8a3d4a : 0xa14b58, 0, 8));
    return a;
  },
  pendant: () => {
    const a = new Carver(4411, 0);
    a.tube([[0, 0, 0.32], [0, 0, ROOM.height - 2.85]], 0.009, IRON, 5);
    a.lathe([[0.3, 0], [0.29, 0.06], [0.2, 0.2], [0.07, 0.29], [0.04, 0.34]], [0, 0, 0], 0xffffff, 20, { smooth: 70, isOpen: true, paint: true });
    a.lathe([[0.285, 0.01], [0.19, 0.19], [0.05, 0.27]], [0, 0, 0], CREAM, 20, { smooth: 70, isOpen: true });
    a.ball(0.075, [0, 0, 0.1], 0xffe6b0, 2, LIT);
    return a;
  },
  rug: () => {
    const a = new Carver(4413, 0);
    a.box([1.5, 0.95, 0.018], [0, 0, 0.009], 0xc9653f, 0.006);
    a.box([1.36, 0.81, 0.02], [0, 0, 0.012], 0xdd8258, 0.006);
    a.at([0, 0, 0.02], [-UP, 0, 0], () => paw(a, 0, -0.06, 0.17, 0, CREAM));
    return a;
  },
  prints: () => {
    const a = new Carver(4414, 0);
    for (let step = 0; step < 8; step += 1) {
      const [x, y] = [(step % 2 ? 0.075 : -0.075) + Math.sin(step * 0.8) * 0.05, -0.27 * step];
      for (const toe of [-0.6, 0, 0.6]) a.ball(0.017, [x + Math.sin(toe) * 0.038, y - Math.cos(toe) * 0.038, 0.004], 0x6fb87a, 1, { stretch: [0.7, 1.6, 0.14], turn: [0, 0, toe], glow: true });
      a.ball(0.018, [x, y, 0.004], 0x6fb87a, 1, { stretch: [1, 0.9, 0.14], glow: true });
    }
    return a;
  },
  leash: () => {
    const a = new Carver(4419, 0);
    const [steps, drop] = [14, 0.5];
    a.tube(Array.from({ length: steps }, (_, step): Vec => {
      const turn = (step / steps) * TAU;
      return [Math.sin(turn) * 0.034 * (1 - Math.cos(turn) * 0.45), Math.sin(turn * 2) * 0.006, -0.002 - ((1 - Math.cos(turn)) / 2) * drop];
    }), 0.0065, 0xffffff, 5, { smooth: 80, isClosed: true, paint: true });
    a.cylinder(0.011, 0.03, [0, 0, -0.07], 0x3b2d25, 0, 8);
    a.cylinder(0.0085, 0.024, [0, 0, -0.03 - drop], BRASS, 0, 8);
    a.tube([[0, 0, -0.026 - drop], [0.013, 0, -0.045 - drop], [0.011, 0, -0.066 - drop], [-0.003, 0, -0.072 - drop], [-0.011, 0, -0.058 - drop]], 0.0034, BRASS, 4, { smooth: 80 });
    return a;
  },
  leash_rack: () => {
    const a = new Carver(4415, 0);
    a.box([1.1, 0.026, 0.12], [0, -0.013, 0.02], OAK, 0.01);
    a.box([1.0, 0.01, 0.05], [0, -0.028, 0.035], CREAM, 0.004);
    a.print("WALKIES", 0.032, [0, -0.036, 0.035], 0x5a3b28, [0, 0, 0], 0.0026);
    along(6, 1.02, (x) => a.tube([[x, -0.012, -0.01], [x, -0.05, -0.014], [x, -0.066, 0.006]], 0.0075, BRASS, 5, { smooth: 80 }));
    return a;
  },
} satisfies Recipes;
