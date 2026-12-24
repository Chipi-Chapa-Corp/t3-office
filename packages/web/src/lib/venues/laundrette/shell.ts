import { Carver } from "../../world/carver.ts";
import { blend } from "../../world/sculptor.ts";
import { BRASS, IRON, LIT } from "../../world/shopJoinery.ts";
import { DOORWAY, INSIDE, ROOM, WINDOW } from "./laundrettePlan.ts";
import { CORAL, ENAMEL, HONEY, NAVY, PINE, PLASTER, SAGE } from "./palette.ts";

const DADO = { height: 1.36, tile: [0.3, 0.17], raise: 0.004 } as const;
const HALF = ROOM.w / 2;

function tiled(a: Carver, width: number, from: number, height: number): void {
  const [w, h] = DADO.tile;
  const columns = Math.round(width / w);
  const rows = Math.round(height / h);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const tone = blend(SAGE, a.random() < 0.5 ? 0xffffff : 0x5d8a7c, a.random() * 0.22);
      a.quad(width / columns - 0.012, height / rows - 0.012, [((column + 0.5) / columns - 0.5) * width, -DADO.raise, from + ((row + 0.5) / rows) * height], tone);
    }
  }
}

function skirt(a: Carver, width: number): void {
  a.box([width, 0.03, 0.14], [0, -0.015, 0.07], PINE, 0.008);
  a.box([width, 0.035, 0.05], [0, -0.0175, DADO.height + 0.16], PINE, 0.012);
}

function wall(a: Carver, width: number): void {
  a.quad(width, ROOM.height, [0, 0, ROOM.height / 2], PLASTER);
  tiled(a, width, 0.14, DADO.height);
  skirt(a, width);
  a.box([width, 0.07, 0.12], [0, -0.035, ROOM.height - 0.06], ENAMEL, 0.02);
}

export const SHELL = {
  laundrette_side: () => {
    const a = new Carver(9001, 0.5);
    wall(a, INSIDE.back - ROOM.front);
    return a;
  },
  laundrette_back: () => {
    const a = new Carver(9002, 0.5);
    wall(a, INSIDE.side * 2);
    return a;
  },
  laundrette_hull: () => {
    const a = new Carver(9003, 0);
    const deep = ROOM.d - ROOM.front;
    for (const side of [-1, 1]) a.box([ROOM.wall, deep, ROOM.height + 0.3], [side * (HALF - ROOM.wall / 2 + 0.002), ROOM.front + deep / 2, ROOM.height / 2 + 0.05], 0xb5654a);
    a.box([ROOM.w, ROOM.wall, ROOM.height + 0.3], [0, ROOM.d - ROOM.wall / 2 + 0.002, ROOM.height / 2 + 0.05], 0xb5654a);
    a.box([ROOM.w + 0.1, ROOM.d + 0.1, 0.14], [0, ROOM.d / 2, ROOM.height + 0.25], 0x8f8a80);
    a.quad(ROOM.w, ROOM.d, [0, ROOM.d / 2, ROOM.height], ENAMEL, { turn: [Math.PI / 2, 0, 0] });
    return a;
  },
  laundrette_front: () => {
    const a = new Carver(9004, 0.4);
    const middle = ROOM.front / 2;
    const post = (from: number, to: number, low: number, high: number, tone: number) => a.box([to - from, ROOM.front, high - low], [(from + to) / 2, middle, (low + high) / 2], tone, 0.012);
    const [left, right] = [DOORWAY.x - DOORWAY.w / 2, DOORWAY.x + DOORWAY.w / 2];
    post(-HALF, WINDOW.x0, 0, ROOM.height, PINE);
    post(WINDOW.x1, left, 0, ROOM.height, PINE);
    post(right, HALF, 0, ROOM.height, PINE);
    post(WINDOW.x0, WINDOW.x1, 0, WINDOW.sill, PINE);
    post(WINDOW.x0, WINDOW.x1, WINDOW.top, ROOM.height, PINE);
    post(left, right, DOORWAY.h, ROOM.height, PINE);
    const span = WINDOW.x1 - WINDOW.x0;
    for (let i = 0; i < WINDOW.panes; i += 1) a.box([span / WINDOW.panes - 0.16, 0.03, WINDOW.sill - 0.2], [WINDOW.x0 + ((i + 0.5) * span) / WINDOW.panes, -0.012, WINDOW.sill / 2 + 0.02], blend(PINE, 0xffffff, 0.12), 0.01);
    for (let i = 0; i <= WINDOW.panes; i += 1) a.box([0.06, 0.09, WINDOW.top - WINDOW.sill], [WINDOW.x0 + (i * span) / WINDOW.panes, middle, (WINDOW.top + WINDOW.sill) / 2], ENAMEL, 0.01);
    a.box([span, 0.07, 0.05], [(WINDOW.x0 + WINDOW.x1) / 2, middle, 2.1], ENAMEL, 0.01);
    a.box([span + 0.14, ROOM.front + 0.16, 0.05], [(WINDOW.x0 + WINDOW.x1) / 2, middle, WINDOW.sill], HONEY, 0.015);
    for (const x of [left, right]) a.box([0.08, 0.1, DOORWAY.h], [x, middle, DOORWAY.h / 2], ENAMEL, 0.01);
    a.box([DOORWAY.w, 0.1, 0.08], [DOORWAY.x, middle, DOORWAY.h], ENAMEL, 0.01);
    a.box([ROOM.w - 0.3, 0.08, 0.6], [0, -0.04, 3.12], ENAMEL, 0.03);
    a.write("LAUNDRETTE", 0.34, [-0.55, -0.1, 3.12], CORAL, [0, 0, 0], 0.026, LIT);
    for (const [x, r] of [[2.15, 0.17], [2.5, 0.11], [2.72, 0.07], [2.95, 0.13]] as const) a.ring(r, 0.016, [x, -0.1, 3.1 + r * 0.3], 0x8fd8e0, 20, 5, [Math.PI / 2, 0, 0]);
    a.box([DOORWAY.w - 0.1, 0.5, 0.012], [DOORWAY.x, ROOM.front + 0.45, 0.008], NAVY, 0.004);
    return a;
  },
  laundrette_door: () => {
    const a = new Carver(9005, 0.1);
    const [w, h] = [DOORWAY.w - 0.1, DOORWAY.h - 0.06];
    for (const x of [0.06, w - 0.06]) a.box([0.12, 0.05, h], [x, 0, h / 2], CORAL, 0.01);
    for (const [z, tall] of [[0.2, 0.4], [h - 0.06, 0.12]] as const) a.box([w - 0.2, 0.05, tall], [w / 2, 0, z], CORAL, 0.01);
    for (const side of [-1, 1]) a.tube([[w - 0.06, side * 0.02, 0.9], [w - 0.06, side * 0.08, 0.93], [w - 0.06, side * 0.08, 1.27], [w - 0.06, side * 0.02, 1.3]], 0.014, BRASS, 7);
    a.box([0.34, 0.014, 0.16], [w / 2, -0.03, 1.5], ENAMEL, 0.006);
    a.write("OPEN", 0.08, [w / 2, -0.042, 1.5], IRON, [0, 0, 0], 0.006);
    return a;
  },
} as const;
