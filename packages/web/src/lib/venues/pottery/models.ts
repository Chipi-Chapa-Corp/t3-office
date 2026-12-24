import { Carver } from "../../world/carver.ts";
import type { Answer } from "../../world/register.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { BRASS, CREAM, IRON, OAK, SIDES, STEEL, TAU, turned, UP, WALNUT } from "../../world/shopJoinery.ts";
import { CLAY_TONES, GLAZES } from "./glazes.ts";
import { bolt, carve, FURNITURE, hungCloth, pillow, printLines, RED } from "./furniture.ts";
import { KILN_MODELS } from "./kiln.ts";
import { INK, KRAFT, PLASTER, SAGE, SLIP, TWINE } from "./palette.ts";
import { RACK, TUBS, WHEEL } from "./sizes.ts";

const LEATHER = 0x7d4a38;

function trestle(a: Carver, w: number, d: number, h: number, color: number): void {
  for (const x of SIDES) for (const y of SIDES) a.box([0.075, 0.075, h - 0.05], [x * (w / 2 - 0.09), y * (d / 2 - 0.08), (h - 0.05) / 2], color, 0.008);
  for (const x of SIDES) a.box([0.05, d - 0.2, 0.06], [x * (w / 2 - 0.09), 0, 0.2], color, 0.006);
  a.box([w - 0.2, 0.05, 0.06], [0, 0.06, 0.2], color, 0.006);
}

function planks(a: Carver, w: number, d: number, z: number, count: number, color: number): void {
  for (let i = 0; i < count; i += 1) a.box([w, d / count - 0.006, 0.05], [0, ((i + 0.5) / count - 0.5) * d, z - 0.025], blend(color, WALNUT, a.random() * 0.24), 0.007);
}

function tub(a: Carver, x: number, y: number, z: number, radius: number, h: number, fill: number): void {
  const staves = 16;
  const wood = Array.from({ length: staves }, () => blend(OAK, WALNUT, a.random() * 0.5));
  const hoop = (reach: number, up: number) => Array.from({ length: staves + 1 }, (_, i): Vec => [x + Math.cos((i / staves) * TAU) * reach, y + Math.sin((i / staves) * TAU) * reach, z + up]);
  a.sheet([hoop(radius - 0.004, 0), hoop(radius + 0.012, h - 0.006), hoop(radius + 0.006, h), hoop(radius - 0.006, h), hoop(radius - 0.012, h - 0.006), hoop(radius - 0.012, h * 0.8)], [x, y, z + h * 0.9], (_, i) => ({ color: wood[i]! }), 10);
  for (const up of [0.18, 0.72]) a.ring(radius + 0.01 * up + 0.004, 0.008, [x, y, z + h * up], IRON, 24, 4);
  a.lathe([[radius - 0.012, 0], [radius * 0.6, 0.004], [radius * 0.52, 0.001], [radius * 0.3, 0.003], [0, 0]], [x, y, z + h * 0.88], fill, 24, { code: 230, smooth: 60, isOpen: true });
}

