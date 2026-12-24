import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { BRASS, CREAM, IRON, SIDES, TAU, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";
import { organPipes, pillar } from "../giants.ts";
import { airy, stating } from "../solids.ts";
import { hooded, typewriter, writingDesk } from "../typist.ts";
import { ROOM, RUN, STAIR } from "./sizes.ts";

const STONES = [0x6b655d, 0x746d63, 0x625c55, 0x7b7469, 0x6e675c] as const;
const [MORTAR, SLAB, OAK, PINE, COPPER, RED, EMBER, FLAME, INK, GREEN] = [0x46413b, 0x5b554d, 0x4d3624, 0x8a6a44, 0x9a5a36, 0x8f2a24, 0xff7a2a, 0xffc070, 0x2a2624, 0x3f4a40] as const;
const { halfWidth, halfDepth, height } = ROOM;
const COURSE = 0.325;
const STONE = 0.72;
const THICK = 0.3;
const BEHIND = 0.04;

function wallOf(a: Carver, length: number, rise: number, doorway: number): void {
  const jamb = (length - doorway) / 2;
  for (const side of SIDES) a.box([jamb, BEHIND, rise], [(side * (length - jamb)) / 2, THICK, rise / 2], MORTAR);
  if (doorway > 0) a.box([doorway, BEHIND, rise - STAIR.headroom], [0, THICK, (rise + STAIR.headroom) / 2], MORTAR);
  for (let course = 0; course * COURSE < rise - 0.01; course += 1) {
    const z = (course + 0.5) * COURSE;
    for (let x = -length / 2 - (course % 2 ? STONE / 2 : 0); x < length / 2; x += STONE) {
      const [start, end] = [Math.max(-length / 2, x), Math.min(length / 2, x + STONE)];
      const isBeside = z < STAIR.headroom;
      const parts = isBeside ? [[start, Math.min(end, -doorway / 2)], [Math.max(start, doorway / 2), end]] as const : [[start, end]] as const;
      for (const [from, to] of parts) {
        if (to - from < 0.06) continue;
        const tone = STONES[Math.floor(a.random() * STONES.length)]!;
        a.box([to - from - 0.014, THICK, COURSE - 0.014], [(from + to) / 2, THICK / 2 + a.random() * 0.028, z], tone, 0.022);
      }
    }
  }
}

function lettered(a: Carver, width: number, depth: number, lines: readonly string[], size: number): void {
  a.box([width, 0.03, depth], [0, 0, 0], PINE, 0.008);
  a.box([width - 0.07, 0.008, depth - 0.07], [0, -0.018, 0], CREAM);
  for (const [i, line] of lines.entries()) a.write(line, size, [0, -0.026, ((lines.length - 1) / 2 - i) * size * 1.75], INK, [0, 0, 0], size * 0.075);
}

function jar(a: Carver, lit: boolean): void {
  a.cylinder(0.07, 0.15, [0, 0, 0], WHITE, 0.014, 11, lit ? { glow: true, paint: true } : { paint: true });
  a.cylinder(0.062, 0.028, [0, 0, 0.15], CREAM, 0.006, 11);
  a.box([0.075, 0.006, 0.05], [0, -0.069, 0.075], CREAM);
}

function framed(a: Carver, isSomebodyIn: boolean): void {
  a.box([0.5, 0.03, 0.38], [0, 0, 0], WALNUT, 0.01);
  a.box([0.42, 0.008, 0.3], [0, -0.016, 0], 0xb7a98a);
  a.box([0.42, 0.004, 0.09], [0, -0.0205, -0.105], 0x6f6552);
  if (!isSomebodyIn) return;
  for (const [i, x] of [-0.13, -0.045, 0.045, 0.13].entries()) {
    a.lathe([[0.034, 0], [0.03, 0.08], [0.012, 0.11]], [x, -0.021, -0.1], INK, 7, { stretch: [1, 0.16, 1] });
    a.ball(0.021, [x, -0.022, 0.028 + (i % 2) * 0.012], i === 2 ? 0x8a7a5c : INK, 1, { stretch: [1, 0.2, 1.15] });
  }
}

const CARVED = {
  room: () => {
    const a = new Carver(9201, 0.3);
    for (const [length, away, turn] of [[halfWidth * 2, halfDepth, 0], [halfWidth * 2, halfDepth, Math.PI]] as const) a.at([0, 0, 0], [0, 0, turn], () => a.at([0, away, 0], [0, 0, 0], () => wallOf(a, length, height, STAIR.width)));
    for (const turn of [UP, -UP]) a.at([0, 0, 0], [0, 0, turn], () => a.at([0, halfWidth, 0], [0, 0, 0], () => wallOf(a, halfDepth * 2, height, 0)));
    for (let x = -halfWidth; x < halfWidth - 0.1; x += 1.034) for (let y = -halfDepth; y < halfDepth - 0.1; y += 0.867) a.box([1.02, 0.853, 0.1], [x + 0.517, y + 0.433, -0.05 - a.random() * 0.012], a.random() < 0.3 ? MORTAR : SLAB, 0.014);
    a.box([halfWidth * 2, halfDepth * 2, 0.08], [0, 0, height + 0.2], 0x2c221a);
    for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) a.box([0.2, halfDepth * 2, 0.2], [x, 0, height + 0.08], OAK, 0.02);
    for (const side of SIDES) {
      for (const x of SIDES) a.box([0.16, 0.34, STAIR.headroom], [x * (STAIR.width / 2 + 0.05), side * (halfDepth + 0.14), STAIR.headroom / 2], OAK, 0.02);
      a.box([STAIR.width + 0.5, 0.36, 0.24], [0, side * (halfDepth + 0.14), STAIR.headroom + 0.1], OAK, 0.03);
    }
    return a;
  },
  flight: () => {
    const a = new Carver(9202, 0.3);
    const rise = STAIR.drop / STAIR.steps;
    const top = STAIR.headroom + 0.6;
    for (const side of SIDES) a.box([BEHIND, RUN, STAIR.drop + top], [side * (STAIR.width / 2 + THICK), RUN / 2, (top - STAIR.drop) / 2], MORTAR);
    a.box([STAIR.width + THICK * 2, Math.hypot(RUN, STAIR.drop), BEHIND], [0, RUN / 2, top - 0.15 - STAIR.drop / 2], 0x2c221a, 0, { turn: [-Math.atan2(STAIR.drop, RUN), 0, 0] });
    for (let i = 0; i < STAIR.steps - 1; i += 1) {
      const [y, z] = [(i + 0.5) * STAIR.tread, -(i + 1) * rise];
      a.box([STAIR.width, STAIR.tread + 0.03, 0.16], [0, y, z - 0.08], i % 3 ? SLAB : MORTAR, 0.018);
      for (const side of SIDES) for (let course = -1; course < 8; course += 1) a.box([THICK, STAIR.tread - 0.01, COURSE - 0.012], [side * (STAIR.width / 2 + THICK / 2 + a.random() * 0.02), y, z + (course + 0.5) * COURSE], STONES[Math.floor(a.random() * STONES.length)]!, 0.018);
      a.box([STAIR.width + 0.3, STAIR.tread + 0.02, 0.14], [0, y, z + STAIR.headroom + 0.32], i % 4 ? 0x2c221a : OAK);
    }
    const [lampY, lampZ] = [RUN / 2, -STAIR.drop / 2 + 1.55];
    a.box([0.1, 0.12, 0.03], [STAIR.width / 2 - 0.05, lampY, lampZ - 0.03], IRON, 0.008);
    a.cylinder(0.035, 0.07, [STAIR.width / 2 - 0.07, lampY, lampZ], IRON, 0.008, 9);
    a.lathe([[0.003, 0], [0.012, 0.018], [0.009, 0.04], [0.001, 0.07]], [STAIR.width / 2 - 0.07, lampY, lampZ + 0.07], FLAME, 7, { glow: true, smooth: 80 });
    return a;
  },
  cupboard: () => {
    const a = new Carver(9203, 0.3);
    a.box([1.86, 0.03, 2.3], [0, 0.2, 1.15], OAK);
    for (const side of SIDES) a.box([0.05, 0.42, 2.3], [side * 0.92, 0, 1.15], OAK, 0.006);
    for (const z of [0.12, 0.62, 1.12, 1.62, 2.28]) a.box([1.82, 0.4, 0.035], [0, 0, z], WALNUT, 0.005);
    for (const [shelf, z] of [0.14, 0.64, 1.14, 1.64].entries()) for (let i = 0; i < 7; i += 1) {
      if ((shelf * 3 + i) % 5 === 0) continue;
      const [r, h] = [0.06 + a.random() * 0.035, 0.15 + a.random() * 0.14];
      a.cylinder(r, h, [-0.75 + i * 0.25, (a.random() - 0.5) * 0.1, z], [RED, GREEN, 0x7a5a2c, 0x54444a][(shelf + i) % 4]!, 0.012, 9);
      a.cylinder(r * 0.86, 0.02, [-0.75 + i * 0.25, 0, z + h], CREAM, 0, 9);
    }
    return a;
  },
  crate_table: () => {
    const a = new Carver(9204, 0.3);
    a.box([0.96, 0.7, 0.045], [0, 0, 0.717], PINE, 0.01);
    for (const x of SIDES) for (const y of SIDES) a.box([0.07, 0.07, 0.7], [x * 0.4, y * 0.27, 0.35], PINE, 0.006);
    for (const y of SIDES) a.box([0.8, 0.025, 0.09], [0, y * 0.27, 0.63], PINE);
    return a;
  },
  chair: () => {
    const a = new Carver(9205, 0.3);
    a.box([0.42, 0.4, 0.035], [0, 0, 0.45], WALNUT, 0.012);
    for (const x of SIDES) for (const y of SIDES) a.box([0.04, 0.04, 0.44], [x * 0.17, y * 0.16, 0.22], WALNUT);
    for (const x of SIDES) a.box([0.038, 0.035, 0.5], [x * 0.17, 0.17, 0.7], WALNUT);
    for (const z of [0.6, 0.74, 0.88]) a.box([0.34, 0.022, 0.07], [0, 0.17, z], WALNUT, 0.006);
    return a;
  },
  candle: () => {
    const a = new Carver(9206, 0.1);
    a.lathe([[0.075, 0], [0.085, 0.012], [0.03, 0.02], [0.026, 0.05]], [0, 0, 0], BRASS, 12, { smooth: 60 });
    a.cylinder(0.024, 0.165, [0, 0, 0.045], 0xe9dfc0, 0.004, 9);
    a.ring(0.028, 0.006, [0.095, 0, 0.022], BRASS, 9, 5, [UP, 0, 0]);
    return a;
  },
  flame: () => {
    const a = new Carver(9207, 0);
    a.lathe([[0.003, 0], [0.013, 0.02], [0.01, 0.045], [0.001, 0.085]], [0, 0, 0], FLAME, 8, { glow: true, smooth: 80 });
    return a;
  },
  boiler: () => {
    const a = new Carver(9208, 0.35);
    a.cylinder(0.4, 1.4, [0, 0, 0.12], COPPER, 0.06, 18);
    for (const z of [0.3, 0.86, 1.4]) a.cylinder(0.412, 0.045, [0, 0, z], IRON, 0.006, 18);
    for (const [x, y] of [[-0.24, -0.2], [0.24, -0.2], [0, 0.28]] as const) a.cylinder(0.035, 0.14, [x, y, 0], IRON, 0, 7);
    a.box([0.36, 0.06, 0.3], [0, -0.4, 0.52], IRON, 0.02);
    a.at([0, -0.42, 1.12], [UP, 0, 0], () => {
      a.cylinder(0.085, 0.04, [0, 0, 0], BRASS, 0.008, 14);
      a.cylinder(0.07, 0.004, [0, 0, 0.04], CREAM, 0, 14);
      a.box([0.008, 0.055, 0.004], [0.012, 0.016, 0.046], RED, 0, { turn: [0, 0, -0.6] });
    });
    return a;
  },
  ember: () => {
    const a = new Carver(9209, 0);
    for (let i = -2; i <= 2; i += 1) a.box([0.024, 0.012, 0.18], [i * 0.052, 0, 0], EMBER, 0.004, { glow: true });
    return a;
  },
  eye: () => {
    const a = new Carver(9210, 0);
    a.ball(0.12, [0, 0.05, 0], 0xf4ead0, 2, { glow: true, stretch: [1, 0.6, 0.8] });
    a.ball(0.052, [0, -0.012, 0], 0x050505, 2, { stretch: [0.7, 0.5, 1.25] });
    return a;
  },
  pipe: () => {
    const a = new Carver(9211, 0.2);
    a.tube([[0, 0, -0.12], [0, 0, 0.55], [0, 0.2, 0.75], [0, 1, 0.75]], 0.075, IRON, 9, { smooth: 60 });
    return a;
  },
  jam_shelf: () => {
    const a = new Carver(9212, 0.25);
    for (const side of SIDES) a.box([0.04, 0.3, 1.8], [side * 0.72, 0, 0.9], PINE, 0.005);
    for (const z of [0.16, 0.56, 0.965, 1.385, 1.79]) a.box([1.42, 0.3, 0.03], [0, 0, z - 0.0], PINE, 0.004);
    return a;
  },
  jam: () => {
    const a = new Carver(9213, 0.08);
    jar(a, false);
    return a;
  },
  jam_lit: () => {
    const a = new Carver(9214, 0);
    jar(a, true);
    return a;
  },
  calendar: () => {
    const a = new Carver(9215, 0.1);
    a.box([0.4, 0.012, 0.56], [0, 0, 0], CREAM, 0.004);
    a.box([0.4, 0.016, 0.13], [0, -0.003, 0.215], RED);
    a.write("1974", 0.075, [0, -0.013, 0.215], CREAM, [0, 0, 0], 0.006);
    for (let row = 0; row < 5; row += 1) for (let day = 0; day < 7; day += 1) if (row * 7 + day < 31) a.box([0.026, 0.004, 0.026], [(day - 3) * 0.048, -0.007, 0.095 - row * 0.066], day === 6 ? RED : INK);
    a.ring(0.034, 0.005, [0.048, -0.011, -0.103], RED, 12, 5, [UP, 0, 0]);
    return a;
  },
  clock: () => {
    const a = new Carver(9216, 0.1);
    a.at([0, 0, 0], [UP, 0, 0], () => {
      a.cylinder(0.19, 0.04, [0, 0, -0.02], WALNUT, 0.01, 22);
      a.cylinder(0.165, 0.004, [0, 0, 0.02], CREAM, 0, 22);
      for (let i = 0; i < 12; i += 1) a.box([0.01, 0.028, 0.003], [Math.sin((i / 12) * TAU) * 0.143, Math.cos((i / 12) * TAU) * 0.143, 0.025], INK, 0, { turn: [0, 0, -(i / 12) * TAU] });
    });
    return a;
  },
  clock_hand: () => {
    const a = new Carver(9217, 0);
    a.box([0.009, 0.006, 0.15], [0, 0, 0.055], RED);
    a.ball(0.012, [0, 0, 0], BRASS, 1);
    return a;
  },
  mop: () => {
    const a = new Carver(9218, 0.25);
    a.lathe([[0.11, 0], [0.145, 0.26]], [0, 0, 0], 0x5d7480, 14, { smooth: 60, isOpen: true });
    a.cylinder(0.128, 0.01, [0, 0, 0.19], 0x39454a, 0, 14);
    a.tube([[0.02, 0.02, 0.12], [0.09, 0.17, 1.42]], 0.014, PINE, 6);
    for (let i = 0; i < 9; i += 1) a.tube([[0.02, 0.02, 0.26], [0.02 + Math.cos(i) * 0.06, 0.02 + Math.sin(i) * 0.06, 0.13]], 0.016, 0xcfc6ae, 4);
    return a;
  },
  sign: () => {
    const a = new Carver(9219, 0.1);
    lettered(a, 1.16, 0.56, ["SOMETHING WRONG", "GO DOWN", "NOTHING WRONG", "GO BACK UP"], 0.068);
    return a;
  },
  sign_wrong: () => {
    const a = new Carver(9220, 0.1);
    lettered(a, 1.16, 0.56, ["NOTHING WRONG", "NOTHING WRONG", "NOTHING WRONG", "NOTHING WRONG"], 0.068);
    return a;
  },
  photo: () => {
    const a = new Carver(9221, 0.1);
    framed(a, true);
    return a;
  },
  photo_empty: () => {
    const a = new Carver(9222, 0.1);
    framed(a, false);
    return a;
  },
  typewriter: () => {
    const a = new Carver(9223, 0.1);
    typewriter(a, [0, 0, 0]);
    return a;
  },
  tally: () => {
    const a = new Carver(9224, 0);
    a.box([0.02, 0.006, 0.17], [0, 0, 0], 0xd8d2c4, 0.004, { turn: [0, 0.1, 0] });
    return a;
  },
  door_leaf: () => {
    const a = new Carver(9225, 0.3);
    const width = STAIR.width / 2;
    a.box([width, 0.11, STAIR.headroom], [width / 2, 0, STAIR.headroom / 2], 0x2b2d30, 0.012);
    for (const z of [0.22, 0.85, 1.5, 2.02]) {
      a.box([width - 0.03, 0.03, 0.09], [width / 2, -0.065, z], IRON, 0.008);
      for (const x of [0.09, 0.27, 0.45, 0.63]) a.ball(0.02, [x, -0.084, z], 0x54585d, 1);
    }
    a.ring(0.075, 0.013, [width - 0.13, -0.09, 1.08], BRASS, 16, 6, [UP, 0, 0]);
    return a;
  },
  typist: () => {
    const a = new Carver(9226, 0.25);
    hooded(a);
    return a;
  },
  desk: () => {
    const a = new Carver(9229, 0.25);
    writingDesk(a);
    return a;
  },
  organ: () => {
    const a = new Carver(9227, 1.2);
    organPipes(a);
    a.box([15, 2, 2], [0, 1.2, 1], 0x2a1e17, 0.1);
    return a;
  },
  pillar: () => {
    const a = new Carver(9228, 0.8);
    pillar(a);
    return a;
  },
  read_it_back: () => {
    const a = new Carver(9230, 0.1);
    a.box([1.1, 0.02, 0.16], [0, 0, 0], BRASS, 0.006);
    a.write("READ IT BACK", 0.075, [0, -0.013, 0], INK, [0, 0, 0], 0.006);
    return a;
  },
} satisfies Recipes;

export const MODELS: Recipes = stating(CARVED, airy(...(Object.keys(CARVED) as (keyof typeof CARVED)[])));
