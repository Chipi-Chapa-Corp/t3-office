import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { along, BRASS, disc, IRON, LEAVES, LIT, PAINTED, SIDES, TAU, turned, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";
import { COPPER, GLASS, LABEL, MARBLE, PINE } from "./palette.ts";
import { BENCH, CHEST, coilAt, KETTLE, RING, SHELF, WALL } from "./sizes.ts";

const HALF = Math.PI / RING.segments;
const COIL_STEPS = 72;
const CORD = 0xb08a5a;

function drawers(a: Carver, columns: number, rows: number, w: number, from: number, to: number, y: number): void {
  const [wide, tall] = [w / columns, (to - from) / rows];
  for (let row = 0; row < rows; row += 1) along(columns, w, (x) => {
    const z = from + (row + 0.5) * tall;
    a.box([wide - 0.022, 0.022, tall - 0.022], [x, y, z], WHITE, 0.006, PAINTED);
    a.box([wide * 0.5, 0.004, tall * 0.24], [x, y - 0.013, z + tall * 0.14], LABEL);
    a.ball(0.013, [x, y - 0.02, z - tall * 0.2], BRASS, 1);
  });
}

function wedge(from: number, to: number): (readonly [number, number])[] {
  return ([[-1, from], [1, from], [1, to], [-1, to]] as const).map(([side, radius]) => [side * radius * Math.sin(HALF), -radius * Math.cos(HALF)] as const);
}

export const FURNITURE = {
  counter_segment: () => {
    const a = new Carver(9101, 0.35);
    const { inner, outer, top } = RING;
    a.plate(wedge(inner + 0.1, outer - 0.16), 0.08, [0, 0, 0], IRON);
    a.plate(wedge(inner + 0.05, outer - 0.11), top - 0.13, [0, 0, 0.08], WHITE, 0, PAINTED);
    a.plate(wedge(inner, outer), 0.05, [0, 0, top - 0.05], MARBLE, 0.008);
    const front = (outer - 0.11) * Math.cos(HALF);
    drawers(a, 2, 3, 2 * (outer - 0.11) * Math.sin(HALF) - 0.03, 0.12, top - 0.09, -front - 0.004);
    return a;
  },
  still_kettle: () => {
    const a = new Carver(9102, 0.3);
    const { radius } = KETTLE;
    a.lathe([[0.06, 0], [radius * 0.8, 0.05], [radius, 0.18], [radius * 0.92, 0.32], [0.12, 0.42], [0.07, 0.47], [0.07, 0.78]], [0, 0, 0], COPPER, 24, { smooth: 60 });
    for (const [r, z] of [[radius + 0.006, 0.18], [0.085, 0.47], [0.085, 0.72]] as const) turned(a, [[r - 0.03, -0.018], [r, -0.012], [r, 0.012], [r - 0.03, 0.018], [r - 0.03, -0.018]], [0, 0, z], BRASS, 24);
    for (let i = 0; i < 12; i += 1) a.ball(0.011, [Math.cos((i / 12) * TAU) * (radius + 0.004), Math.sin((i / 12) * TAU) * (radius + 0.004), 0.215], BRASS, 1);
    a.cylinder(0.075, 0.02, [0, -radius + 0.015, 0.3], BRASS, 0.004, 16, { turn: [UP, 0, 0] });
    a.cylinder(0.062, 0.006, [0, -radius - 0.004, 0.3], LABEL, 0, 16, { turn: [UP, 0, 0] });
    a.box([0.007, 0.004, 0.055], [0.014, -radius - 0.013, 0.315], 0xc2452f, 0, { turn: [0, 0.6, 0] });
    return a;
  },
  glass_coil: () => {
    const a = new Carver(9103, 0);
    const path = Array.from({ length: COIL_STEPS + 1 }, (_, i): Vec => {
      const [x, up, out] = coilAt(i / COIL_STEPS);
      return [x, RING.out - out, up];
    });
    a.tube(path, 0.013, GLASS, 6, { smooth: 80 });
    return a;
  },
  phial_wall: () => {
    const a = new Carver(9104, 0.3);
    const { w, rows, pitch, up } = WALL;
    const [foot, head] = [up - 0.06, up + rows * pitch];
    a.box([w, 0.03, head - foot], [0, 0.085, (head + foot) / 2], blend(PINE, 0xffffff, 0.16));
    for (const side of SIDES) a.box([0.07, 0.2, head - foot + 0.34], [side * (w / 2), 0, (head + foot) / 2 + 0.17], WHITE, 0.012, PAINTED);
    for (let row = 0; row < rows; row += 1) a.box([w - 0.07, 0.15, 0.018], [0, 0.005, up - 0.009 + row * pitch], MARBLE, 0.004);
    a.box([w + 0.12, 0.22, 0.3], [0, 0, head + 0.17], WHITE, 0.02, PAINTED);
    a.box([w + 0.2, 0.27, 0.05], [0, -0.01, head + 0.335], WALNUT, 0.012);
    for (const [word, x] of [["PICK THREE", -0.87], ["GRIND", 0.66], ["DRINK", 1.09]] as const) a.write(word, 0.1, [x, -0.115, head + 0.17], LABEL, [0, 0, 0], 0.0085);
    a.ball(0.017, [0.875, -0.112, head + 0.17], BRASS, 1);
    a.cylinder(0.115, 0.02, [0, -0.105, head + 0.17], BRASS, 0.006, 24, { turn: [UP, 0, 0] });
    for (const [wide, tall] of [[0.13, 0.042], [0.042, 0.13]] as const) a.box([wide, 0.012, tall], [0, -0.13, head + 0.17], LABEL, 0.003);
    return a;
  },
  drawer_chest: () => {
    const a = new Carver(9105, 0.35);
    const { w, d, h } = CHEST;
    a.box([w - 0.06, d - 0.06, 0.08], [0, 0.02, 0.04], IRON);
    a.box([w, d - 0.03, h - 0.12], [0, 0.015, 0.08 + (h - 0.12) / 2], WHITE, 0.01, PAINTED);
    drawers(a, 5, 4, w - 0.05, 0.11, h - 0.06, -d / 2 + 0.024);
    a.box([w + 0.03, d + 0.02, 0.04], [0, 0, h - 0.02], MARBLE, 0.01);
    return a;
  },
  jar_shelf: () => {
    const a = new Carver(9106, 0.4);
    const { w, d, rows } = SHELF;
    const tall = 2.2;
    a.box([w, 0.02, tall], [0, d / 2 - 0.01, tall / 2], blend(PINE, 0xffffff, 0.16));
    for (const side of SIDES) a.box([0.045, d, tall], [side * (w / 2 - 0.022), 0, tall / 2], WHITE, 0.01, PAINTED);
    for (const row of rows) a.box([w - 0.08, d - 0.02, 0.025], [0, 0, row - 0.0125], WALNUT);
    drawers(a, 3, 1, w - 0.09, 0.06, rows[0] - 0.04, -d / 2 + 0.012);
    a.box([w - 0.08, d - 0.04, rows[0] - 0.04], [0, 0.015, (rows[0] - 0.04) / 2 + 0.02], WHITE, 0, PAINTED);
    a.box([w + 0.05, d + 0.05, 0.06], [0, 0, tall + 0.03], WALNUT, 0.014);
    return a;
  },
  window_table: () => {
    const a = new Carver(9107, 0.3);
    a.box([1.3, 0.4, 0.04], [0, 0, 0.62], MARBLE, 0.01);
    a.box([1.2, 0.34, 0.1], [0, 0, 0.55], WHITE, 0.008, PAINTED);
    for (const x of SIDES) for (const y of SIDES) turned(a, [[0.022, 0], [0.03, 0.05], [0.02, 0.1], [0.034, 0.4], [0.034, 0.5]], [x * 0.55, y * 0.13, 0], BRASS, 10);
    a.box([0.42, 0.26, 0.16], [0, 0.02, 0.72], WALNUT, 0.012);
    return a;
  },
  waiting_bench: () => {
    const a = new Carver(9108, 0.3);
    const { w, up } = BENCH;
    a.box([w, 0.4, 0.05], [0, 0, up - 0.025], WALNUT, 0.018);
    a.box([w - 0.06, 0.36, 0.05], [0, -0.005, up + 0.02], PINE, 0.022);
    a.box([w, 0.04, 0.34], [0, 0.18, up + 0.3], WALNUT, 0.014);
    for (const x of SIDES) for (const y of SIDES) turned(a, [[0.02, 0], [0.028, 0.06], [0.018, 0.12], [0.03, 0.3], [0.03, up - 0.05]], [x * (w / 2 - 0.09), y * 0.14, 0], WALNUT, 9);
    for (const x of SIDES) a.box([0.04, 0.03, 0.36], [x * (w / 2 - 0.12), 0.185, up + 0.13], WALNUT);
    return a;
  },
  globe_lamp: () => {
    const a = new Carver(9109, 0);
    disc(a, 0.07, 0.025, [0, 0, -0.025], BRASS, 14);
    a.cylinder(0.008, 0.4, [0, 0, -0.42], BRASS, 0, 6);
    turned(a, [[0.05, 0], [0.07, 0.03], [0.02, 0.06]], [0, 0, -0.45], BRASS, 14);
    a.ball(0.12, [0, 0, -0.55], 0xffe9bf, 2, LIT);
    return a;
  },
  green_cross: () => {
    const a = new Carver(9110, 0.05);
    a.box([0.6, 0.04, 0.6], [0, 0, 0], LABEL, 0.02);
    a.box([0.46, 0.03, 0.15], [0, -0.03, 0], 0x3fbf7a, 0, LIT);
    for (const side of SIDES) a.box([0.15, 0.03, 0.155], [0, -0.03, side * 0.1525], 0x3fbf7a, 0, LIT);
    return a;
  },
  herb_bunch: () => {
    const a = new Carver(9111, 0.1);
    a.cylinder(0.004, 0.16, [0, 0, -0.16], CORD, 0, 5);
    turned(a, [[0.022, 0], [0.028, 0.02], [0.022, 0.04]], [0, 0, -0.2], CORD, 8);
    for (let i = 0; i < 9; i += 1) {
      const [turn, lean] = [i * 2.4, 0.12 + (i % 3) * 0.13];
      const tip: Vec = [Math.cos(turn) * lean * 0.36, Math.sin(turn) * lean * 0.36, -0.42 - (i % 2) * 0.06];
      a.tube([[0, 0, -0.17], [tip[0] * 0.6, tip[1] * 0.6, -0.3], tip], 0.005, LEAVES[2], 4);
      a.ball(0.045, tip, i % 3 ? LEAVES[i % 2]! : 0xa88ac8, 1, { rough: 0.35, stretch: [0.8, 0.8, 1.5] });
    }
    return a;
  },
} as const;
