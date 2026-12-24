import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { BRASS, disc, IRON, LIT, PAINTED, SIDES, TAU, turned, UP, WALNUT, WHITE } from "../../../world/shopJoinery.ts";
import type { Recipes } from "../../venue.ts";
import { FURNITURE } from "../furniture.ts";
import { COPPER, LABEL, MARBLE, PINE } from "../palette.ts";
import { RING } from "../sizes.ts";
import { WARES } from "../wares.ts";
import { GROWN } from "./growth.ts";
import { BOWL, HOME, LANDING, RAMP_WAY, RULER } from "./sizes.ts";

const NAMES = ["SOAPWORT", "GLOW WORM", "MOON DUST", "MEADOW SEED", "DRAGON PEPPER", "STAR ANISE", "CRICKET SONG", "QUINCE JELLY", "FROST MINT"] as const;
const CHALK = 0x7d86a0;
const MOONLIT = 0xa9c4ff;
const [HIDE, BELLY, WOOL, MAPLE] = [0x3b3222, 0x8a7a4a, 0x5d6f9a, 0xd9b77e] as const;
const COLUMNS = 24;
const SKIN = 0.18;
const BANDS = [[1.2, 0], [4.16, 1], [4.62, HOME.up - HOME.kettle], [4.95, 2.8], [5.12, 4.5], [4.98, 5.4], [4.78, 6.4], [2.4, 8.4], [1.4, 9.4], [1.4, 15.6]] as const;
const DOOR_ROWS = [2, 3] as const;
const WINDOW_ROWS = [3, 3] as const;
const ROOM = { halfWidth: 3, back: -2.85, front: 3.4, floor: 0, height: 2.81 } as const;

const straight = ([from, to]: readonly [Vec, Vec]): number => Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);

function holeAt(row: number, column: number): boolean {
  const quarter = Math.floor(column / 6);
  const [first, last] = quarter === 0 ? DOOR_ROWS : WINDOW_ROWS;
  return column % 6 < 2 && row >= first && row <= last;
}

function shell(a: Carver): void {
  const last = BANDS.length - 1;
  const wall = [...BANDS.map(([radius, z], band) => ({ radius, z, band })), ...BANDS.map(([radius, z], band) => ({ radius: radius - SKIN, z, band })).toReversed(), { radius: BANDS[0][0], z: BANDS[0][1], band: 0 }];
  const rows = wall.map(({ radius, z }) => Array.from({ length: COLUMNS + 1 }, (_, i): Vec => [Math.sin((i / COLUMNS) * TAU) * radius, -Math.cos((i / COLUMNS) * TAU) * radius, z]));
  a.sheet(rows, [0, 0, 5], (row, column) => {
    const isInner = row > last;
    if (row !== last && row < rows.length - 2 && holeAt(Math.min(wall[row]!.band, wall[row + 1]!.band), column)) return null;
    return { color: isInner ? blend(COPPER, 0xffc890, 0.25) : COPPER };
  }, 50);
}

function chalk(...lines: readonly string[]): Carver {
  const a = new Carver(9180, 0);
  for (const [i, line] of lines.entries()) a.write(line, 0.62, [0, -i * 1.05, 0.02], CHALK, [-UP, 0, 0], 0.05, LIT);
  return a;
}

function plank(a: Carver, length: number, draw: () => void): void {
  a.box([RULER.half * 2, length, RULER.thick], [0, 0, -RULER.thick / 2], MAPLE, 0.03);
  draw();
}

const labels = Object.fromEntries(NAMES.map((name, i) => [`label_${i}`, () => {
  const a = new Carver(9190 + i, 0);
  const lines = name.split(" ");
  a.box([0.118, 0.006, 0.085], [0, -0.0935, 0.105], LABEL, 0.002);
  for (const side of SIDES) a.box([0.106, 0.003, 0.0015], [0, -0.0975, 0.105 + side * 0.036], IRON);
  for (const [row, line] of lines.entries()) a.write(line, 0.0165, [0, -0.0985, 0.105 + ((lines.length - 1) / 2 - row) * 0.027], IRON, [0, 0, 0], 0.0012);
  return a;
}]));

