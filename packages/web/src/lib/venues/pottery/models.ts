import { Carver } from "../../world/carver.ts";
import type { Answer } from "../../world/register.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { BRASS, CREAM, IRON, OAK, SIDES, STEEL, TAU, turned, UP, WALNUT } from "../../world/shopJoinery.ts";
import { CLAY_TONES, GLAZES } from "./glazes.ts";
import { carve, FURNITURE } from "./furniture.ts";
import { KILN_MODELS } from "./kiln.ts";
import { INK, KRAFT, PLASTER, SAGE, SLIP, TWINE } from "./palette.ts";
import { RACK, TUBS, WHEEL } from "./sizes.ts";


function trestle(a: Carver, w: number, d: number, h: number, color: number): void {
  for (const x of SIDES) for (const y of SIDES) a.box([0.075, 0.075, h - 0.05], [x * (w / 2 - 0.09), y * (d / 2 - 0.08), (h - 0.05) / 2], color, 0.008);
  for (const x of SIDES) a.box([0.05, d - 0.2, 0.06], [x * (w / 2 - 0.09), 0, 0.2], color, 0.006);
  a.box([w - 0.2, 0.05, 0.06], [0, 0.06, 0.2], color, 0.006);
}

function planks(a: Carver, w: number, d: number, z: number, count: number, color: number): void {
  for (let i = 0; i < count; i += 1) a.box([w, d / count - 0.006, 0.05], [0, ((i + 0.5) / count - 0.5) * d, z - 0.025], blend(color, WALNUT, a.random() * 0.24), 0.007);
}

function tub(a: Carver, x: number, y: number, z: number, radius: number, h: number, fill: number, isShiny: boolean): void {
  const staves = 14;
  for (let i = 0; i < staves; i += 1) {
    const turn = (i / staves) * TAU;
    a.box([(TAU * radius) / staves + 0.004, 0.024, h], [x + Math.cos(turn) * radius, y + Math.sin(turn) * radius, z + h / 2], blend(OAK, WALNUT, a.random() * 0.5), 0, { turn: [0, 0, turn + UP] });
  }
  for (const up of [0.18, 0.78]) a.ring(radius + 0.015, 0.009, [x, y, z + h * up], IRON, 20, 4);
  a.cylinder(radius - 0.008, 0.02, [x, y, z + h * 0.86], fill, 0, 20, isShiny ? { code: 230 } : {});
  a.ring(radius * 0.55, 0.004, [x, y, z + h * 0.86 + 0.02], blend(fill, PLASTER, 0.4), 18, 4);
}

