import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { BRASS, CREAM, IRON, SIDES, TAU, UP } from "../../world/shopJoinery.ts";
import { DESKWORK, DIGITS, SITTERS, WALKERS } from "../crewModels.ts";
import { candelabrum, sconce } from "../furniture.ts";
import { flame, hanging, mantle, taper, waiting } from "../habit.ts";
import { HABITS } from "../seat.ts";
import { airy, stating } from "../solids.ts";
import { mop } from "../typist.ts";
import { AISLE, BAY, DAIS, DESKS, DOOR, GALLERY, HALL, HOOKS, PEDAL, RAIL, STAIR, STAIR_FLIGHTS, TUBE, WINDOW } from "./hall.ts";
import { casePanel, console, doorLeaf, filingPipe, flue, organCase, voicePipe } from "./organCase.ts";
import { column, coping, paving, shaft, tread } from "./stonework.ts";

const [FLAG, FLAG_DARK, WALL, SHELF, NICHE, TICKET, OAK, FLAME, WAX, GLOW, BRONZE, INK, SOOT, MOONLIGHT] = [
  0x4d463d, 0x433c34, 0x3d362f, 0x54483b, 0x0c0907, 0xb9a87f, 0x4a3323, 0xffb35a, 0xe0d2ae, 0xff8a3a, 0x8a6a38, 0x2a2624, 0x050403, 0x5f7f8a,
] as const;
const [COLUMNS, ROWS, NICHE_SIZE] = [10, 34, 0.8] as const;

function sheet(a: Carver, lines: readonly string[]): void {
  a.box([0.5, 0.006, 0.34], [0, 0, 0], CREAM);
  for (const [i, line] of lines.entries()) a.write(line, 0.062, [0, -0.006, 0.055 - i * 0.12], INK, [0, 0, 0], 0.0055);
}

