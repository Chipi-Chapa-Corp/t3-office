import { Carver } from "../../world/carver.ts";
import { blend, PAINT_CODE, type Vec } from "../../world/sculptor.ts";
import { along, CHROME, LIT, roundedSlab, SIDES, type Spot, UP, upholster, vault, WHITE } from "./forms.ts";
import { TIMBER, TONE } from "./palette.ts";

export const RETURN = { length: 1.9, width: 0.62, deck: 0.62, lane: 0.125 } as const;
const SOFA = { width: 2.4, depth: 0.78 } as const;
const HOOD = { half: 0.292, height: 0.29, reach: 0.27 } as const;
const PAPER = 0xfbf4e2;
const FLAT = { turn: [-UP, 0, 0] } as const;

function hood(a: Carver): void {
  const shape: readonly (readonly [number, number, number])[] = [[-0.25, 0.97, 0.94], [-0.21, 1, 1], [-0.02, 1, 1.04], [0.12, 0.97, 0.96], [0.2, 0.86, 0.76], [0.245, 0.66, 0.5], [HOOD.reach, 0.3, 0.2]];
  const steps = 14;
  const arch = ([y, wide, tall]: readonly [number, number, number]): Vec[] => vault(HOOD.half * wide, HOOD.height * tall, steps).map(([x, z]) => [x, y, z]);
  a.sheet(shape.map(arch), [0, 0, 0], (_, column) => ({ color: Math.abs(column - (steps - 1) / 2) < 2 ? TONE.cream : TONE.coral }), 60);
  a.tube(arch(shape[0]!), 0.014, TONE.steel, 7, CHROME);
  for (const side of SIDES) a.tube(shape.slice(1, -1).map(([y, wide, tall]): Vec => [side * HOOD.half * wide * 1.002, y, HOOD.height * tall * 0.36]), 0.007, TONE.steel, 6, CHROME);
  a.box([0.46, 0.3, 0.215], [0, -0.04, 0.108], TONE.ink, 0.02);
  for (const side of SIDES) {
    a.box([0.018, 0.05, 0.2], [side * 0.014, -0.205, 0.1], TONE.coral, 0.006);
    for (let i = 0; i < 5; i += 1) a.box([0.036, 0.004, 0.15], [side * 0.12 + (i - 2) * 0.039, -0.196, 0.125], 0x33363f, 0.0015, { turn: [0.08 + (i % 2) * 0.05, 0, 0] });
    a.box([0.13, 0.05, 0.006], [side * 0.14, -0.05, HOOD.height + 0.002], TONE.steel, 0.002, { ...CHROME, turn: [0, side * 0.09, 0] });
    for (let i = 0; i < 6; i += 1) a.trim.box([0.007, 0.036, 0.003], [side * 0.14 + (i - 2.5) * 0.018, -0.05, HOOD.height + 0.005], TONE.ink, 0, { turn: [0, side * 0.09, 0] });
  }
  a.cylinder(0.026, 0.012, [0, 0.03, HOOD.height + 0.006], TONE.steel, 0.004, 18, CHROME);
  a.cylinder(0.018, 0.012, [0, 0.03, HOOD.height + 0.013], 0xffd98a, 0.005, 16, LIT);
  a.write("RESET", 0.016, [0, -0.02, HOOD.height + 0.0125], TONE.navy, [-UP, 0, 0], 0.0016);
}

function towel(a: Carver, at: Vec, wide: number): void {
  const drape = [[-0.045, -0.24], [-0.042, -0.1], [-0.034, -0.01], [-0.012, 0.012], [0.014, 0.012], [0.034, -0.012], [0.042, -0.12], [0.046, -0.31]] as const;
  a.at(at, [0, 0, 0.05], () => {
    const rows = drape.map(([x, z], row): Vec[] => Array.from({ length: 9 }, (_, i): Vec => [x + Math.sin(i * 1.9 + row * 0.4) * 0.0045 * Math.abs(row - 3.5), (i / 8 - 0.5) * wide, z + Math.sin(i * 1.1) * 0.004]));
    a.sheet(rows, [0, 0, -0.4], (row) => ({ color: row === 1 || row === 5 ? TONE.teal : PAPER }), 70);
  });
}

