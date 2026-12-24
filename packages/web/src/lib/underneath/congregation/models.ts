import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { BRASS, CREAM, IRON, SIDES, TAU, UP } from "../../world/shopJoinery.ts";
import { organPipes, pillar } from "../giants.ts";
import { airy, stating } from "../solids.ts";
import { hooded, mop, writingDesk } from "../typist.ts";
import { AISLE, BAY, DAIS, DESKS, DOOR, GALLERY, HALL, HOOKS, PEDAL, RAIL, STAIR, TUBE, WINDOW } from "./hall.ts";

const [PALE, WORN, MOONLIGHT] = [0x9a968a, 0x868277, 0x5f7f8a] as const;
const [FLAG, FLAG_DARK, WALL, SHELF, NICHE, TICKET, OAK, OAK_DARK, ROBE, FOLD, FLAME, WAX, GLOW, BRONZE, INK, SOOT] = [
  0x4d463d, 0x433c34, 0x3d362f, 0x54483b, 0x0c0907, 0xb9a87f, 0x4a3323, 0x2a1e17, 0x3b2a26, 0x2a1d1b, 0xffb35a, 0xe0d2ae, 0xff8a3a, 0x8a6a38, 0x2a2624, 0x050403,
] as const;
const [COLUMNS, ROWS, NICHE_SIZE] = [10, 34, 0.8] as const;
const CANDLE_FLAME = [[0.004, 0], [0.024, 0.03], [0.017, 0.066], [0.001, 0.115]] as const;

function sheet(a: Carver, lines: readonly string[]): void {
  a.box([0.5, 0.006, 0.34], [0, 0, 0], CREAM);
  for (const [i, line] of lines.entries()) a.write(line, 0.062, [0, -0.006, 0.055 - i * 0.12], INK, [0, 0, 0], 0.0055);
}

function robe(a: Carver, lift: number): void {
  a.lathe([[0.37, 0.03], [0.32, 0.5], [0.29, 1], [0.3, 1.36], [0.2, 1.5], [0.12, 1.56]], [0, 0.02, lift], ROBE, 12, { smooth: 60, isOpen: true });
  a.lathe([[0.13, 0], [0.21, 0.1], [0.215, 0.24], [0.14, 0.36], [0.02, 0.42]], [0, 0.07, lift + 1.5], FOLD, 10, { smooth: 60, isOpen: true });
}

