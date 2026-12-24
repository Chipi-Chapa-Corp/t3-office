import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { along, BRASS, disc, IRON, LEAVES, LIT, PAINTED, SIDES, TAU, turned, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";
import { boards, drawers, flatAt, grain, LIFT, lyingAt, print, radiusOf, roundAt, stroke } from "./handwork.ts";
import { COPPER, GILT, GLAZED, INK, LABEL, MARBLE, PINE, POLISHED, VEIN } from "./palette.ts";
import { BENCH, CHEST, COIL, coilAt, KETTLE, RING, SHELF, WALL } from "./sizes.ts";
import { slide } from "./slide.ts";

const HALF = Math.PI / RING.segments;
const COIL_STEPS = 96;
const CORD = 0xb08a5a;
const LAVENDER = 0x9d86c9;
const CUSHION = 0x3f6f62;
const SOOT = 0x7d3f2a;
const HAMMERED = 0xdb8b62;
const KETTLE_WALL = [[0, -0.006], [0.05, 0], [0.13, 0.01], [0.195, 0.045], [0.24, 0.1], [0.258, 0.155], [0.26, 0.2], [0.252, 0.25], [0.232, 0.305], [0.196, 0.355], [0.146, 0.395], [0.105, 0.425], [0.084, 0.455], [0.074, 0.49]] as const;
const SPINDLE = [[0.017, 0], [0.026, 0.015], [0.026, 0.03], [0.018, 0.045], [0.022, 0.09], [0.034, 0.16], [0.036, 0.21], [0.026, 0.28], [0.019, 0.31], [0.031, 0.325], [0.031, 0.34], [0.021, 0.355], [0.029, 0.41]] as const;
const DIAL = { up: 0.3, out: 0.262, radius: 0.066 } as const;

function wedge(from: number, to: number): (readonly [number, number])[] {
  return ([[-1, from], [1, from], [1, to], [-1, to]] as const).map(([side, radius]) => [side * radius * Math.sin(HALF), -radius * Math.cos(HALF)] as const);
}

function counterSegment(seed: number, herb: number): Carver {
  const a = new Carver(seed, 0.35);
  const { inner, outer, top } = RING;
  a.plate(wedge(inner + 0.1, outer - 0.17), 0.08, [0, 0, 0], IRON);
  a.plate(wedge(inner + 0.05, outer - 0.11), top - 0.13, [0, 0, 0.08], WHITE, 0, { ...PAINTED, foot: 0xd0d0d0 });
  a.plate(wedge(inner + 0.03, outer - 0.085), 0.03, [0, 0, top - 0.084], WHITE, 0.009, PAINTED);
  a.plate(wedge(inner + 0.012, outer - 0.012), 0.014, [0, 0, top - 0.055], blend(MARBLE, INK, 0.12), 0.004, GLAZED);
  a.plate(wedge(inner, outer), 0.041, [0, 0, top - 0.041], MARBLE, 0.011, GLAZED);
  const front = (outer - 0.11) * Math.cos(HALF);
  drawers(a, { columns: 2, rows: 3, width: 2 * (outer - 0.11) * Math.sin(HALF) - 0.03, from: 0.12, to: top - 0.09, front: -front, herb });
  const sheet = lyingAt([0, 0, top + LIFT]);
  for (let i = 0; i < 3; i += 1) {
    const heading = (a.random() - 0.5) * 0.5;
    const line = Array.from({ length: 7 }, (_, k) => {
      const reach = inner + 0.03 + (k / 6) * (outer - inner - 0.07);
      const angle = Math.max(-0.9, Math.min(0.9, (i - 1) * 0.55 + heading * (k / 3 - 1) + (a.random() - 0.5) * 0.3)) * HALF;
      return [Math.sin(angle) * reach, -Math.cos(angle) * reach] as const;
    });
    stroke(a, line, 0.004 + a.random() * 0.004, VEIN, sheet);
    stroke(a, line.slice(2, 5).map(([x, y], k) => [x + k * 0.014, y - k * 0.012] as const), 0.0025, VEIN, sheet);
  }
  return a;
}

function gauge(a: Carver): void {
  const { up, out, radius } = DIAL;
  a.at([0, -out + 0.05, up], [UP, 0, 0], () => {
    turned(a, [[0.03, 0], [0.03, 0.036], [radius, 0.042], [radius + 0.006, 0.048], [radius + 0.006, 0.062], [radius, 0.068], [radius - 0.006, 0.066], [radius - 0.007, 0.058]], [0, 0, 0], BRASS, 28, POLISHED);
    disc(a, radius - 0.006, 0.002, [0, 0, 0.056], LABEL, 28);
  });
  const face = flatAt([0, -out - 0.008 - LIFT, up]);
  for (let i = 0; i <= 10; i += 1) {
    const [angle, inside] = [(i / 10 - 0.5) * 4.4, i % 5 ? 0.047 : 0.041];
    stroke(a, [inside, 0.054].map((reach) => [Math.sin(angle) * reach, Math.cos(angle) * reach] as const), i % 5 ? 0.0018 : 0.003, i > 7 ? 0xc2452f : INK, face);
  }
  print(a, "MILD", 0.0105, flatAt([-0.021, -out - 0.008 - LIFT, up - 0.026]));
  print(a, "WILD", 0.0105, flatAt([0.021, -out - 0.008 - LIFT, up - 0.026]), 0, 0xc2452f);
  a.box([0.004, 0.0025, 0.05], [0.011, -out - 0.0145, up + 0.016], 0xc2452f, 0.001, { turn: [0, 0.6, 0] });
  a.at([0, -out - 0.0125, up], [UP, 0, 0], () => turned(a, [[0.006, 0], [0.006, 0.005], [0, 0.007]], [0, 0, 0], BRASS, 10, POLISHED));
}

function crossOf(arm: number, half: number): (readonly [number, number])[] {
  return [[-half, -arm], [half, -arm], [half, -half], [arm, -half], [arm, half], [half, half], [half, arm], [-half, arm], [-half, half], [-arm, half], [-arm, -half], [-half, -half]];
}

function hem(across: number, deep: number, round: number): (readonly [number, number])[] {
  return ([[1, -1], [1, 1], [-1, 1], [-1, -1]] as const).flatMap(([x, y], corner) => [0, 0.5, 1].map((share) => {
    const angle = (corner - 1 + share) * UP;
    return [x * (across - round) + Math.cos(angle) * round, y * (deep - round) + Math.sin(angle) * round] as const;
  }));
}

function rod(a: Carver, profile: readonly (readonly [number, number])[], at: Vec, tall: number, color: number): void {
  turned(a, profile.map(([r, z]) => [r, (z / profile.at(-1)![1]) * tall] as const), at, color, 14, GLAZED);
}

export const FURNITURE = {
  counter_segment: () => counterSegment(9101, 0),
  counter_corner: () => counterSegment(9112, 6),
  still_kettle: () => {
    const a = new Carver(9102, 0.3);
    turned(a, KETTLE_WALL.slice(0, 7), [0, 0, 0], COPPER, 40, { ...POLISHED, foot: SOOT });
    turned(a, KETTLE_WALL.slice(6), [0, 0, 0], HAMMERED, 40, { ...POLISHED, foot: COPPER });
    turned(a, [[0.074, 0.49], [0.066, 0.56], [0.064, 0.78]], [0, 0, 0], COPPER, 24, { ...POLISHED, foot: HAMMERED });
    for (const [r, z, half] of [[0.262, 0.2, 0.017], [0.079, 0.487, 0.013], [0.067, 0.72, 0.016]] as const) turned(a, [[r - 0.004, z - half - 0.003], [r + 0.004, z - half], [r + 0.0065, z - half * 0.4], [r + 0.0065, z + half * 0.4], [r + 0.004, z + half], [r - 0.004, z + half + 0.003]], [0, 0, 0], BRASS, r > 0.1 ? 40 : 24, POLISHED);
    for (let i = 0; i < 20; i += 1) a.ball(0.0075, [Math.cos((i / 20) * TAU) * 0.2685, Math.sin((i / 20) * TAU) * 0.2685, 0.2], GILT, 1, { ...POLISHED, stretch: [0.8, 0.8, 1] });
    for (let i = 0; i < 8; i += 1) a.ball(0.0065, [Math.cos((i / 8) * TAU) * 0.0755, Math.sin((i / 8) * TAU) * 0.0755, 0.72], GILT, 1, POLISHED);
    const radiusAt = radiusOf(KETTLE_WALL, LIFT);
    for (const turn of [0.95, 3.6]) a.at([0, 0, 0], [0, 0, turn], () => {
      const seam = [0.23, 0.26, 0.29, 0.32, 0.35, 0.38];
      stroke(a, seam.map((z) => [0, z] as const), 0.003, SOOT, roundAt(radiusAt, 0.3));
      for (const z of seam) a.ball(0.0055, [0.013, -radiusAt(z), z], HAMMERED, 1, POLISHED);
    });
    const [x, , out] = coilAt(0);
    const [ahead, aside] = [Math.hypot(x, out - RING.out), COIL.tube + 0.006];
    const [dx, dy] = [x / ahead, (RING.out - out) / ahead];
    for (const [reach, wide, thick] of [[0.236, aside + 0.012, 0.012], [0.252, aside, 0.008]] as const) a.tube(Array.from({ length: 24 }, (_, i): Vec => {
      const [sin, cos] = [Math.sin((i / 24) * TAU) * wide, Math.cos((i / 24) * TAU) * wide];
      return [dx * reach - dy * cos, dy * reach + dx * cos, COIL.from - KETTLE.up + sin];
    }), thick, BRASS, 6, { ...POLISHED, isClosed: true });
    gauge(a);
    return a;
  },
  glass_coil: () => {
    const a = new Carver(9103, 0);
    slide(a, COIL_STEPS, 22);
    return a;
  },
  phial_wall: () => {
    const a = new Carver(9104, 0.3);
    const { w, rows, pitch, up } = WALL;
    const [foot, head] = [up - 0.06, up + rows * pitch];
    const backing = blend(PINE, 0xffffff, 0.16);
    a.box([w, 0.03, head - foot], [0, 0.085, (head + foot) / 2], backing);
    boards(a, w - 0.08, [foot, head], 0.0692, 18, blend(backing, INK, 0.3));
    for (const side of SIDES) {
      const x = side * (w / 2);
      a.box([0.07, 0.2, head - foot + 0.34], [x, 0, (head + foot) / 2 + 0.17], WHITE, 0.012, { ...PAINTED, foot: 0xd8d8d8 });
      a.box([0.09, 0.22, 0.11], [x, 0, foot + 0.045], WHITE, 0.01, PAINTED);
      a.box([0.09, 0.22, 0.03], [x, 0, head - 0.02], WHITE, 0.008, PAINTED);
      for (const groove of [-0.017, 0, 0.017]) a.box([0.007, 0.002, head - foot - 0.2], [x + groove, -0.1005, (head + foot) / 2 + 0.03], 0x9a9a9a, 0, PAINTED);
    }
    for (let row = 0; row < rows; row += 1) {
      a.box([w - 0.07, 0.15, 0.018], [0, 0.005, up - 0.009 + row * pitch], MARBLE, 0.004, GLAZED);
      a.box([w - 0.072, 0.004, 0.007], [0, -0.0715, up - 0.009 + row * pitch], BRASS, 0, POLISHED);
    }
    a.box([w + 0.12, 0.22, 0.3], [0, 0, head + 0.17], WHITE, 0.02, PAINTED);
    a.box([w - 0.02, 0.006, 0.19], [0, -0.111, head + 0.17], 0xc4c4c4, 0.003, PAINTED);
    a.box([w + 0.16, 0.25, 0.022], [0, -0.005, head + 0.3], WHITE, 0.008, PAINTED);
    along(42, w + 0.1, (x) => a.box([0.03, 0.02, 0.026], [x, -0.118, head + 0.277], WHITE, 0.003, PAINTED));
    a.box([w + 0.22, 0.28, 0.045], [0, -0.01, head + 0.335], WALNUT, 0.014, GLAZED);
    for (const [word, x] of [["PICK THREE", -0.87], ["GRIND", 0.66], ["DRINK", 1.09]] as const) a.write(word, 0.1, [x, -0.117, head + 0.17], LABEL, [0, 0, 0], 0.0085);
    a.ball(0.017, [0.875, -0.115, head + 0.17], BRASS, 2, POLISHED);
    a.at([0, -0.105, head + 0.17], [UP, 0, 0], () => {
      turned(a, [[0.1, 0], [0.1, 0.014], [0.106, 0.022], [0.117, 0.022], [0.122, 0.012], [0.12, 0]], [0, 0, 0], BRASS, 36, POLISHED);
      disc(a, 0.102, 0.013, [0, 0, 0], PINE, 36, 0, GLAZED);
    });
    for (const [wide, tall] of [[0.13, 0.042], [0.042, 0.13]] as const) a.box([wide, 0.014, tall], [0, -0.123, head + 0.17], LABEL, 0.004, GLAZED);
    return a;
  },
  drawer_chest: () => {
    const a = new Carver(9105, 0.35);
    const { w, d, h } = CHEST;
    a.box([w - 0.06, d - 0.06, 0.08], [0, 0.02, 0.04], IRON);
    a.box([w, d - 0.03, h - 0.12], [0, 0.015, 0.08 + (h - 0.12) / 2], WHITE, 0.01, { ...PAINTED, foot: 0xd0d0d0 });
    a.box([w + 0.012, d - 0.012, 0.03], [0, 0.008, 0.09], WHITE, 0.008, PAINTED);
    drawers(a, { columns: 5, rows: 4, width: w - 0.05, from: 0.11, to: h - 0.06, front: -d / 2 + 0.03, herb: 3, ajar: 12 });
    a.box([w + 0.012, d, 0.014], [0, 0, h - 0.047], blend(MARBLE, INK, 0.12), 0.004, GLAZED);
    a.box([w + 0.03, d + 0.02, 0.04], [0, 0, h - 0.02], MARBLE, 0.012, GLAZED);
    const sheet = lyingAt([0, 0, h + LIFT]);
    for (let i = 0; i < 6; i += 1) {
      const from = (i / 6 - 0.45) * w;
      stroke(a, Array.from({ length: 6 }, (_, k) => [from + k * 0.05 + a.random() * 0.03, (k / 5 - 0.5) * (d - 0.03)] as const), 0.003 + a.random() * 0.004, VEIN, sheet);
    }
    return a;
  },
  jar_shelf: () => {
    const a = new Carver(9106, 0.4);
    const { w, d, rows } = SHELF;
    const tall = 2.2;
    const backing = blend(PINE, 0xffffff, 0.16);
    a.box([w, 0.02, tall], [0, d / 2 - 0.01, tall / 2], backing);
    boards(a, w - 0.09, [rows[0], tall], d / 2 - 0.0208, 7, blend(backing, INK, 0.3));
    for (const side of SIDES) {
      a.box([0.045, d, tall], [side * (w / 2 - 0.022), 0, tall / 2], WHITE, 0.01, { ...PAINTED, foot: 0xd8d8d8 });
      a.box([0.055, d + 0.012, 0.09], [side * (w / 2 - 0.022), 0, 0.045], WHITE, 0.01, PAINTED);
      a.box([0.01, 0.002, tall - 0.5], [side * (w / 2 - 0.022), -d / 2 - 0.0005, tall / 2 + 0.12], 0xb4b4b4, 0, PAINTED);
    }
    for (const row of rows) {
      a.box([w - 0.08, d - 0.02, 0.025], [0, 0, row - 0.0125], WALNUT, 0.005, GLAZED);
      grain(a, [w - 0.1, 0.05], [0, -d / 2 + 0.036, row], WALNUT, 3);
    }
    a.box([w - 0.08, d - 0.04, rows[0] - 0.04], [0, 0.015, (rows[0] - 0.04) / 2 + 0.02], WHITE, 0, PAINTED);
    drawers(a, { columns: 3, rows: 1, width: w - 0.09, from: 0.06, to: rows[0] - 0.04, front: -d / 2 + 0.035, herb: 9 });
    a.box([w + 0.02, d + 0.02, 0.03], [0, 0, tall - 0.005], WHITE, 0.008, PAINTED);
    a.box([w + 0.05, d + 0.05, 0.05], [0, 0, tall + 0.035], WALNUT, 0.014, GLAZED);
    return a;
  },
  window_table: () => {
    const a = new Carver(9107, 0.3);
    a.box([1.3, 0.4, 0.036], [0, 0, 0.622], MARBLE, 0.012, GLAZED);
    a.box([1.26, 0.37, 0.014], [0, 0, 0.6], blend(MARBLE, INK, 0.12), 0.004, GLAZED);
    a.box([1.2, 0.34, 0.09], [0, 0, 0.548], WHITE, 0.008, PAINTED);
    a.box([1.08, 0.346, 0.05], [0, 0, 0.55], 0xdedede, 0.004, PAINTED);
    const sheet = lyingAt([0, 0, 0.64 + LIFT]);
    for (let i = 0; i < 6; i += 1) stroke(a, Array.from({ length: 5 }, (_, k) => [-0.62 + i * 0.2 + k * 0.05 + a.random() * 0.04, (k / 4 - 0.5) * 0.37] as const), 0.003 + a.random() * 0.004, VEIN, sheet);
    for (const x of SIDES) for (const y of SIDES) {
      rod(a, SPINDLE, [x * 0.55, y * 0.13, 0], 0.44, WALNUT);
      a.box([0.062, 0.062, 0.075], [x * 0.55, y * 0.13, 0.47], WALNUT, 0.008, GLAZED);
    }
    for (const x of SIDES) a.box([0.03, 0.24, 0.024], [x * 0.55, 0, 0.16], WALNUT, 0.007, GLAZED);
    a.box([1.1, 0.026, 0.02], [0, 0, 0.16], WALNUT, 0.007, GLAZED);
    a.box([0.42, 0.26, 0.13], [0, 0.02, 0.705], WALNUT, 0.006, GLAZED);
    a.box([0.36, 0.264, 0.075], [0, 0.02, 0.7], blend(WALNUT, 0xffffff, 0.09), 0.004, GLAZED);
    a.box([0.45, 0.29, 0.03], [0, 0.02, 0.785], blend(WALNUT, 0xffffff, 0.06), 0.01, GLAZED);
    grain(a, [0.41, 0.25], [0, 0.02, 0.8], WALNUT, 8);
    return a;
  },
  waiting_bench: () => {
    const a = new Carver(9108, 0.3);
    const { w, up } = BENCH;
    a.box([w, 0.4, 0.045], [0, 0, up - 0.0225], WALNUT, 0.016, GLAZED);
    a.box([w - 0.07, 0.34, 0.05], [0, 0, up - 0.07], blend(WALNUT, INK, 0.2), 0.006, GLAZED);
    a.box([w - 0.06, 0.35, 0.05], [0, -0.005, up + 0.02], CUSHION, 0.022, { foot: blend(CUSHION, INK, 0.35) });
    a.tube(hem(w / 2 - 0.034, 0.172, 0.03).map(([x, y]): Vec => [x, y - 0.005, up + 0.022]), 0.006, blend(CUSHION, WHITE, 0.25), 6, { isClosed: true });
    for (const button of [-0.36, -0.12, 0.12, 0.36]) a.ball(0.012, [button, -0.005, up + 0.044], blend(CUSHION, INK, 0.25), 1, { stretch: [1, 1, 0.5] });
    a.box([w, 0.034, 0.085], [0, 0.185, up + 0.435], WALNUT, 0.014, GLAZED);
    a.box([w - 0.06, 0.026, 0.03], [0, 0.185, up + 0.1], WALNUT, 0.008, GLAZED);
    along(11, w - 0.16, (at) => rod(a, [[0.007, 0], [0.012, 0.35], [0.0135, 0.5], [0.012, 0.65], [0.007, 1]], [at, 0.185, up + 0.11], 0.285, WALNUT));
    for (const side of SIDES) {
      a.box([0.04, 0.036, 0.47], [side * (w / 2 - 0.026), 0.185, up + 0.22], WALNUT, 0.01, GLAZED);
      a.box([0.026, 0.27, 0.022], [side * (w / 2 - 0.09), 0, 0.15], WALNUT, 0.007, GLAZED);
      for (const end of SIDES) rod(a, SPINDLE, [side * (w / 2 - 0.09), end * 0.14, 0], up - 0.045, WALNUT);
    }
    a.box([w - 0.18, 0.024, 0.02], [0, 0, 0.15], WALNUT, 0.007, GLAZED);
    return a;
  },
  globe_lamp: () => {
    const a = new Carver(9109, 0);
    turned(a, [[0, -0.05], [0.02, -0.048], [0.03, -0.036], [0.06, -0.026], [0.072, -0.012], [0.074, 0]], [0, 0, 0], BRASS, 28, POLISHED);
    a.cylinder(0.0075, 0.36, [0, 0, -0.41], BRASS, 0, 10, POLISHED);
    turned(a, [[0.008, -0.026], [0.017, -0.012], [0.019, 0], [0.017, 0.012], [0.008, 0.026]], [0, 0, -0.24], BRASS, 14, POLISHED);
    turned(a, [[0.071, -0.463], [0.075, -0.452], [0.068, -0.44], [0.046, -0.426], [0.03, -0.41], [0.014, -0.398], [0.008, -0.38]], [0, 0, 0], BRASS, 28, POLISHED);
    for (let i = 0; i < 3; i += 1) a.at([0, 0, -0.451], [0, 0, (i / 3) * TAU], () => a.ball(0.0085, [0.08, 0, 0], BRASS, 1, POLISHED));
    const bowl = Array.from({ length: 13 }, (_, i) => {
      const angle = -Math.PI / 2 + (i / 12) * (Math.PI / 2 + 0.95);
      return [Math.max(0, Math.cos(angle)) * 0.12, Math.sin(angle) * 0.12] as const;
    });
    a.lathe(bowl, [0, 0, -0.55], 0xf0c078, 32, { ...LIT, foot: 0xfff1cf, isOpen: true, smooth: 80 });
    turned(a, [[0, -0.024], [0.006, -0.02], [0.01, -0.008], [0.018, 0.002], [0.02, 0.008]], [0, 0, -0.673], BRASS, 14, POLISHED);
    return a;
  },
  green_cross: () => {
    const a = new Carver(9110, 0.05);
    a.box([0.6, 0.03, 0.6], [0, 0.005, 0], LABEL, 0.012, GLAZED);
    a.box([0.56, 0.006, 0.56], [0, -0.011, 0], PINE, 0.003, GLAZED);
    a.box([0.52, 0.006, 0.52], [0, -0.013, 0], LABEL, 0.003, GLAZED);
    a.plate(crossOf(0.23, 0.085), 0.03, [0, -0.012, 0], PINE, 0.006, { ...GLAZED, turn: [UP, 0, 0] });
    a.plate(crossOf(0.215, 0.07), 0.012, [0, -0.036, 0], 0x3fbf7a, 0.005, { ...LIT, turn: [UP, 0, 0] });
    for (const x of SIDES) for (const z of SIDES) a.at([x * 0.268, -0.01, z * 0.268], [UP, 0, 0], () => turned(a, [[0.011, 0], [0.011, 0.004], [0, 0.008]], [0, 0, 0], BRASS, 10, POLISHED));
    return a;
  },
  herb_bunch: () => {
    const a = new Carver(9111, 0.1);
    turned(a, [[0.003, -0.034], [0.013, -0.03], [0.013, 0]], [0, 0, 0], IRON, 8);
    a.cylinder(0.0035, 0.15, [0, 0, -0.17], CORD, 0, 5);
    for (const z of [-0.176, -0.186, -0.196]) a.ring(0.021, 0.0055, [0, 0, z], blend(CORD, z < -0.19 ? INK : WHITE, 0.12), 12, 5);
    for (let i = 0; i < 11; i += 1) {
      const [turn, lean, long] = [i * 2.4, 0.1 + (i % 4) * 0.12, 0.2 + (i % 3) * 0.035];
      const at = (share: number): Vec => [Math.cos(turn) * (0.012 + lean * 0.4 * share ** 1.4), Math.sin(turn) * (0.012 + lean * 0.4 * share ** 1.4), -0.15 - long * share];
      a.tube([[Math.cos(turn) * 0.02, Math.sin(turn) * 0.02, -0.135 - (i % 3) * 0.012], at(0.12), at(0.6), at(1)], 0.0032, blend(LEAVES[2], CORD, 0.25), 4);
      if (i % 3 === 0) {
        a.at(at(0.94), [Math.PI - lean * 0.8, 0, turn - UP], () => a.lathe([[0.004, 0], [0.014, 0.01], [0.009, 0.022], [0.017, 0.034], [0.011, 0.047], [0.016, 0.059], [0.009, 0.071], [0.011, 0.081], [0, 0.098]], [0, 0, 0], LAVENDER, 7, { foot: blend(LAVENDER, INK, 0.3), smooth: 20 }));
        continue;
      }
      for (let k = 0; k < 5; k += 1) a.leaf(0.062, 0.036, at(0.45 + k * 0.13), [-0.75 - k * 0.12, 0, turn - UP + (k % 2 ? 1 : -1) * (1.25 - k * 0.28)], LEAVES[i % 2]!, LEAVES[2], 0);
    }
    return a;
  },
} as const;