function ballReturn(): Carver {
  const a = new Carver(1322, 0.35);
  const { length, width, deck, lane } = RETURN;
  const waist = (inset: number, radius: number) => roundedSlab(width - inset, length - inset, radius);
  a.plate(waist(0.2, 0.17), 0.09, [0, 0, 0], TONE.ink);
  a.plate(waist(0.11, 0.2), deck - 0.17, [0, 0, 0.075], TONE.navy, 0.014, { smooth: 45 });
  for (const up of [0.13, 0.4, 0.44, 0.48]) a.tube(waist(0.108, 0.2).map(([x, y]): Vec => [x, y, up]), up < 0.2 ? 0.012 : 0.0065, TONE.steel, 6, { ...CHROME, isClosed: true });
  a.plate(waist(0, 0.22), 0.05, [0, 0, deck - 0.085], TIMBER.honey, 0.014, { smooth: 45 });
  a.plate(waist(0.035, 0.205), 0.016, [0, 0, deck - 0.037], TIMBER.walnut, 0.006, { smooth: 45 });
  a.plate(waist(0.09, 0.18), 0.006, [0, 0, deck - 0.024], 0x343945);
  const [near, far] = [-length / 2 + 0.1, length / 2 - 0.5];
  for (const side of SIDES) {
    const rail = (x: number, up: number, radius: number) => a.tube([[x, near - 0.03, deck + 0.075], [x, near - 0.02, deck + 0.035], [x, near + 0.03, up], [x, far, up]], radius, TONE.steel, 8, CHROME);
    rail(side * 0.022, deck + 0.01, 0.011);
    rail(side * (lane + 0.09), deck + 0.01, 0.011);
    a.tube([[side * width * 0.455, near + 0.06, deck - 0.02], [side * width * 0.455, near + 0.08, deck + 0.05], [side * width * 0.455, far - 0.02, deck + 0.05], [side * width * 0.455, far, deck - 0.02]], 0.013, TONE.steel, 8, CHROME);
    for (const y of [-0.35, 0.05]) a.cylinder(0.008, 0.07, [side * width * 0.455, y, deck - 0.025], TONE.steel, 0, 7, CHROME);
    a.box([0.19, 0.045, 0.085], [side * lane * 0.94, near - 0.012, deck + 0.025], 0x3b2b2a, 0.018);
  }
  for (const y of [-0.62, -0.3, 0.02, 0.3]) a.box([width - 0.13, 0.03, 0.02], [0, y, deck - 0.012], TONE.ink, 0.004);
  a.at([0, length / 2 - 0.27, deck - 0.03], [0, 0, 0], () => hood(a));
  a.at([0, -length / 2 + 0.052, 0.3], [UP, 0, 0], () => {
    a.cylinder(0.125, 0.012, [0, 0, 0], TONE.steel, 0.004, 40, CHROME);
    a.cylinder(0.113, 0.006, [0, 0, 0.01], TONE.cream, 0, 40);
    a.cylinder(0.084, 0.005, [0, 0, 0.013], TONE.coral, 0, 36);
    a.lathe([[0.012, 0], [0.017, 0.022], [0.0085, 0.062], [0.0105, 0.082], [0.001, 0.094]], [0, -0.046, 0.018], TONE.pin, 14, { turn: [-UP, 0, 0], smooth: 60, stretch: [1, 1, 1] });
  });
  towel(a, [width * 0.455, -0.14, deck + 0.055], 0.17);
  return a;
}