const CARVED = {
  aisle: () => {
    const a = new Carver(9325, 0.4);
    for (let i = 0; i < 9; i += 1) {
      const deep = AISLE.long / 9;
      a.box([AISLE.wide, deep - 0.03, 0.06], [0, (i + 0.5) * deep, 0], i % 3 ? PALE : WORN, 0.012);
    }
    return a;
  },
  window: () => {
    const a = new Carver(9326, 1);
    const radius = WINDOW.radius / 2;
    a.cylinder(radius, 0.02, [0, 0, 0], MOONLIGHT, 0, 48, { glow: true, turn: [UP, 0, 0] });
    a.ring(radius, 0.35, [0, -0.1, 0], WALL, 48, 6, [UP, 0, 0]);
    a.ring(radius * 0.62, 0.11, [0, -0.1, 0], WALL, 40, 5, [UP, 0, 0]);
    a.ring(radius * 0.24, 0.13, [0, -0.1, 0], WALL, 24, 5, [UP, 0, 0]);
    for (let i = 0; i < 16; i += 1) a.box([0.16, 0.14, radius * 0.76], [Math.sin((i / 16) * TAU) * radius * 0.62, -0.1, Math.cos((i / 16) * TAU) * radius * 0.62], WALL, 0, { turn: [0, (i / 16) * TAU, 0] });
    return a;
  },
  stranger: () => {
    const a = new Carver(9327, 0.25);
    robe(a, 0.12);
    a.lathe([[0.37, 0], [0.37, 0.16]], [0, 0.02, 0], ROBE, 12, { isOpen: true });
    a.ball(0.15, [0, 0, 1.81], SOOT, 1, { stretch: [0.9, 0.8, 1.2] });
    for (const side of SIDES) a.tube([[side * 0.29, 0.02, 1.42], [side * 0.34, 0, 1.05], [side * 0.31, -0.03, 0.66]], 0.065, FOLD, 7);
    return a;
  },
  floor_bay: () => {
    const a = new Carver(9301, 0.4);
    a.box([HALL.halfWidth * 2, BAY, 0.1], [0, BAY / 2, -0.3], SOOT);
    for (let x = 0; x < 20; x += 1) for (let y = 0; y < 5; y += 1) a.box([2.97, BAY / 5 - 0.03, 0.2], [(x - 9.5) * 3, (y + 0.5) * (BAY / 5), -0.1 - a.random() * 0.012], a.random() < 0.35 ? FLAG_DARK : FLAG);
    return a;
  },
  wall_bay: () => {
    const a = new Carver(9302, 0.6);
    const [width, foot] = [COLUMNS * NICHE_SIZE, 1.2];
    a.box([width, 0.4, foot], [0, 0.2, foot / 2], WALL);
    a.box([width + 0.1, 0.1, 31], [0, 0.42, 15.5], NICHE);
    for (let row = 0; row <= ROWS; row += 1) a.box([width, 0.36, 0.07], [0, 0.2, foot + row * NICHE_SIZE], SHELF);
    for (let column = 0; column <= COLUMNS; column += 1) a.box([0.07, 0.34, ROWS * NICHE_SIZE], [(column - COLUMNS / 2) * NICHE_SIZE, 0.2, foot + (ROWS * NICHE_SIZE) / 2], SHELF);
    for (let row = 0; row < ROWS; row += 1) for (let column = 0; column < COLUMNS; column += 1) {
      if (a.random() < 0.45) continue;
      const tall = 0.16 + a.random() * 0.42;
      a.quad(0.12 + a.random() * 0.5, tall, [(column + 0.5 - COLUMNS / 2) * NICHE_SIZE, 0.12 + a.random() * 0.1, foot + row * NICHE_SIZE + 0.04 + tall / 2], TICKET);
    }
    return a;
  },
  gallery: () => {
    const a = new Carver(9303, 0.4);
    const { halfWidth, depth } = GALLERY;
    a.box([halfWidth * 2 + 0.8, depth + 0.4, 0.5], [0, depth / 2 + 0.2, -0.25], FLAG);
    for (const side of SIDES) {
      a.box([0.4, depth + 0.4, RAIL], [side * (halfWidth + 0.2), depth / 2 + 0.2, RAIL / 2], WALL, 0.04);
      a.box([halfWidth - STAIR.halfWidth, 0.4, RAIL], [side * (halfWidth + STAIR.halfWidth) * 0.5, depth + 0.2, RAIL / 2], WALL, 0.04);
      a.box([1.1, 1.1, 14], [side * (halfWidth - 0.6), depth - 0.4, -7.5], WALL, 0.08);
      a.box([1.02, 0.16, 2.9], [side * 0.52, 0.12, 1.45], IRON, 0.02);
      for (const z of [0.4, 1.4, 2.4]) a.box([0.96, 0.05, 0.1], [side * 0.52, 0.225, z], SOOT);
      a.box([0.34, 0.5, 3.2], [side * 1.24, 0.15, 1.6], OAK, 0.04);
    }
    a.box([3.1, 0.5, 0.4], [0, 0.15, 3.3], OAK, 0.05);
    a.box([4, 0.05, 0.12], [-4.2, 0.03, 1.72], OAK, 0.01);
    for (const [across] of HOOKS) a.tube([[across, 0.05, 1.72], [across, 0.17, 1.7], [across, 0.17, 1.77]], 0.012, BRASS, 5);
    return a;
  },
  stairs: () => {
    const a = new Carver(9304, 0.4);
    const run = -STAIR.foot - GALLERY.depth;
    const [tread, rise] = [run / STAIR.steps, -HALL.floor / (STAIR.steps - 1)];
    for (let i = 0; i < STAIR.steps; i += 1) a.box([STAIR.halfWidth * 2, tread + 0.06, 0.26], [0, (i + 0.5) * tread, -i * rise - 0.13], i % 5 ? FLAG : FLAG_DARK, 0.015);
    const blocks = 24;
    for (let i = 0; i < blocks; i += 1) {
      const top = -(i / blocks) * -HALL.floor + RAIL;
      const height = top - HALL.floor;
      for (const side of SIDES) {
        a.box([0.4, run / blocks, height], [side * (STAIR.halfWidth + 0.2), ((i + 0.5) * run) / blocks, HALL.floor + height / 2], WALL);
        a.box([0.52, run / blocks + 0.05, 0.12], [side * (STAIR.halfWidth + 0.2), ((i + 0.5) * run) / blocks, top + 0.04], SHELF, 0.02);
      }
    }
    return a;
  },
  dais: () => {
    const a = new Carver(9305, 0.4);
    const deep = DAIS.foot - DAIS.top;
    for (let i = 1; i <= DAIS.steps; i += 1) {
      const from = (i / (DAIS.steps + 1)) * deep;
      a.box([DAIS.halfWidth * 2, DAIS.foot - HALL.far - from, DAIS.rise / DAIS.steps], [0, (from + DAIS.foot - HALL.far) / 2, ((i - 0.5) * DAIS.rise) / DAIS.steps], i % 2 ? FLAG : FLAG_DARK, 0.015);
    }
    for (const side of SIDES) a.box([0.4, DAIS.foot - HALL.far, DAIS.rise + RAIL], [side * (DAIS.halfWidth + 0.2), (DAIS.foot - HALL.far) / 2, (DAIS.rise + RAIL) / 2], WALL, 0.04);
    a.box([DOOR.halfWidth * 2, DOOR.depth, 0.2], [0, DAIS.foot - HALL.far + DOOR.depth / 2, DAIS.rise - 0.1], FLAG_DARK);
    return a;
  },
  organ: () => {
    const a = new Carver(9306, 1.2);
    organPipes(a);
    for (const side of SIDES) a.box([7.5 - DOOR.halfWidth / 2, 2, 2.6], [side * (7.5 + DOOR.halfWidth / 2) * 0.5, 1, 1.3], OAK_DARK, 0.06);
    const lintel = (DAIS.rise + DOOR.height) / 2;
    a.box([DOOR.halfWidth, 2, 2.6 - lintel], [0, 1, (2.6 + lintel) / 2], OAK_DARK);
    return a;
  },
  door_half: () => {
    const a = new Carver(9307, 0.3);
    a.box([DOOR.halfWidth, 0.12, DOOR.height], [0, 0, DOOR.height / 2], OAK, 0.01);
    for (const z of [0.5, 1.2, 1.9]) a.box([DOOR.halfWidth - 0.1, 0.03, 0.08], [0, -0.07, z], BRASS, 0.01);
    return a;
  },
  voice_pipe: () => {
    const a = new Carver(9308, 0.5);
    a.lathe([[0.12, 0], [0.5, 1.5], [0.52, 1.7], [0.52, 11], [0.56, 11.1]], [0, 0, 0], BRONZE, 16, { smooth: 50, isOpen: true });
    a.box([0.62, 0.1, 0.34], [0, -0.51, 1.95], SOOT, 0.02);
    a.box([0.7, 0.16, 0.06], [0, -0.53, 1.74], BRASS, 0.01);
    return a;
  },
  mouth: () => {
    const a = new Carver(9309, 0);
    a.box([0.54, 0.05, 0.26], [0, -0.55, 1.95], GLOW, 0.01, { glow: true });
    return a;
  },
  pedal: () => {
    const a = new Carver(9310, 0.2);
    a.box([PEDAL.halfWidth * 2, PEDAL.halfDepth * 2, 0.09], [0, 0, 0.045], BRONZE, 0.03);
    for (let i = -2; i <= 2; i += 1) a.box([PEDAL.halfWidth * 1.7, 0.07, 0.02], [0, i * 0.22, 0.095], SOOT, 0.006);
    return a;
  },
  music_stand: () => {
    const a = new Carver(9311, 0.2);
    a.lathe([[0.2, 0], [0.18, 0.04], [0.03, 0.08], [0.025, 1.05]], [0, 0, 0], IRON, 10, { smooth: 40 });
    a.box([0.72, 0.03, 0.46], [0, 0, 1.24], OAK, 0.01, { turn: [-0.4, 0, 0] });
    for (const x of [-0.75, -0.55, 0.55, 0.75]) {
      a.cylinder(0.05, 0.02, [x, 0, 1], BRASS, 0.004, 10);
      a.cylinder(0.022, 0.16, [x, 0, 1.02], WAX, 0.004, 8);
    }
    a.box([1.6, 0.05, 0.03], [0, 0.03, 0.985], IRON, 0.008);
    return a;
  },
  read_it_back: () => {
    const a = new Carver(9312, 0);
    sheet(a, ["READ IT", "BACK"]);
    return a;
  },
  report: () => {
    const a = new Carver(9313, 0);
    sheet(a, ["REPORT FOR WORK", `DESK ${DESKS.length + 1}`]);
    return a;
  },
  mop: () => {
    const a = new Carver(9324, 0.25);
    mop(a);
    return a;
  },
  flame: () => {
    const a = new Carver(9314, 0);
    a.lathe(CANDLE_FLAME, [0, 0, 0], FLAME, 7, { glow: true });
    return a;
  },
  lantern: () => {
    const a = new Carver(9315, 0.3);
    a.lathe([[0.22, 0], [0.2, 0.05], [0.035, 0.1], [0.03, 1.7]], [0, 0, 0], IRON, 9, { smooth: 40 });
    a.box([0.34, 0.34, 0.03], [0, 0, 1.72], IRON, 0.008);
    for (const x of SIDES) for (const y of SIDES) a.box([0.02, 0.02, 0.4], [x * 0.14, y * 0.14, 1.93], IRON);
    a.lathe([[0.25, 0], [0.05, 0.16], [0.03, 0.2]], [0, 0, 2.13], IRON, 4);
    a.cylinder(0.05, 0.16, [0, 0, 1.735], WAX, 0.006, 8);
    return a;
  },
  tube: () => {
    const a = new Carver(9316, 0.3);
    for (const x of SIDES) for (const z of SIDES) a.box([0.03, TUBE.length, 0.03], [x * 0.16, 0, z * 0.16], BRASS);
    for (let y = -TUBE.length / 2 + 1; y < TUBE.length / 2; y += 2) a.ring(0.24, 0.03, [0, y, 0], BRONZE, 8, 4, [UP, 0, 0]);
    return a;
  },
  capsule: () => {
    const a = new Carver(9317, 0);
    a.ball(0.15, [0, 0, 0], FLAME, 1, { glow: true, stretch: [1, 4, 1] });
    return a;
  },
  pillar: () => {
    const a = new Carver(9318, 0.8);
    pillar(a);
    return a;
  },
  typist: () => {
    const a = new Carver(9319, 0.25);
    hooded(a, 1);
    return a;
  },
  desk: () => {
    const a = new Carver(9320, 0.25);
    writingDesk(a, true);
    return a;
  },
  walker: () => {
    const a = new Carver(9321, 0.25);
    robe(a, 0);
    a.ball(0.15, [0, 0, 1.69], SOOT, 1, { stretch: [0.9, 0.8, 1.2] });
    for (const side of SIDES) a.tube([[side * 0.27, 0.02, 1.3], [side * 0.33, -0.14, 1.06], [side * 0.05, -0.36, 1.12]], 0.07, FOLD, 7);
    a.cylinder(0.022, 0.2, [0, -0.38, 1.1], WAX, 0, 7);
    a.lathe(CANDLE_FLAME, [0, -0.38, 1.3], FLAME, 6, { glow: true });
    return a;
  },
  robe: () => {
    const a = new Carver(9322, 0.25);
    robe(a, 0);
    return a;
  },
  robe_hung: () => {
    const a = new Carver(9323, 0.25);
    a.lathe([[0.2, 0], [0.17, 0.6], [0.14, 1.1], [0.17, 1.28], [0.07, 1.46]], [0, 0, 0.26], ROBE, 9, { smooth: 60, stretch: [1, 0.55, 1] });
    a.lathe([[0.1, 0], [0.12, 0.12], [0.02, 0.26]], [0, 0.02, 1.52], FOLD, 8, { smooth: 60, stretch: [1, 0.6, 1] });
    return a;
  },
} satisfies Recipes;

export const MODELS: Recipes = stating(CARVED, airy(...(Object.keys(CARVED) as (keyof typeof CARVED)[])));