function wheelFrame(a: Carver): void {
  for (const x of SIDES) {
    a.box([0.07, 0.07, 0.56], [x * 0.4, -0.36, 0.28], WALNUT, 0.008);
    a.box([0.07, 0.07, 0.66], [x * 0.36, 0.72, 0.33], WALNUT, 0.008);
    a.box([0.06, 1.05, 0.08], [x * 0.4, 0.13, 0.1], WALNUT, 0.008);
    a.box([0.07, 1.05, 0.07], [x * 0.4, 0.13, 0.52], OAK, 0.008);
    for (const [y, z] of [[-0.36, 0.52], [-0.36, 0.1], [0.24, 0.52], [0.62, 0.52]] as const) {
      bolt(a, 0.017, 0.004, [x * 0.434, y, z], [0, x * UP, 0], IRON);
      bolt(a, 0.01, 0.01, [x * 0.434, y, z], [0, x * UP, 0]);
    }
    for (const y of [-0.408, 0.668]) a.box([0.036, 0.024, 0.05], [x * 0.4, y, 0.52], WALNUT, 0.004);
  }
  a.box([0.86, 0.07, 0.09], [0, -0.38, 0.12], WALNUT, 0.012);
  a.box([0.86, 0.09, 0.07], [0, -0.38, 0.52], OAK, 0.008);
  a.box([0.8, 0.1, 0.07], [0, 0.24, 0.52], OAK, 0.008);
  a.box([0.8, 0.42, 0.045], [0, 0.68, 0.655], OAK, 0.02);
  pillow(a, [0.64, 0.38, 0.075], [0, 0.68, 0.692], LEATHER, 0);
  for (const y of SIDES) for (let i = 0; i < 6; i += 1) bolt(a, 0.007, 0.005, [(i - 2.5) * 0.11, 0.68 + y * 0.197, 0.677], [0, 0, 0], BRASS);
  a.lathe([[0.33, 0], [0.35, 0.03], [0.35, 0.118], [0.357, 0.126], [0.35, 0.135], [0.335, 0.13], [0.325, 0.12], [0.325, 0.035], [0.06, 0.03]], [0, -0.06, 0.4], SAGE, 40, { smooth: 50, isOpen: true });
  turned(a, [[0.325, 0.028], [0.27, 0.033], [0.25, 0.029], [0.21, 0.034], [0.19, 0.03], [0.06, 0.036]], [0, -0.06, 0.4], SLIP, 32, { code: 230 });
  for (const [turn, long] of [[0.5, 0.05], [0.9, 0.09], [2.3, 0.06], [3.9, 0.08], [5.4, 0.04]] as const) {
    const [x, y] = [Math.cos(turn) * 0.352, Math.sin(turn) * 0.352 - 0.06];
    a.tube([[x, y, 0.53], [x, y, 0.53 - long]], 0.005, SLIP, 5, { code: 230 });
    a.ball(0.0075, [x, y, 0.53 - long], SLIP, 1, { code: 230 });
  }
  a.box([0.24, 0.24, 0.02], [0.53, -0.04, 0.56], OAK, 0.006);
  for (const y of SIDES) a.box([0.24, 0.012, 0.034], [0.53, -0.04 + y * 0.12, 0.567], WALNUT, 0.003);
  turned(a, [[0.062, 0], [0.075, 0.105], [0.08, 0.112], [0.07, 0.112], [0.058, 0.01]], [0.53, -0.08, 0.57], 0x5f7f8c, 24, { code: 230 });
  a.cylinder(0.066, 0.006, [0.53, -0.08, 0.651], 0xb79a88, 0, 20, { code: 230 });
  a.ball(0.034, [0.59, 0.03, 0.592], 0xe3c26b, 2, { stretch: [1.2, 1, 0.75], rough: 0.12 });
  a.box([0.075, 0.034, 0.006], [0.48, 0.03, 0.574], 0x9c5a3a, 0.003, { turn: [0, 0, 0.5] });
  a.tube([[0.44, 0.065, 0.575], [0.5, 0.055, 0.574], [0.54, 0.068, 0.575]], 0.0015, STEEL, 4);
  for (const x of [0.44, 0.54]) a.cylinder(0.006, 0.04, [x, 0.085, 0.576], OAK, 0.002, 8, { turn: [UP, 0, 0] });
}

function tools(a: Carver, x: number, y: number, z: number): void {
  turned(a, [[0.045, 0], [0.058, 0.05], [0.05, 0.12], [0.054, 0.135]], [x, y, z], GLAZES[0].fired, 14, { code: 230 });
  for (let i = 0; i < 6; i += 1) {
    const [turn, lean] = [i * 1.05, 0.024 + (i % 2) * 0.012];
    const foot: Vec = [x + Math.cos(turn) * 0.02, y + Math.sin(turn) * 0.02, z + 0.04];
    const tip: Vec = [x + Math.cos(turn) * (0.03 + lean), y + Math.sin(turn) * (0.03 + lean), z + 0.25 + (i % 3) * 0.025];
    a.tube([foot, tip], 0.006, [OAK, WALNUT, 0x9c5a3a][i % 3]!, 5);
    if (i % 2) a.ring(0.016, 0.0028, [tip[0], tip[1], tip[2] + 0.014], STEEL, 10, 4, [UP, 0, turn]);
    else a.ball(0.012, tip, STEEL, 1, { stretch: [0.5, 1, 2] });
  }
}