function sofa(): Carver {
  const a = new Carver(1323, 0.5);
  const { width, depth } = SOFA;
  const [front, back] = [-depth / 2, depth / 2];
  const seat: readonly Spot[] = [[front + 0.05, 0.155], [front + 0.012, 0.19], [front, 0.25], [front + 0.002, 0.33], [front + 0.022, 0.382], [front + 0.07, 0.41], [front + 0.2, 0.418], [back - 0.36, 0.404], [back - 0.24, 0.392], [back - 0.2, 0.36]];
  const rest: readonly Spot[] = [[back - 0.21, 0.36], [back - 0.23, 0.43], [back - 0.215, 0.56], [back - 0.17, 0.72], [back - 0.145, 0.82], [back - 0.115, 0.872], [back - 0.065, 0.89], [back - 0.025, 0.868], [back - 0.008, 0.82], [back, 0.5], [back, 0.15]];
  upholster(a, width - 0.09, seat, 15, 0.013, [0, 0, 0.2]);
  upholster(a, width - 0.09, rest, 15, 0.015, [0, back - 0.09, 0.4]);
  a.box([width - 0.1, depth - 0.12, 0.2], [0, 0.01, 0.23], TONE.ink);
  a.box([width - 0.16, depth - 0.16, 0.1], [0, 0.03, 0.05], TONE.ink);
  a.box([width - 0.09, 0.018, 0.034], [0, front + 0.058, 0.136], TONE.steel, 0.007, CHROME);
  const cheek = [...seat.slice(0, 6), [back - 0.27, 0.43], ...rest.slice(2)].map(([y, z]): Spot => [y, z]);
  const around = cheek.map(([y, z]): Spot => [y + (y < 0 ? -0.012 : 0.004), z + 0.012]);
  for (const side of SIDES) {
    a.at([side * (width / 2 - 0.045), 0, 0], [UP, 0, UP], () => a.plate([...around, [back, 0.02], [front + 0.06, 0.02]].map(([y, z]): Spot => [y, z]), 0.04, [0, 0, side > 0 ? 0 : -0.04], TIMBER.walnut, 0.007));
    a.tube(around.map(([y, z]): Vec => [side * (width / 2 - 0.025), y, z + 0.002]), 0.009, TONE.brass, 6, CHROME);
  }
  for (const [profile, spot] of [[seat, 3], [rest, 6]] as const) {
    const [y, z] = profile[spot]!;
    a.tube(Array.from({ length: 2 }, (_, i): Vec => [(i - 0.5) * (width - 0.1), y, z + 0.006]), 0.0075, TONE.cream, 6);
  }
  return a;
}

