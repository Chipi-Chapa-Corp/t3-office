import { Carver } from "../../world/carver.ts";
import { blend } from "../../world/sculptor.ts";
import { along, any, BRASS, CREAM, IRON, LIT, OAK, SIDES, UP, WALNUT } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { DEN, DOOR, LEDGE, ROOM } from "./sizes.ts";

const WALL = 0xf4e6cd;
const SAGE = 0x7fa88c;
const BOARD = 0x5f6b66;
const THICK = 0.12;
const WAINSCOT = 1.02;
const WINDOWS = [{ x: -2.85, w: 3.3 }, { x: 2.85, w: 3.3 }] as const;
const [SILL, HEAD] = [0.55, 2.5];

function paw(a: Carver, x: number, z: number, size: number, y: number, color: number): void {
  a.ball(size, [x, y, z], color, 1, { stretch: [1.05, 0.12, 0.85] });
  for (const [out, up] of [[-1.05, 0.75], [-0.4, 1.35], [0.4, 1.35], [1.05, 0.75]] as const) a.ball(size * 0.42, [x + out * size, y, z + up * size], color, 1, { stretch: [0.8, 0.2, 1] });
}

export const SHELL = {
  floor: () => {
    const a = new Carver(4401, 0);
    for (const x of SIDES) for (const y of SIDES) a.box([0.494, 0.494, 0.05], [x * 0.25, y * 0.25, -0.026], x === y ? 0xf0dfc2 : 0xa9c7ac, 0.004);
    a.box([1, 1, 0.02], [0, 0, -0.045], 0x8d7f6a);
    return a;
  },
  panel: () => {
    const a = new Carver(4402, 0);
    a.box([1, THICK, ROOM.height], [0, THICK / 2, ROOM.height / 2], WALL);
    a.box([1, 0.02, WAINSCOT], [0, -0.01, WAINSCOT / 2], SAGE);
    along(4, 1, (x) => a.box([0.235, 0.022, WAINSCOT - 0.14], [x, -0.02, WAINSCOT / 2 + 0.02], blend(SAGE, 0x93bb9f, a.random()), 0.006));
    a.box([1, 0.07, 0.045], [0, -0.03, WAINSCOT + 0.02], OAK);
    a.box([1, 0.045, 0.1], [0, -0.02, 0.05], WALNUT);
    a.box([1, 0.06, 0.08], [0, -0.03, 3.2], OAK);
    return a;
  },
  wall_front: () => {
    const a = new Carver(4403, 0);
    const openings = [WINDOWS[0], { x: DOOR.x, w: DOOR.w }, WINDOWS[1]];
    const edges = [-ROOM.w / 2, ...openings.flatMap(({ x, w }) => [x - w / 2, x + w / 2]), ROOM.w / 2];
    for (let i = 0; i < edges.length; i += 2) a.box([edges[i + 1]! - edges[i]!, THICK, HEAD], [(edges[i]! + edges[i + 1]!) / 2, -THICK / 2, HEAD / 2], WALL);
    a.box([ROOM.w, THICK, ROOM.height - HEAD], [0, -THICK / 2, (ROOM.height + HEAD) / 2], WALL);
    a.box([ROOM.w, 0.24, 0.05], [0, 0.02, LEDGE - 0.025], OAK, 0.008);
    for (const { x, w } of WINDOWS) {
      a.box([w, THICK, SILL], [x, -THICK / 2, SILL / 2], SAGE);
      a.box([w + 0.1, 0.4, 0.05], [x, 0.05, SILL], OAK, 0.012);
      for (const post of [-0.5, -1 / 6, 1 / 6, 0.5]) a.box([0.05, 0.08, HEAD - SILL], [x + post * (w - 0.05), -THICK / 2, (HEAD + SILL) / 2], OAK);
      a.box([w, 0.08, 0.05], [x, -THICK / 2, HEAD - 0.42], OAK);
    }
    return a;
  },
  ceiling: () => {
    const a = new Carver(4404, 0);
    a.box([1, 1, 0.06], [0, 0, 0.03], 0xe9dcc4);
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
    a.write("GOOD BOY", 0.42, [0, -0.05, 0], 0xffb35c, [0, 0, 0], 0.028, LIT);
    paw(a, -1.72, 0, 0.13, -0.05, 0xff8a6a);
    paw(a, 1.72, 0, 0.13, -0.05, 0xff8a6a);
    return a;
  },
  den_side: () => {
    const a = new Carver(4407, 0);
    a.box([1, 0.08, DEN.height], [0, 0, DEN.height / 2], BOARD);
    along(5, 1, (x) => a.box([0.186, 0.1, DEN.height - 0.1], [x, 0, DEN.height / 2 + 0.02], blend(BOARD, 0x75837c, a.random()), 0.008));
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
      a.at([(from + to) / 2, 0, 0], [0, 0, 0], () => along(boards, to - from, (x) => a.box([(to - from) / boards - 0.01, 0.1, height - 0.1], [x, 0, height / 2 + 0.02], blend(BOARD, 0x75837c, a.random()), 0.008)));
    }
    a.box([door.w, 0.08, height - door.h], [door.x, 0, (height + door.h) / 2], BOARD);
    for (const x of [left, right]) a.box([0.08, 0.15, door.h], [x, 0, door.h / 2], OAK, 0.01);
    a.box([door.w + 0.16, 0.15, 0.09], [door.x, 0, door.h + 0.03], OAK, 0.01);
    a.box([0.86, 0.03, 0.2], [door.x, -0.075, door.h + 0.32], CREAM, 0.01);
    a.write("STAFF ONLY", 0.088, [door.x, -0.095, door.h + 0.32], 0xb83a34, [0, 0, 0], 0.007);
    a.tube([[left + 0.02, 0.0, door.h - 0.06], [right - 0.02, 0, door.h - 0.06]], 0.014, BRASS, 6);
    return a;
  },
  den_roof: () => {
    const a = new Carver(4409, 0);
    a.box([DEN.x1 - DEN.x0 + 0.05, DEN.z1 - DEN.z0 + 0.12, 0.05], [0, 0, -0.025], BOARD, 0.008);
    return a;
  },
  curtain: () => {
    const a = new Carver(4410, 0);
    const [wide, tall, folds] = [DEN.door.w / 2, DEN.door.h - 0.1, 5];
    along(folds, wide, (x, i) => a.cylinder(wide / folds / 1.7, tall, [x, i % 2 ? 0.012 : -0.012, 0.03], i % 2 ? 0x8a3d4a : 0xa14b58, 0.01, 8));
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
  portrait: () => {
    const a = new Carver(4412, 0);
    a.good("picture", () => {
      a.box([0.52, 0.03, 0.62], [0, -0.015, 0], OAK, 0.012);
      a.box([0.44, 0.012, 0.54], [0, -0.028, 0], 0xffffff, 0, { paint: true });
      paw(a, 0, -0.03, 0.1, -0.036, CREAM);
    });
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
    for (let step = 0; step < 11; step += 1) {
      const [x, y] = [(step % 2 ? 0.075 : -0.075) + Math.sin(step * 0.8) * 0.05, -0.2 * step];
      for (const toe of [-0.6, 0, 0.6]) a.ball(0.017, [x + Math.sin(toe) * 0.038, y - Math.cos(toe) * 0.038, 0.004], 0x6fb87a, 1, { stretch: [0.7, 1.6, 0.14], turn: [0, 0, toe], glow: true });
      a.ball(0.018, [x, y, 0.004], 0x6fb87a, 1, { stretch: [1, 0.9, 0.14], glow: true });
    }
    return a;
  },
  leash_rack: () => {
    const a = new Carver(4415, 0);
    a.box([1.1, 0.03, 0.1], [0, -0.015, 0.02], OAK, 0.01);
    along(6, 1.02, (x, i) => {
      const color = any(a, [0xd4544a, 0x3f86b8, 0xf0c04c, 0x5aa36a, 0x8a68b8]);
      a.cylinder(0.01, 0.07, [x, -0.03, 0.02], BRASS, 0, 6, { turn: [UP, 0, 0] });
      a.tube([[x, -0.07, 0.02], [x - 0.05, -0.05, -0.2 - (i % 3) * 0.05], [x, -0.045, -0.42 - (i % 2) * 0.08], [x + 0.05, -0.05, -0.2 - (i % 3) * 0.05]], 0.009, color, 5, { smooth: 80, isClosed: true });
      a.ring(0.028, 0.006, [x, -0.045, -0.46 - (i % 2) * 0.08], BRASS, 10, 4, [UP, 0, 0]);
    });
    return a;
  },
} satisfies Recipes;