export const MODELS = {
  ...KILN_MODELS,
  ...FURNITURE,
  wheel: carve(4201, 0.3, wheelFrame),
  wheel_head: carve(4202, 0, (a) => {
    a.cylinder(WHEEL.radius, 0.022, [0, 0, WHEEL.head - 0.022], 0xaab0b2, 0.004, 40);
    for (const r of [0.06, 0.11, 0.15]) a.ring(r, 0.0016, [0, 0, WHEEL.head], 0x7f8688, 32, 4);
    a.cylinder(0.02, 0.4, [0, 0, 0.1], IRON, 0, 10);
    a.cylinder(WHEEL.flywheel, 0.08, [0, 0, 0.13], 0x9d9385, 0.012, 40);
    a.ring(WHEEL.flywheel, 0.009, [0, 0, 0.17], IRON, 40, 5);
    for (let i = 0; i < 4; i += 1) a.box([0.11, 0.7, 0.012], [0, 0, 0.214], WALNUT, 0.004, { turn: [0, 0, (i * Math.PI) / 4] });
  }),
  rack: carve(4203, 0.35, (a) => {
    for (const x of SIDES) for (const y of SIDES) a.box([0.05, 0.05, 2.42], [x * (RACK.width / 2), y * (RACK.depth / 2 - 0.03), 1.21], OAK, 0.006);
    for (const z of RACK.boards) {
      for (const x of SIDES) a.box([0.03, RACK.depth, 0.04], [x * (RACK.width / 2 - 0.02), 0, z - 0.045], WALNUT, 0.004);
      for (const y of [-0.1, 0.1]) a.box([RACK.width + 0.16, 0.18, 0.024], [a.random() * 0.05 - 0.025, y, z - 0.012], blend(0xd9bd92, 0xb99467, a.random()), 0.004);
    }
    a.box([RACK.width + 0.08, 0.05, 0.05], [0, 0.17, 2.4], WALNUT, 0.006);
    for (const turn of SIDES) a.tube([[turn * (RACK.width / 2 - 0.02), 0.19, 0.4], [-turn * (RACK.width / 2 - 0.02), 0.19, 2.3]], 0.005, STEEL, 5);
    for (const [i, z] of RACK.boards.slice(1).entries()) {
      const x = (i - 1.5) * 0.24;
      a.box([0.13, 0.004, 0.06], [x, -RACK.depth / 2 + 0.018, z - 0.045], CREAM, 0.001, { turn: [0, 0.04 * (i - 1.5), 0] });
      for (const line of [0.012, -0.004]) a.box([0.09 - Math.abs(line) * 2, 0.001, 0.006], [x - 0.008, -RACK.depth / 2 + 0.0155, z - 0.045 + line], INK);
      for (const side of SIDES) a.cylinder(0.004, 0.003, [x + side * 0.055, -RACK.depth / 2 + 0.017, z - 0.045], BRASS, 0, 7, { turn: [UP, 0, 0] });
    }
  }),
  glaze_bench: carve(4204, 0.4, (a) => {
    const w = TUBS.across * GLAZES.length + 0.12;
    trestle(a, w, 0.62, 0.36, WALNUT);
    planks(a, w, 0.62, 0.36, 4, OAK);
    GLAZES.forEach(({ raw, fired }, i) => tub(a, (i - (GLAZES.length - 1) / 2) * TUBS.across, TUBS.ahead, 0.36, TUBS.inner + 0.012, 0.3, blend(raw, fired, 0.25)));
    GLAZES.forEach(({ fired, thin }, i) => {
      const [x, y] = [(i - (GLAZES.length - 1) / 2) * TUBS.across, TUBS.ahead - TUBS.inner - 0.035];
      a.tube([[x - 0.03, y + 0.012, 0.61], [x, y, 0.56], [x + 0.03, y + 0.012, 0.61]], 0.002, TWINE, 4);
      a.box([0.085, 0.01, 0.105], [x, y, 0.505], CLAY_TONES.fired, 0.004);
      a.box([0.079, 0.004, 0.072], [x, y - 0.006, 0.518], fired, 0.002, { code: 230 });
      a.box([0.079, 0.004, 0.014], [x, y - 0.0055, 0.476], thin, 0.001, { code: 230 });
    });
    for (const [i, side] of [[0, 1], [2, -1], [4, 1]] as const) {
      const x = (i - 2.5) * TUBS.across + side * 0.1;
      a.tube([[x, 0.02, 0.58], [x + side * 0.1, 0.12, 0.98]], 0.011, OAK, 6);
    }
    a.at([w / 2 - 0.02, 0.1, 0], [0, 0, 0], () => a.box([0.05, 0.3, 0.02], [0.03, 0, 0.5], KRAFT, 0.004));
  }),
  tiles: carve(4205, 0, (a) => {
    const [columns, rows, size] = [17, 6, 0.155];
    a.box([columns * (size + 0.022) + 0.12, 0.03, rows * (size + 0.022) + 0.12], [0, 0.025, 0], WALNUT, 0.008);
    for (const x of SIDES) for (const z of SIDES) a.cylinder(0.014, 0.006, [x * (columns * (size + 0.022) / 2 + 0.03), 0.01, z * (rows * (size + 0.022) / 2 + 0.03)], BRASS, 0.002, 12, { turn: [UP, 0, 0] });
    for (let row = 0; row < rows; row += 1) for (let column = 0; column < columns; column += 1) {
      const place = column / (columns - 1) * (GLAZES.length - 1);
      const [a0, b0] = [GLAZES[Math.floor(place)]!, GLAZES[Math.min(GLAZES.length - 1, Math.floor(place) + 1)]!];
      const body = blend(a0.fired, b0.fired, place % 1);
      const color = blend(blend(body, blend(a0.thin, b0.thin, place % 1), row / rows), a.random() < 0.12 ? CLAY_TONES.fired : body, 0.35 * a.random());
      a.box([size, 0.014, size], [(column - (columns - 1) / 2) * (size + 0.022), -0.004, (row - (rows - 1) / 2) * (size + 0.022)], color, 0, { code: 230, turn: [0, (a.random() - 0.5) * 0.05, 0] });
    }
  }),
  wedging_table: carve(4206, 0.35, (a) => {
    trestle(a, 1.9, 0.8, 0.8, WALNUT);
    a.box([1.9, 0.78, 0.09], [0, 0, 0.8], PLASTER, 0.012);
    for (const y of SIDES) a.box([1.98, 0.035, 0.1], [0, y * 0.41, 0.795], OAK, 0.006);
    for (const x of SIDES) a.box([0.035, 0.86, 0.1], [x * 0.97, 0, 0.795], WALNUT, 0.006);
    a.box([0.035, 0.035, 0.52], [-0.97, -0.36, 1.06], WALNUT, 0.005);
    a.cylinder(0.007, 0.05, [-0.97, -0.36, 1.27], STEEL, 0.001, 8, { turn: [0, UP, 0] });
    a.tube([[-0.93, -0.36, 1.27], [0.1, -0.41, 0.85]], 0.0016, STEEL, 4);
    a.cylinder(0.009, 0.02, [0.1, -0.41, 0.842], BRASS, 0.002, 10);
    for (const [x, y, z, s] of [[-0.6, 0.06, 0, 0.24], [-0.34, 0.14, 0, 0.22], [-0.47, 0.1, 0.165, 0.21]] as const) pillow(a, [s, s * 0.9, 0.175], [x, y, 0.93 + z], CLAY_TONES.wet, x);
    a.lathe([[0.03, -0.17], [0.075, -0.14], [0.07, -0.115], [0.1, -0.085], [0.096, -0.055], [0.122, -0.02], [0.115, 0.02], [0.125, 0.05], [0.09, 0.1], [0.03, 0.12]], [0.1, -0.1, 0.945], CLAY_TONES.wet, 18, { code: 230, smooth: 60, turn: [0, UP, 0.5] });
    a.box([0.5, 0.02, 0.02], [0.62, -0.05, 0.85], OAK);
    a.tube([[0.42, -0.28, 0.852], [0.55, -0.24, 0.85], [0.68, -0.3, 0.852], [0.8, -0.25, 0.85]], 0.002, BRASS, 4);
    for (const x of [0.41, 0.81]) a.cylinder(0.011, 0.08, [x, -0.3, 0.852], OAK, 0.002, 8, { turn: [UP, 0, 0] });
    tools(a, 0.82, 0.24, 0.845);
    a.box([0.3, 0.24, 0.018], [0.44, 0.22, 0.854], RED, 0.004, { turn: [0, 0, 0.2] });
    printLines(a, 0.28, 0.22, [0.44, 0.22, 0.865], [-UP, 0, 0.2], 6);
    a.tube([[0.52, 0.1, 0.852], [0.62, 0.19, 0.852]], 0.004, 0xe3b23c, 6);
  }),
  splashback: carve(4216, 0, (a) => {
    const [columns, rows, size] = [34, 6, 0.15];
    const tones = Array.from({ length: columns * rows }, (_, i) => {
      const [column, row] = [i % columns, Math.floor(i / columns)];
      const wave = Math.abs(row - 2.5 - 1.6 * Math.sin(column * 0.55)) < 0.9;
      return blend(wave ? GLAZES[1].fired : 0xe9e4d4, wave ? GLAZES[1].thin : GLAZES[0].thin, a.random() * 0.6);
    });
    const grid = Array.from({ length: rows + 1 }, (_, row) => Array.from({ length: columns + 1 }, (__, column): Vec => [(column - columns / 2) * size, 0, row * size]));
    a.sheet(grid, [0, 1, 0], (row, column) => ({ color: tones[row * columns + column]!, code: 230 }));
    a.box([columns * size + 0.06, 0.05, 0.045], [0, 0, rows * size + 0.02], OAK, 0.008);
  }),
  plate: carve(4217, 0, (a) => {
    a.at([0, 0, 0], [UP, 0, 0], () => {
      for (let i = 0; i < 9; i += 1) a.quad(0.011, 0.034, [Math.cos((i / 9) * TAU) * 0.024, Math.sin((i / 9) * TAU) * 0.024, 0.0058], 0xf3ead8, { code: 230, turn: [0, 0, (i / 9) * TAU + UP] });
      turned(a, [[0, 0.004], [0.075, 0.004], [0.09, 0.016]], [0, 0, 0], 0xffffff, 32, { paint: true });
      turned(a, [[0.09, 0.016], [0.15, 0.03], [0.156, 0.03], [0.156, 0.022], [0.08, 0]], [0, 0, 0], 0xffffff, 32, { paint: true });
      turned(a, [[0.044, 0.0062], [0.058, 0.0062]], [0, 0, 0], 0xf3ead8, 32, { code: 230 });
      turned(a, [[0.118, 0.0238], [0.13, 0.0265]], [0, 0, 0], 0xf3ead8, 32, { code: 230 });
    });
  }),
  aprons: carve(4212, 0.2, (a) => {
    a.box([1.1, 0.03, 0.09], [0, 0.0, 1.72], OAK, 0.008);
    for (const x of SIDES) a.cylinder(0.011, 0.005, [x * 0.5, -0.017, 1.72], BRASS, 0.001, 10, { turn: [UP, 0, 0] });
    for (const [i, x] of [-0.4, -0.1, 0.24].entries()) {
      a.cylinder(0.02, 0.006, [x, -0.018, 1.72], IRON, 0.002, 12, { turn: [UP, 0, 0] });
      a.tube([[x, -0.02, 1.72], [x, -0.06, 1.705], [x, -0.082, 1.715], [x, -0.085, 1.745]], 0.006, IRON, 6);
      a.ball(0.009, [x, -0.085, 1.748], IRON, 1);
      const color = [0x46607a, 0xb98a5a, 0x7a8f73][i]!;
      const drape = (down: number, across: number): Vec => [x + across * (0.13 + 0.19 * Math.min(1, down * 2.4)), -0.055 - Math.sin(across * 13 + i) * 0.014 * (0.4 + down), 1.63 - down * 0.8];
      const [folds, falls] = [14, 9];
      a.sheet(Array.from({ length: falls + 1 }, (_, row) => Array.from({ length: folds + 1 }, (__, column) => drape(row / falls, column / folds - 0.5))), [x, 0.4, 1.2], (row, column) => ({ color: row === falls - 1 || row === 0 || column === 0 || column === folds - 1 ? blend(color, INK, 0.22) : (row * 7 + column * 5 + i) % 23 < 2 && row > 2 ? blend(color, SLIP, 0.6) : color }), 60);
      a.tube([drape(0, -0.5), [x - 0.03, -0.075, 1.69], [x, -0.082, 1.722], [x + 0.03, -0.075, 1.69], drape(0, 0.5)], 0.005, blend(color, INK, 0.3), 5);
      for (const side of SIDES) a.tube([drape(0.4, side * 0.5), [x + side * 0.17, -0.07, 1.12], [x + side * 0.155, -0.06, 0.96]], 0.004, blend(color, INK, 0.3), 5);
      const pocket = Array.from({ length: 4 }, (_, row) => Array.from({ length: 9 }, (__, column): Vec => {
        const [px, py, pz] = drape(0.5 + row * 0.07, (column / 8 - 0.5) * 0.56);
        return [px, py - 0.007, pz];
      }));
      a.sheet(pocket, [x, 0.4, 1.2], (row) => ({ color: blend(color, INK, row === 0 ? 0.3 : 0.12) }), 60);
    }
    hungCloth(a, [0.46, -0.035, 1.71], 0.16, 0.52, 0xe9e0cc);
  }),
};

export const ANSWERS = {
  kiln: "use",
  kiln_floor: "use",
  kiln_shelf: "built in",
  kiln_door: "use",
  kiln_fire: "built in",
  platform: "built in",
  platform_step: "built in",
  wheel: "use",
  wheel_head: "use",
  rack: "built in",
  glaze_bench: "owes use",
  tiles: "built in",
  wedging_table: "owes use",
  pug_mill: "owes use",
  clay_store: "owes take",
  splashback: "built in",
  plate: "out of reach",
  sink: "owes use",
  counter: "owes use",
  lamp: "out of reach",
  aprons: "owes take",
  wood: "owes take",
  stool: "owes use",
  moulds: "owes use",
} satisfies Readonly<Record<keyof typeof MODELS, Answer>>;