function scoreTable(): Carver {
  const a = new Carver(1324, 0.35);
  a.lathe([[0.215, 0], [0.222, 0.01], [0.212, 0.022], [0.13, 0.036], [0.06, 0.062], [0.036, 0.11], [0.033, 0.3], [0.046, 0.312], [0.046, 0.33], [0.033, 0.342], [0.033, 0.6], [0.05, 0.65], [0.13, 0.692], [0.14, 0.702]], [0, 0, 0], TONE.steel, 28, { smooth: 40, ...CHROME });
  a.cylinder(0.414, 0.014, [0, 0, 0.698], TIMBER.walnut, 0, 48);
  a.lathe([[0.408, 0.7], [0.42, 0.703], [0.424, 0.708], [0.419, 0.713], [0.424, 0.718], [0.419, 0.723], [0.424, 0.728], [0.42, 0.735], [0.41, 0.739]], [0, 0, 0], TONE.steel, 48, { isOpen: true, smooth: 60, ...CHROME });
  a.cylinder(0.411, 0.03, [0, 0, 0.71], TONE.cream, 0, 48);
  a.cylinder(0.372, 0.0008, [0, 0, 0.74], TONE.teal, 0, 48);
  a.cylinder(0.362, 0.0012, [0, 0, 0.74], TONE.cream, 0, 48);
  a.at([0.02, -0.2, 0.7414], [0, 0, 0.32], () => {
    a.box([0.23, 0.15, 0.006], [0, 0, 0.003], 0x7c5a3c, 0.002);
    a.box([0.21, 0.13, 0.002], [0.002, -0.002, 0.007], PAPER);
    a.box([0.21, 0.018, 0.0008], [0.002, 0.05, 0.0083], TONE.coral);
    for (let i = 0; i < 5; i += 1) a.trim.quad(0.2, 0.0012, [0.002, 0.034 - i * 0.022, 0.0084], 0x6d86a5, FLAT);
    for (let i = 0; i < 11; i += 1) a.trim.quad(0.0012, 0.09, [-0.098 + i * 0.02, -0.01, 0.0084], 0x6d86a5, FLAT);
    for (const [i, score] of ["9", "17", "36", "X"].entries()) a.trim.write(score, 0.011, [-0.088 + i * 0.02, 0.022 - (i % 2) * 0.022, 0.0086], TONE.navy, [-UP, 0, 0], 0.0007);
    a.box([0.05, 0.012, 0.007], [0.002, 0.07, 0.008], TONE.steel, 0.003, CHROME);
    a.at([0.05, -0.045, 0.0125], [0, 0, 0.7], () => {
      a.cylinder(0.0042, 0.1, [-0.05, 0, 0], TONE.mustard, 0, 6, { turn: [0, UP, 0] });
      a.lathe([[0.0042, 0], [0.001, 0.014], [0.0001, 0.017]], [0.05, 0, 0], TIMBER.pine, 6, { turn: [0, UP, 0] });
      a.cylinder(0.0046, 0.012, [-0.062, 0, 0], TONE.coral, 0.001, 7, { turn: [0, UP, 0] });
    });
  });
  for (const [x, y] of [[0.05, 0.13], [-0.24, 0.02]] as const) a.ring(0.034, 0.0011, [x, y, 0.7412], blend(TONE.cream, TIMBER.walnut, 0.22), 24, 3);
  return a;
}

function soda(): Carver {
  const a = new Carver(1325, 0.05);
  const wallAt = (z: number) => 0.0265 + (z / 0.13) * 0.0125;
  const straw: readonly Vec[] = [[0.008, 0.004, 0.03], [0.019, 0.006, 0.15], [0.0205, 0.006, 0.156], [0.024, 0.0065, 0.161], [0.029, 0.007, 0.164], [0.057, 0.009, 0.176]];
  a.good("paper_cup", () => {
    a.lathe([[0.025, 0.003], [0.0262, 0], [wallAt(0.13), 0.13], [wallAt(0.13) + 0.0022, 0.1315], [wallAt(0.13) + 0.0018, 0.1345], [wallAt(0.13) - 0.0012, 0.1335], [wallAt(0.112), 0.112]], [0, 0, 0], WHITE, 24, { paint: true, isOpen: true, smooth: 40 });
    for (const [from, to] of [[0.03, 0.036], [0.042, 0.066], [0.072, 0.078]] as const) a.lathe([[wallAt(from) + 0.0005, from], [wallAt(to) + 0.0005, to]], [0, 0, 0], PAPER, 24, { isOpen: true });
    a.cylinder(wallAt(0.112) - 0.0006, 0.003, [0, 0, 0.112], 0x4a231c, 0, 24);
    for (const [x, y, turn] of [[-0.013, 0.009, 0.3], [0.004, -0.017, 0.9], [-0.016, -0.011, 1.4]] as const) a.box([0.015, 0.015, 0.012], [x, y, 0.116], 0xcfe3e6, 0.003, { turn: [0.25, 0.1, turn] });
    a.tube(straw, 0.0038, PAPER, 8);
    for (const share of [0.2, 0.45, 0.7]) a.ring(0.0039, 0.0006, [0.019 + share * 0.0015 - (1 - share) * 0.0035, 0.006, 0.112 + share * 0.04], TONE.coral, 8, 3);
  });
  return a;
}