const OWN = {
  copper_home: () => {
    const a = new Carver(9150, 0.6);
    shell(a);
    for (let quarter = 0; quarter < 4; quarter += 1) {
      const [first, last] = quarter === 0 ? DOOR_ROWS : WINDOW_ROWS;
      const [low, high] = [BANDS[first]!, BANDS[last + 1]!];
      const at = ([radius, z]: readonly [number, number], column: number): Vec => {
        const angle = ((quarter * 6 + column) / COLUMNS) * TAU;
        return [Math.sin(angle) * (radius - SKIN / 2), -Math.cos(angle) * (radius - SKIN / 2), z];
      };
      a.tube([at(low, 0), at(low, 1), at(low, 2), at(BANDS[last]!, 2), at(high, 2), at(high, 1), at(high, 0), at(BANDS[last]!, 0)], 0.16, BRASS, 8, { isClosed: true });
      if (quarter > 0) a.tube([at(low, 1), at(high, 1)], 0.05, BRASS, 6);
    }
    for (const [radius, z] of [[4.24, 1], [4.84, 6.4], [1.5, 9.4]] as const) a.ring(radius, 0.13, [0, 0, z], BRASS, 32, 6);
    for (let i = 0; i < 24; i += 1) a.ball(0.12, [Math.sin(((i + 0.5) / 24) * TAU) * 4.72, -Math.cos(((i + 0.5) / 24) * TAU) * 4.72, 1.55], BRASS, 1);
    disc(a, HOME.radius + 0.4, 0.12, [0, 0, HOME.up - HOME.kettle - 0.12], WALNUT, 32);
    for (let i = -5; i <= 5; i += 1) a.box([0.05, Math.sqrt(4.3 ** 2 - (i * 0.8) ** 2) * 2, 0.012], [i * 0.8, 0, HOME.up - HOME.kettle], IRON);
    return a;
  },
  matchbox_bed: () => {
    const a = new Carver(9151, 0.4);
    a.box([1.1, 2.1, 0.42], [0, 0, 0.21], 0xc2452f, 0.02);
    a.box([1, 2.14, 0.34], [0, 0, 0.23], 0xe7d8b4, 0.01);
    a.box([0.92, 2, 0.2], [0, 0, 0.42], WHITE, 0.08);
    a.box([0.98, 1.35, 0.14], [0, -0.32, 0.5], WOOL, 0.06);
    a.box([0.98, 0.22, 0.15], [0, 0.36, 0.5], LABEL, 0.05);
    a.ball(0.3, [0, 0.72, 0.58], LABEL, 2, { stretch: [1.2, 0.7, 0.45] });
    return a;
  },
  spool_table: () => {
    const a = new Carver(9152, 0.4);
    disc(a, 0.62, 0.1, [0, 0, 0], MAPLE, 20, 0.03);
    a.cylinder(0.42, 0.6, [0, 0, 0.1], 0xb0443a, 0, 20);
    for (let i = 0; i < 9; i += 1) a.ring(0.425, 0.032, [0, 0, 0.14 + i * 0.065], i % 2 ? 0xc65a4c : 0x9a3830, 20, 4);
    disc(a, 0.62, 0.1, [0, 0, 0.7], MAPLE, 20, 0.03);
    a.box([0.36, 0.26, 0.02], [0.12, -0.12, 0.81], LABEL, 0, { turn: [0, 0, 0.3] });
    turned(a, [[0.1, 0], [0.12, 0.02], [0.05, 0.05], [0.05, 0.16], [0.09, 0.18]], [-0.28, 0.14, 0.8], BRASS, 12);
    a.ball(0.075, [-0.28, 0.14, 1.06], 0xffc060, 2, { ...LIT, stretch: [0.7, 0.7, 1.5] });
    return a;
  },
  coat_pin: () => {
    const a = new Carver(9153, 0.4);
    a.cylinder(0.035, 1.9, [0, 0, 0], 0xb4bac0, 0, 8);
    a.ball(0.13, [0, 0, 1.95], 0x2fa38c, 2);
    disc(a, 0.34, 0.09, [0, 0, 0], 0xb98a5a, 18, 0.03);
    a.lathe([[0.36, 0.62], [0.3, 1.1], [0.24, 1.5], [0.08, 1.68], [0, 1.7]], [0, 0, 0], WHITE, 12, { smooth: 50, stretch: [1, 0.55, 1] });
    for (const side of SIDES) a.tube([[side * 0.2, 0, 1.5], [side * 0.36, -0.03, 1.2], [side * 0.34, -0.06, 0.86]], 0.075, WHITE, 8);
    for (const z of [0.86, 1.08, 1.3]) a.ball(0.026, [0, -0.17, z], IRON, 1);
    return a;
  },
  candle_end: () => {
    const a = new Carver(9165, 0.2);
    a.cylinder(0.24, 1.3, [0, 0, 0], 0xf2e6cf, 0.05, 14);
    a.tube(Array.from({ length: 25 }, (_, i): Vec => [Math.cos((i / 24) * TAU * 2.5) * 0.235, Math.sin((i / 24) * TAU * 2.5) * 0.235, 0.05 + (i / 24) * 1.2]), 0.035, 0xd9536a, 5);
    a.ball(0.3, [0.06, 0.04, 0.02], 0xf2e6cf, 2, { stretch: [1.3, 1.2, 0.3] });
    a.cylinder(0.02, 0.14, [0, 0, 1.28], IRON, 0, 5);
    a.ball(0.1, [0, 0, 1.56], 0xffc060, 2, { ...LIT, stretch: [0.75, 0.75, 1.9] });
    return a;
  },
  thimble: () => {
    const a = new Carver(9154, 0.3);
    turned(a, [[0.62, 0], [0.7, 0.03], [0.7, 0.12], [0.62, 0.16], [0.5, 1.15], [0.36, 1.32], [0, 1.38]], [0, 0, 0], BRASS, 24);
    for (let row = 0; row < 5; row += 1) {
      const radius = 0.6 - row * 0.024;
      for (let i = 0; i < 16; i += 1) a.ball(0.035, [Math.cos(((i + (row % 2) / 2) / 16) * TAU) * radius, Math.sin(((i + (row % 2) / 2) / 16) * TAU) * radius, 0.32 + row * 0.17], 0x8f6d2e, 1);
    }
    return a;
  },
  foam: () => {
    const a = new Carver(9155, 0.1);
    for (let i = 0; i < 16; i += 1) {
      const [turn, away, size] = [i * 2.4, Math.sqrt(i / 16) * 0.8, 0.34 - (i / 16) * 0.16];
      a.ball(size, [Math.cos(turn) * away, Math.sin(turn) * away, size * 0.45], i % 3 ? 0xf2fbff : 0xcfeaf6, 2);
    }
    return a;
  },
  great_bubble: () => {
    const a = new Carver(9156, 0);
    for (const turn of [0, TAU / 6, TAU / 3]) a.ring(1.32, 0.02, [0, 0, 1.2], 0xcdeef8, 28, 4, [UP, 0, turn]);
    a.ring(0.98, 0.03, [0, 0, 0.32], 0xe9f8ff, 28, 4);
    disc(a, 1, 0.05, [0, 0, 0.27], 0xbfe6f4, 28);
    for (const [turn, lift] of [[0.5, 1.9], [0.8, 1.6]] as const) a.ball(0.12, [Math.cos(turn) * 1.12, -Math.sin(turn) * 1.12, lift], WHITE, 1, { ...LIT, stretch: [0.7, 0.7, 1.5] });
    return a;
  },
  cricket: () => {
    const a = new Carver(9157, 0.2);
    a.ball(0.24, [0, 0.1, 0.34], HIDE, 2, { stretch: [0.85, 1.7, 0.85] });
    a.ball(0.2, [0, -0.36, 0.4], BELLY, 2, { stretch: [1, 0.9, 1] });
    for (const side of SIDES) {
      a.ball(0.05, [side * 0.12, -0.5, 0.48], IRON, 1);
      a.ball(0.2, [side * 0.09, 0.16, 0.44], blend(HIDE, BELLY, 0.4), 2, { stretch: [0.5, 1.75, 0.5] });
      a.tube([[side * 0.07, -0.5, 0.56], [side * 0.2, -0.86, 0.86], [side * 0.36, -1.05, 0.74]], 0.012, HIDE, 4);
      a.tube([[side * 0.2, 0.1, 0.32], [side * 0.36, 0.5, 0.78], [side * 0.4, 0.78, 0.02]], 0.035, BELLY, 5);
      for (const y of [-0.32, -0.08]) a.tube([[side * 0.16, y, 0.3], [side * 0.36, y - 0.05, 0.36], [side * 0.46, y - 0.08, 0.02]], 0.022, HIDE, 4);
    }
    return a;
  },
  ruler_ramp: () => {
    const a = new Carver(9158, 0.3);
    const length = straight([RAMP_WAY[0], RAMP_WAY[1]]) + 0.3;
    plank(a, length, () => {
      for (let i = 1; i * 0.4 < length; i += 1) {
        const y = -length / 2 + i * 0.4;
        a.box([i % 5 ? 0.3 : 0.62, 0.035, 0.012], [RULER.half - (i % 5 ? 0.15 : 0.31), y, 0], IRON);
        if (i % 5 === 0) a.write(String(i / 5), 0.34, [-0.15, y, 0.01], IRON, [-UP, 0, 0], 0.03);
      }
    });
    return a;
  },
  match_ramp: () => {
    const a = new Carver(9159, 0.3);
    const length = straight([RAMP_WAY[1], RAMP_WAY[2]]) + 0.2;
    for (let i = -2; i <= 2; i += 1) {
      a.box([0.28, length, 0.2], [i * 0.31, 0, -0.1], blend(MAPLE, WHITE, 0.2 + (i % 2) * 0.1), 0.03);
      a.ball(0.2, [i * 0.31, -length / 2 - 0.06, -0.09], 0xb8392c, 2, { stretch: [0.95, 1.4, 0.9] });
    }
    return a;
  },
  pepper_bed: () => {
    const a = new Carver(9160, 0.4);
    const top = BOWL.floor;
    disc(a, BOWL.radius + 0.16, 0.5, [0, 0, top - 0.52], 0x7e2a1e, 28);
    for (let i = 0; i < 46; i += 1) {
      const [turn, away] = [i * 2.4, Math.sqrt((i + 0.5) / 46) * 2.9];
      a.ball(0.2 + (i % 3) * 0.05, [Math.cos(turn) * away, Math.sin(turn) * away, top - 0.09], [0x9c3a26, 0x5f2018, 0xb8543a][i % 3]!, 1, { stretch: [1.2, 0.9, 0.5], turn: [0, 0, i] });
    }
    return a;
  },
  ember_bed: () => {
    const a = new Carver(9161, 0);
    disc(a, BOWL.radius + 0.1, 0.02, [0, 0, 0], 0xff7a3a, 28, 0, PAINTED);
    return a;
  },
  clamp: () => {
    const a = new Carver(9162, 0.3);
    const length = straight(LANDING);
    a.box([1.7, length + 0.5, 0.22], [0, 0, -0.11], WALNUT, 0.04);
    for (const side of SIDES) {
      a.box([0.14, length + 0.5, 0.18], [side * 0.86, 0, 0.05], BRASS, 0.03);
      a.tube([[side * 0.86, length / 2 + 0.1, 0], [side * 1.5, length / 2 + 0.4, 0.5], [side * 1.32, length / 2 + 0.7, 1.4]], 0.1, BRASS, 7);
    }
    return a;
  },
  marble_veins: () => {
    const a = new Carver(9163, 0);
    for (let i = 0; i < 34; i += 1) {
      const [turn, reach] = [i * 2.4 + a.random() * 0.4, RING.inner * GROWN + 0.6 + a.random() * 7];
      const path = Array.from({ length: 6 }, (_, k): Vec => {
        const [angle, away] = [turn + k * 0.05, Math.min(RING.outer * GROWN - 0.9, reach + (k - 2) * 0.35 + a.random() * 0.5)];
        return [Math.cos(angle) * away, Math.sin(angle) * away, -0.012];
      });
      a.tube(path, 0.022 + a.random() * 0.02, blend(MARBLE, 0x6d7f86, 0.35 + a.random() * 0.3), 4);
    }
    return a;
  },
  night_shop: () => {
    const a = new Carver(9164, 0.6);
    const { halfWidth, back, front, height } = ROOM;
    const [wide, deep, middle] = [halfWidth * 2, front - back, -(front + back) / 2];
    for (let i = 0; i < 12; i += 1) for (let k = 0; k < 13; k += 1) a.box([0.48, 0.46, 0.04], [-halfWidth + (i + 0.5) * 0.5, -front + (k + 0.5) * 0.48, -0.02], (i + k) % 2 ? 0x3f5f57 : 0x9db0a6);
    a.box([wide, deep, 0.06], [0, middle, height + 0.03], 0x4c5a62);
    for (let i = 0; i < 5; i += 1) a.box([0.14, deep, 0.12], [(i - 2) * 1.25, middle, height - 0.06], WALNUT, 0.01);
    a.box([wide, 0.08, height], [0, -back + 0.04, height / 2], 0x6f8c86);
    for (const side of SIDES) a.box([0.08, deep, height], [side * (halfWidth + 0.04), middle, height / 2], 0x6f8c86);
    a.box([wide, 0.08, 0.5], [0, -front - 0.04, 0.25], PINE);
    a.box([wide, 0.08, 0.42], [0, -front - 0.04, height - 0.21], PINE);
    a.quad(wide, 1.9, [0, -front - 0.03, 1.45], MOONLIT, { ...LIT, turn: [0, 0, Math.PI] });
    for (let i = 0; i <= 6; i += 1) a.box([0.07, 0.1, 1.9], [(i - 3) * (wide / 6), -front, 1.45], PINE);
    a.box([wide, 0.1, 0.06], [0, -front, 1.7], PINE);
    return a;
  },
  chalk_back: () => chalk("WELCOME BACK"),
  chalk_still: () => chalk("BE STILL"),
  chalk_round: () => chalk("ROUND", "AND ROUND"),
  ...labels,
} as const satisfies Recipes;

const { counter_segment, still_kettle, glass_coil, phial_wall, drawer_chest, jar_shelf, globe_lamp } = FURNITURE;
const { counter_jar, marble_mortar, stone_pestle, flask_stand, flask_liquid, flask_glass, coil_drop, phial, shelf_jar, show_globe, puff, music_note } = WARES;

export const MODELS: Recipes = {
  counter_segment, still_kettle, glass_coil, phial_wall, drawer_chest, jar_shelf, globe_lamp,
  counter_jar, marble_mortar, stone_pestle, flask_stand, flask_liquid, flask_glass, coil_drop, phial, shelf_jar, show_globe, puff, music_note,
  ...OWN,
};