const CARVED = {
  aisle: () => {
    const a = new Carver(9325, 0.4);
    paving(a, AISLE.wide, AISLE.long, 3, 11, 1);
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
    waiting(a, HABITS[0]!);
    return a;
  },
  floor_bay: () => {
    const a = new Carver(9301, 0.4);
    paving(a, HALL.halfWidth, BAY / 2, 14, 4, 0);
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
    a.box([halfWidth * 2 + 0.8, depth + 0.4, 0.35], [0, depth / 2 + 0.2, -0.325], FLAG);
    paving(a, halfWidth * 2, depth, 9, 5, 0.6);
    for (const side of SIDES) {
      coping(a, [0.4, depth + 0.4, RAIL], [side * (halfWidth + 0.2), depth / 2 + 0.2, RAIL / 2]);
      coping(a, [halfWidth - STAIR.halfWidth, 0.4, RAIL], [side * (halfWidth + STAIR.halfWidth) * 0.5, depth + 0.2, RAIL / 2]);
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
    const long = -STAIR.foot - GALLERY.depth;
    const [run, rise] = [long / STAIR.steps, -HALL.floor / (STAIR.steps - 1)];
    for (let i = 0; i < STAIR.steps / STAIR_FLIGHTS; i += 1) tread(a, STAIR.halfWidth * 2, run + 0.06, 0.26, [0, (i + 0.5) * run, -i * rise], i);
    return a;
  },
  stair_walls: () => {
    const a = new Carver(9334, 0.4);
    const long = -STAIR.foot - GALLERY.depth;
    const blocks = 20;
    const topAt = (y: number) => (HALL.floor * y) / long + RAIL;
    for (let i = 0; i < blocks; i += 1) {
      const [y0, y1] = [(i / blocks) * long + 0.006, ((i + 1) / blocks) * long - 0.006];
      const slab = (under: number, over: number): [number, number][] => [[y0, topAt(y0) - under], [y1, topAt(y1) - under], [y1, topAt(y1) - over], [y0, topAt(y0) - over]];
      for (const side of SIDES) {
        const wall = (outline: readonly (readonly [number, number])[], thick: number, color: number, bevel: number) => a.plate(outline, thick, [side * (STAIR.halfWidth + 0.2) - thick / 2, 0, 0], color, bevel, { turn: [UP, 0, UP] });
        wall([[y0, HALL.floor], [y1, HALL.floor], [y1, topAt(y1) - 0.62], [y0, topAt(y0) - 0.62]], 0.4, WALL, 0);
        wall(slab(0.61, 0), 0.4, i % 3 ? FLAG : FLAG_DARK, 0.02);
        wall(slab(-0.005, -0.12), 0.54, SHELF, 0.028);
      }
    }
    return a;
  },
  dais: () => {
    const a = new Carver(9305, 0.4);
    const deep = DAIS.foot - DAIS.top;
    for (let i = 1; i <= DAIS.steps; i += 1) {
      const from = (i / (DAIS.steps + 1)) * deep;
      const high = DAIS.rise / DAIS.steps;
      for (const part of [-1, 0, 1]) a.at([part * (DAIS.halfWidth * 2) / 3, 0, 0], [0, 0, 0], () => tread(a, (DAIS.halfWidth * 2) / 3, deep / (DAIS.steps + 1) + 0.08, high + 0.05, [0, from + deep / (DAIS.steps + 1) / 2, i * high], i + part));
    }
    a.box([DAIS.halfWidth * 2, DAIS.top - HALL.far + 0.3, DAIS.rise - 0.17], [0, deep + (DAIS.top - HALL.far) / 2, (DAIS.rise - 0.17) / 2], FLAG_DARK);
    a.at([0, deep, DAIS.rise], [0, 0, 0], () => paving(a, DAIS.halfWidth * 2, DAIS.top - HALL.far, 11, 5, 0.5));
    for (const side of SIDES) coping(a, [0.4, DAIS.foot - HALL.far, DAIS.rise + RAIL], [side * (DAIS.halfWidth + 0.2), (DAIS.foot - HALL.far) / 2, (DAIS.rise + RAIL) / 2]);
    a.box([DOOR.halfWidth * 2, DOOR.depth, 0.2], [0, DAIS.foot - HALL.far + DOOR.depth / 2, DAIS.rise - 0.1], FLAG_DARK);
    return a;
  },
  organ_case: () => {
    const a = new Carver(9306, 0.8);
    organCase(a);
    return a;
  },
  case_panel: () => {
    const a = new Carver(9333, 0.5);
    casePanel(a);
    return a;
  },
  flue: () => {
    const a = new Carver(9328, 0.6);
    flue(a);
    return a;
  },
  filing_pipe: () => {
    const a = new Carver(9329, 0.6);
    filingPipe(a);
    return a;
  },
  console: () => {
    const a = new Carver(9330, 0.25);
    console(a);
    return a;
  },
  sconce: () => {
    const a = new Carver(9331, 0.25);
    sconce(a);
    return a;
  },
  door_half: () => {
    const a = new Carver(9307, 0.3);
    doorLeaf(a);
    return a;
  },
  voice_pipe: () => {
    const a = new Carver(9308, 0.5);
    voicePipe(a);
    return a;
  },
  mouth: () => {
    const a = new Carver(9309, 0);
    a.box([0.54, 0.05, 0.26], [0, -0.55, 1.95], GLOW, 0.01, { glow: true });
    return a;
  },
  pedal: () => {
    const a = new Carver(9310, 0.2);
    const { halfWidth: wide, halfDepth: deep } = PEDAL;
    a.box([wide * 2, deep * 2, 0.02], [0, 0, 0.01], SOOT);
    a.box([wide * 2 - 0.04, deep * 2 - 0.1, 0.06], [0, -0.03, 0.045], BRONZE, 0.022);
    for (let i = -4; i <= 4; i += 1) a.box([wide * 1.66, 0.045, 0.014], [0, i * 0.115 - 0.03, 0.078], i % 2 ? 0xa88a52 : 0x957a45, 0.006);
    for (const side of SIDES) {
      a.plate([[-0.13, -0.27], [0.09, -0.29], [0.13, 0.05], [0.09, 0.3], [-0.06, 0.32], [-0.12, 0.1]], 0.006, [side * 0.21, -0.03, 0.083], 0xc9a765, 0.003, { turn: [0, 0, side * -0.12] });
      a.cylinder(0.05, 0.16, [side * wide * 0.62 - 0.08, deep - 0.06, 0.05], IRON, 0.01, 12, { turn: [0, UP, 0] });
      for (const y of [-0.52, 0.42]) a.ball(0.022, [side * (wide - 0.09), y, 0.076], IRON, 1, { stretch: [1, 1, 0.5] });
    }
    return a;
  },
  music_stand: () => {
    const a = new Carver(9311, 0.2);
    a.lathe([[0.03, 0.12], [0.05, 0.16], [0.028, 0.2], [0.022, 0.55], [0.042, 0.58], [0.042, 0.62], [0.022, 0.65], [0.02, 1.08], [0.04, 1.12]], [0, 0, 0], IRON, 14, { smooth: 40 });
    for (let i = 0; i < 3; i += 1) {
      const [x, y] = [Math.cos(i * 2.094 + UP), Math.sin(i * 2.094 + UP)];
      a.tube([[x * 0.02, y * 0.02, 0.2], [x * 0.14, y * 0.14, 0.17], [x * 0.21, y * 0.21, 0.05], [x * 0.27, y * 0.27, 0.02]], 0.014, IRON, 7, { smooth: 60 });
      a.ball(0.024, [x * 0.275, y * 0.275, 0.022], IRON, 1);
    }
    a.at([0, 0, 1.24], [-0.4, 0, 0], () => {
      for (const side of SIDES) {
        a.box([0.04, 0.034, 0.46], [side * 0.34, 0, 0], OAK, 0.01);
        a.box([0.72, 0.034, 0.045], [0, 0, side * 0.21], OAK, 0.01);
      }
      for (let i = -3; i <= 3; i += 1) a.box([0.028, 0.02, 0.4], [i * 0.085, 0.004, 0], OAK, 0.006);
      a.box([0.74, 0.075, 0.018], [0, -0.03, -0.235], OAK, 0.006);
      a.box([0.74, 0.012, 0.035], [0, -0.066, -0.222], BRASS, 0.004);
    });
    candelabrum(a, [-0.75, -0.55, 0.55, 0.75]);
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
    flame(a, [0, 0, 0]);
    return a;
  },
  lantern: () => {
    const a = new Carver(9315, 0.3);
    a.lathe([[0.24, 0], [0.24, 0.035], [0.19, 0.05], [0.18, 0.09], [0.06, 0.13], [0.04, 0.2], [0.028, 0.24], [0.026, 0.9], [0.044, 0.93], [0.044, 0.98], [0.026, 1.01], [0.024, 1.6], [0.07, 1.68]], [0, 0, 0], IRON, 16, { smooth: 40 });
    a.box([0.36, 0.36, 0.024], [0, 0, 1.69], IRON, 0.008);
    a.box([0.31, 0.31, 0.02], [0, 0, 1.712], IRON, 0.006);
    for (const x of SIDES) for (const y of SIDES) {
      a.box([0.018, 0.018, 0.38], [x * 0.142, y * 0.142, 1.91], IRON, 0.004);
      a.ball(0.014, [x * 0.142, y * 0.142, 2.12], IRON, 1);
    }
    for (const side of SIDES) for (const z of [1.84, 1.98]) {
      a.box([0.28, 0.007, 0.007], [0, side * 0.142, z], IRON);
      a.box([0.007, 0.28, 0.007], [side * 0.142, 0, z], IRON);
    }
    a.box([0.33, 0.33, 0.022], [0, 0, 2.105], IRON, 0.006);
    a.lathe([[0.235, 0], [0.22, 0.012], [0.1, 0.1], [0.09, 0.15], [0.05, 0.17], [0.045, 0.2], [0.012, 0.215]], [0, 0, 2.116], IRON, 4, { turn: [0, 0, UP / 2] });
    a.ring(0.045, 0.006, [0, 0, 2.375], IRON, 16, 6, [UP, 0, 0]);
    taper(a, [0, 0, 1.722], 0.17);
    a.ball(0.036, [0.012, 0.006, 1.725], WAX, 1, { stretch: [1.3, 1.1, 0.35] });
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
  column: () => {
    const a = new Carver(9318, 0.8);
    column(a);
    return a;
  },
  shaft: () => {
    const a = new Carver(9332, 0.8);
    shaft(a);
    return a;
  },
  robe: () => {
    const a = new Carver(9322, 0.25);
    mantle(a, HABITS[0]!);
    return a;
  },
  robe_hung: () => {
    const a = new Carver(9323, 0.25);
    hanging(a, HABITS[2]!);
    return a;
  },
  ...SITTERS,
  ...WALKERS,
  ...DESKWORK,
  ...DIGITS,
} satisfies Recipes;

export const MODELS: Recipes = stating(CARVED, airy(...Object.keys(CARVED)));