function till(a: Carver): void {
  a.box([0.36, 0.34, 0.09], [0, 0, 0.055], 0x3a4350, 0.012);
  a.box([0.33, 0.012, 0.068], [0, -0.17, 0.052], 0x48525f, 0.006);
  a.cylinder(0.009, 0.008, [0.12, -0.174, 0.055], TONE.brass, 0.002, 10, { turn: [UP, 0, 0] });
  for (const x of SIDES) for (const y of SIDES) a.cylinder(0.014, 0.012, [x * 0.15, y * 0.14, 0], TONE.ink, 0, 8);
  a.at([0, -0.03, 0.1], [0.3, 0, 0], () => {
    a.box([0.33, 0.24, 0.07], [0, 0, 0.03], TONE.cream, 0.018);
    for (let row = 0; row < 4; row += 1) {
      for (let column = 0; column < 6; column += 1) {
        const color = column === 5 ? [TONE.coral, TONE.mustard, TONE.teal, TONE.teal][row]! : column === 4 ? TONE.steel : PAPER;
        a.box([0.034, 0.03, 0.016], [-0.115 + column * 0.044, -0.075 + row * 0.04, 0.07], color, 0.005);
      }
    }
  });
  a.box([0.2, 0.05, 0.14], [0.04, 0.12, 0.2], 0x3a4350, 0.014, { turn: [-0.2, 0, 0] });
  a.box([0.17, 0.006, 0.07], [0.04, 0.09, 0.22], 0x173a34, 0.002, { turn: [-0.2, 0, 0] });
  a.write("3.50", 0.04, [0.045, 0.086, 0.222], 0x8ff0c8, [-0.2, 0, 0], 0.0026, LIT);
  a.box([0.075, 0.08, 0.05], [-0.12, 0.1, 0.175], TONE.cream, 0.012);
  const curl = Array.from({ length: 9 }, (_, i): Vec => [0, 0.1 - 0.012 * i - 0.0009 * i * i, 0.202 + 0.05 * Math.sin(i * 0.33)]);
  a.sheet(SIDES.map((side) => curl.map(([, y, z]): Vec => [-0.12 + side * 0.026, y, z])), [-0.12, 0.05, 0], () => ({ color: PAPER }), 70);
  a.tube([[0.14, 0.17, 0.05], [0.2, 0.2, 0.02], [0.3, 0.19, 0.012], [0.42, 0.24, 0.012]], 0.005, TONE.ink, 5);
}