function wheelFrame(a: Carver): void {
  for (const x of SIDES) {
    a.box([0.07, 0.07, 0.56], [x * 0.4, -0.36, 0.28], WALNUT, 0.008);
    a.box([0.07, 0.07, 0.66], [x * 0.36, 0.72, 0.33], WALNUT, 0.008);
    a.box([0.06, 1.05, 0.08], [x * 0.4, 0.13, 0.1], WALNUT, 0.008);
    a.box([0.07, 1.05, 0.07], [x * 0.4, 0.13, 0.52], OAK, 0.008);
  }
  a.box([0.86, 0.07, 0.09], [0, -0.38, 0.12], WALNUT, 0.008);
  a.box([0.86, 0.09, 0.07], [0, -0.38, 0.52], OAK, 0.008);
  a.box([0.8, 0.1, 0.07], [0, 0.24, 0.52], OAK, 0.008);
  a.box([0.8, 0.42, 0.045], [0, 0.68, 0.655], OAK, 0.02);
  a.box([0.62, 0.36, 0.04], [0, 0.68, 0.69], 0x7d4a38, 0.018);
  a.lathe([[0.33, 0], [0.35, 0.03], [0.35, 0.12], [0.335, 0.13], [0.325, 0.12], [0.325, 0.035], [0.06, 0.03]], [0, -0.06, 0.4], SAGE, 26, { smooth: 50, isOpen: true });
  a.cylinder(0.32, 0.012, [0, -0.06, 0.43], SLIP, 0, 22, { code: 230 });
  a.box([0.24, 0.2, 0.03], [0.53, -0.06, 0.56], OAK, 0.008);
  turned(a, [[0.062, 0], [0.075, 0.105], [0.08, 0.112], [0.07, 0.112], [0.058, 0.01]], [0.53, -0.08, 0.575], 0x5f7f8c, 18, { code: 230 });
  a.cylinder(0.066, 0.006, [0.53, -0.08, 0.656], 0xb79a88, 0, 18, { code: 230 });
  a.ball(0.034, [0.58, 0.02, 0.6], 0xe3c26b, 2, { stretch: [1.2, 1, 0.75], rough: 0.12 });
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
    a.cylinder(WHEEL.radius, 0.022, [0, 0, WHEEL.head - 0.022], 0xaab0b2, 0.004, 28);
    for (const r of [0.06, 0.11, 0.15]) a.ring(r, 0.0016, [0, 0, WHEEL.head], 0x7f8688, 24, 4);
    a.cylinder(0.02, 0.4, [0, 0, 0.1], IRON, 0, 10);
    a.cylinder(WHEEL.flywheel, 0.08, [0, 0, 0.13], 0x9d9385, 0.012, 28);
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
    GLAZES.forEach(({ raw, fired }, i) => tub(a, (i - (GLAZES.length - 1) / 2) * TUBS.across, TUBS.ahead, 0.36, TUBS.inner + 0.012, 0.3, blend(raw, fired, 0.25), true));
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
    a.box([1.98, 0.86, 0.09], [0, 0, 0.8], PLASTER, 0.012);
    for (const [x, y, z, s] of [[-0.6, 0.06, 0, 0.22], [-0.34, 0.14, 0, 0.2], [-0.47, 0.1, 0.17, 0.19]] as const) a.box([s, s * 0.9, 0.17], [x, y, 0.93 + z], CLAY_TONES.wet, 0.02, { turn: [0, 0, x], code: 230 });
    a.ball(0.1, [0.08, -0.12, 0.92], CLAY_TONES.wet, 3, { stretch: [1.35, 1, 0.85], rough: 0.14, code: 230 });
    a.box([0.5, 0.02, 0.02], [0.62, -0.05, 0.85], OAK);
    a.tube([[0.42, -0.28, 0.852], [0.55, -0.24, 0.85], [0.68, -0.3, 0.852], [0.8, -0.25, 0.85]], 0.002, BRASS, 4);
    for (const x of [0.41, 0.81]) a.cylinder(0.011, 0.08, [x, -0.3, 0.852], OAK, 0.002, 8, { turn: [UP, 0, 0] });
    tools(a, 0.82, 0.24, 0.845);
    a.box([0.3, 0.28, 0.02], [0.44, 0.22, 0.855], CREAM, 0.003, { turn: [0, 0, 0.2] });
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
      turned(a, [[0, 0.004], [0.075, 0.004], [0.09, 0.016]], [0, 0, 0], 0xffffff, 24, { paint: true });
      turned(a, [[0.09, 0.016], [0.15, 0.03], [0.156, 0.03], [0.156, 0.022], [0.08, 0]], [0, 0, 0], 0xffffff, 24, { paint: true });
      turned(a, [[0.044, 0.0062], [0.058, 0.0062]], [0, 0, 0], 0xf3ead8, 24, { code: 230 });
      turned(a, [[0.118, 0.0238], [0.13, 0.0265]], [0, 0, 0], 0xf3ead8, 24, { code: 230 });
    });
  }),
  aprons: carve(4212, 0.2, (a) => {
    a.box([1.1, 0.03, 0.09], [0, 0.0, 1.72], OAK, 0.008);
    for (const [i, x] of [-0.4, -0.1, 0.24].entries()) {
      a.tube([[x, -0.02, 1.72], [x, -0.07, 1.7], [x, -0.075, 1.74]], 0.008, IRON, 5);
      const color = [0x46607a, 0xb98a5a, 0x7a8f73][i]!;
      const rows = Array.from({ length: 7 }, (_, row) => Array.from({ length: 8 }, (__, column): Vec => {
        const [down, across] = [row / 6, column / 7 - 0.5];
        return [x + across * (0.09 + 0.2 * Math.min(1, down * 1.8)), -0.05 - Math.sin(column * 1.9 + i) * 0.014 * (0.4 + down), 1.69 - down * 0.86];
      }));
      a.sheet(rows, [x, 0.4, 1.2], () => ({ color }), 60);
      a.box([0.13, 0.008, 0.1], [x + 0.01, -0.07, 1.2], blend(color, 0, 0.15), 0.003);
    }
    a.box([0.1, 0.05, 0.5], [0.46, -0.03, 1.46], 0xe9e0cc, 0.012);
  }),
};

export const ANSWERS = {
  kiln: "use",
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