function shoeCounter(): Carver {
  const a = new Carver(1327, 0.5);
  const w = 2.3;
  a.box([w - 0.06, 0.44, 0.1], [0, 0.02, 0.05], TONE.ink);
  a.box([w, 0.48, 0.8], [0, 0, 0.49], TONE.navy, 0.015);
  const slats = 23;
  along(slats, w - 0.05, (x, i) => a.cylinder((w - 0.05) / slats / 2 - 0.0015, 0.62, [x, -0.236, 0.14], i % 4 < 2 ? TONE.coral : TONE.cream, 0, 14));
  a.box([w + 0.01, 0.035, 0.022], [0, -0.262, 0.126], TONE.steel, 0.008, CHROME);
  a.box([w + 0.01, 0.04, 0.11], [0, -0.262, 0.825], TONE.night, 0.012);
  a.write("SHOES", 0.07, [-0.72, -0.285, 0.825], 0xffe2ad, [0, 0, 0], 0.0055, LIT);
  a.write("5 / 12", 0.05, [0.86, -0.285, 0.825], TONE.cream, [0, 0, 0], 0.004);
  a.plate(roundedSlab(w + 0.12, 0.64, 0.09), 0.018, [0, -0.02, 0.885], TIMBER.walnut, 0.004, { smooth: 45 });
  a.plate(roundedSlab(w + 0.14, 0.66, 0.1), 0.036, [0, -0.02, 0.903], TIMBER.honey, 0.012, { smooth: 45 });
  a.plate(roundedSlab(0.62, 0.36, 0.05), 0.004, [-0.1, -0.08, 0.938], 0x2f6f66, 0.0015);
  a.tube([[-w / 2 + 0.06, -0.3, 0.17], [-w / 2 + 0.06, -0.36, 0.19], [w / 2 - 0.06, -0.36, 0.19], [w / 2 - 0.06, -0.3, 0.17]], 0.017, TONE.brass, 9, CHROME);
  for (const x of [-0.4, 0.4]) a.tube([[x, -0.25, 0.17], [x, -0.36, 0.19]], 0.011, TONE.brass, 7, CHROME);
  a.at([0.76, 0.02, 0.939], [0, 0, -0.08], () => till(a));
  a.at([0.34, -0.2, 0.939], [0, 0, 0], () => {
    a.lathe([[0.042, 0], [0.043, 0.006], [0.036, 0.011]], [0, 0, 0], TONE.ink, 22);
    a.lathe([[0.037, 0.012], [0.035, 0.024], [0.024, 0.036], [0.008, 0.042], [0.0001, 0.0425]], [0, 0, 0], TONE.brass, 22, { smooth: 60, ...CHROME });
    a.cylinder(0.005, 0.012, [0, 0, 0.041], TONE.brass, 0.002, 9, CHROME);
  });
  a.at([-0.62, 0.08, 0.939], [0, 0, 0.3], () => {
    a.cylinder(0.031, 0.15, [0, 0, 0], TONE.teal, 0.005, 20);
    a.lathe([[0.0315, 0.04], [0.0315, 0.11]], [0, 0, 0], PAPER, 20, { isOpen: true });
    a.lathe([[0.031, 0.148], [0.024, 0.16], [0.013, 0.166], [0.013, 0.186], [0.001, 0.19]], [0, 0, 0], TONE.steel, 18, { smooth: 40 });
    a.write("FRESH", 0.014, [0, -0.0318, 0.075], TONE.coral, [0, 0, 0], 0.0012);
  });
  return a;
}

function shoeWall(): Carver {
  const a = new Carver(1328, 0.4);
  const [columns, rows, cell, rise] = [8, 6, 0.3, 0.235] as const;
  const [w, h] = [columns * cell, rows * rise];
  along(16, w + 0.06, (x, i) => a.box([(w + 0.06) / 16 - 0.004, 0.018, h + 0.06], [x, 0.16, 0.7 + h / 2], blend(TIMBER.walnut, TIMBER.dark, (i % 3) * 0.2), 0.004));
  for (let i = 0; i <= columns; i += 1) a.box([0.02, 0.32, h], [(i - columns / 2) * cell, 0, 0.7 + h / 2], TIMBER.honey, 0.003);
  for (let i = 0; i <= rows; i += 1) a.box([w + 0.05, 0.34, 0.022], [0, 0, 0.7 + i * rise], blend(TIMBER.honey, TIMBER.pine, (i % 2) * 0.4), 0.005);
  along(columns, w, (x, column) => {
    for (let row = 0; row < rows; row += 1) a.quad(0.05, 0.016, [x, -0.1712, 0.7 + row * rise], TONE.brass);
    a.box([0.11, 0.012, 0.075], [x, -0.178, 0.7 + h + 0.052], TONE.cream, 0.004);
    a.write(String(column + 5), 0.052, [x + 0.004, -0.186, 0.7 + h + 0.052], TONE.navy, [0, 0, 0], 0.0045);
  });
  a.box([w + 0.12, 0.37, 0.13], [0, 0.005, 0.7 + h + 0.05], TIMBER.walnut, 0.012);
  a.box([w + 0.17, 0.41, 0.035], [0, 0.005, 0.7 + h + 0.13], TIMBER.honey, 0.014);
  a.box([w + 0.05, 0.3, 0.09], [0, 0.02, 0.045], TONE.ink);
  a.box([w + 0.06, 0.32, 0.6], [0, 0.01, 0.39], TIMBER.walnut, 0.006);
  along(4, w, (x, i) => {
    a.box([w / 4 - 0.018, 0.02, 0.54], [x, -0.157, 0.39], TIMBER.honey, 0.006);
    a.box([w / 4 - 0.13, 0.012, 0.43], [x, -0.164, 0.39], TIMBER.pine, 0.005);
    a.lathe([[0.008, 0], [0.007, 0.012], [0.015, 0.02], [0.013, 0.028], [0.001, 0.031]], [x + (i % 2 ? -0.24 : 0.24), -0.168, 0.56], TONE.brass, 14, { turn: [UP, 0, 0], smooth: 50, ...CHROME });
  });
  return a;
}

const SHOE = [
  [0.133, 0.012, 0.03, 0.02], [0.126, 0.026, 0.06, 0.062], [0.1, 0.031, 0.076, 0.082], [0.06, 0.031, 0.078, 0.082], [0.03, 0.03, 0.079, 0.08],
  [0.005, 0.032, 0.073, 0.073], [-0.03, 0.037, 0.058, 0.058], [-0.065, 0.041, 0.046, 0.046], [-0.095, 0.039, 0.038, 0.038], [-0.12, 0.028, 0.027, 0.027], [-0.133, 0.01, 0.016, 0.014],
] as const;

const LINING = { color: TONE.ink } as const;
const PALE = { color: TONE.cream } as const;
const DYED = { color: WHITE, code: PAINT_CODE } as const;

function shoe(a: Carver): void {
  const steps = 8;
  const rows = SHOE.map(([y, half, height]): Vec[] => vault(half, height, steps).map(([x, z]) => [x, y, z + 0.018]));
  a.sheet(rows, [0, 0, 0], (row, column) => {
    const isInside = row > 0 && row < 4 && (column === 3 || column === 4);
    const isTop = column > 1 && column < 6;
    if (isInside) return LINING;
    return row > 7 || row < 2 || (row > 4 && !isTop) ? DYED : PALE;
  }, 55);
  const sole = (grow: number) => [...SHOE.map(([y, half]): Spot => [half + grow, y * (1 + grow * 4)]), ...SHOE.toReversed().map(([y, half]): Spot => [-half - grow, y * (1 + grow * 4)])];
  a.plate(sole(0.0045), 0.011, [0, 0, 0.0085], TIMBER.pine, 0.002, { smooth: 60 });
  a.plate(sole(0.002), 0.009, [0, 0, 0], TIMBER.dark);
  a.tube([[-0.024, 0.062, 0.098], [-0.024, 0.115, 0.093], [0, 0.128, 0.09], [0.024, 0.115, 0.093], [0.024, 0.062, 0.098]], 0.0045, TONE.cream, 5);
  a.box([0.03, 0.05, 0.006], [0, 0.034, 0.108], TONE.coral, 0.0025, { turn: [0.75, 0, 0] });
  for (const [y, z] of [[0.018, 0.0935], [0.002, 0.0905], [-0.014, 0.085], [-0.03, 0.078]] as const) a.tube([[-0.02, y + 0.004, z - 0.005], [0, y, z + 0.0015], [0.02, y - 0.004, z - 0.005]], 0.0024, PAPER, 4);
  a.cylinder(0.014, 0.003, [0, 0.1335, 0.052], PAPER, 0, 12, { turn: [-UP, 0, 0] });
}

function shoes(): Carver {
  const a = new Carver(1329, 0.15);
  a.good("bowling_shoes", () => SIDES.forEach((side) => a.at([side * 0.052, 0, 0], [0, 0, side * -0.05], () => shoe(a))));
  return a;
}

export const LOUNGE_MODELS = { ball_return: ballReturn, sofa, score_table: scoreTable, soda, shoe_counter: shoeCounter, shoe_wall: shoeWall, shoes } as const;
