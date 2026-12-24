import { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { stool } from "../pieces/seats.ts";
import { bottle, jar } from "../pieces/vessels.ts";
import { along, BRASS, CREAM, IRON, OAK, REDS, SIDES, SPINES, STEEL, turned, UP, WALNUT } from "../shopJoinery.ts";
import { binder, bucket, carton, chair, coil, crate, eachCell, keyboard, monitor, paintTin, pottedPlant, roll, sewingTin, toolbox } from "./cellarGoods.ts";
import { hangTools } from "./cellarTools.ts";
import { screw, wire } from "./knifeSwitch.ts";

const NAVY = 0x33476b;
const KRAFT = 0xb78a5a;
const TEAL = 0x3f7f8c;
const MUSTARD = 0xe0b04c;
const PEGBOARD = 0xd9c39c;
const DECKS = [0.14, 0.74, 1.32, 1.88] as const;
const ON = DECKS.map((deck) => deck + 0.0155) as [number, number, number, number];

const turnedBy = (turn: number): Vec => [0, 0, turn];

function rack(a: Carver, w: number, print: string): void {
  const height = DECKS[3] + 0.08;
  for (const x of SIDES) for (const y of SIDES) {
    const [px, py] = [(x * (w - 0.05)) / 2, y * 0.2];
    a.box([0.045, 0.006, height], [px, py + y * 0.0195, height / 2], NAVY, 0.002);
    a.box([0.006, 0.045, height], [px + x * 0.0195, py, height / 2], NAVY, 0.002);
    a.box([0.06, 0.06, 0.012], [px, py, 0.006], IRON, 0.003);
    if (y < 0) a.closeUp(() => {
      for (let z = 0.28; z < height; z += 0.1) a.box([0.008, 0.001, 0.022], [px, py - 0.0231, z], blend(NAVY, 0x000000, 0.55));
    });
  }
  for (const z of DECKS) {
    a.box([w - 0.012, 0.44, 0.026], [0, 0, z], OAK, 0.004);
    for (const y of [-0.12, 0.02, 0.15]) a.box([w - 0.014, 0.0015, 0.001], [0, y, z + 0.0131], blend(OAK, 0x000000, 0.22));
    for (const y of SIDES) {
      a.box([w - 0.05, 0.02, 0.06], [0, y * 0.212, z - 0.022], NAVY, 0.004);
      if (y < 0) for (const x of SIDES) screw(a, [(x * (w - 0.05)) / 2, -0.223, z - 0.022], STEEL, 0.008);
    }
  }
  a.box([0.14, 0.002, 0.042], [w * 0.3, -0.2232, DECKS[2] - 0.022], CREAM);
  a.closeUp(() => a.write(print, 0.022, [w * 0.3, -0.2252, DECKS[2] - 0.022], IRON, [0, 0, 0], 0.0013));
  for (const side of SIDES) a.at([0, 0.205, height / 2], [0, side * Math.atan2(w - 0.1, height - 0.4), 0], () => a.box([0.02, 0.003, Math.hypot(w - 0.1, height - 0.4)], [0, side * 0.002, 0], NAVY));
}

function shelfOffice(): Carver {
  const a = new Carver(952, 0.35);
  const [floor, low, high] = ON;
  rack(a, 1.6, "OFFICE");
  a.good("monitor", () => monitor(a, [-0.5, 0.02, low], 0.12, "DEAD"), turnedBy(0.12));
  a.good("monitor", () => monitor(a, [0.02, 0.05, low], -0.18, "ALSO DEAD"), turnedBy(-0.18));
  carton(a, [0.42, 0.36, 0.28], [0.53, 0, low], 0.05, { word: "CABLES" });
  wire(a, [[0.33, 0.0, low + 0.2], [0.3, -0.012, low + 0.215], [0.283, -0.03, low + 0.16], [0.292, -0.06, low + 0.03], [0.27, -0.12, low + 0.006], [0.3, -0.19, low + 0.006], [0.315, -0.225, low - 0.03], [0.31, -0.232, low - 0.13]], 0.0045, 0x2b3038);
  a.box([0.02, 0.014, 0.034], [0.31, -0.232, low - 0.145], 0x2b3038, 0.004);
  for (const side of SIDES) a.box([0.003, 0.0015, 0.014], [0.31 + side * 0.005, -0.232, low - 0.168], BRASS);
  a.good("box", () => carton(a, [0.34, 0.28, 0.17], [0.52, 0.02, low + 0.282], -0.14, { word: "MICE", isGnawed: true, isSealed: true }, KRAFT), turnedBy(-0.14));
  a.good("box", () => carton(a, [0.5, 0.38, 0.36], [-0.47, 0, floor], -0.04, { word: "OFFICE", was: "KITCHEN", crushed: 0.055 }), turnedBy(-0.04));
  a.good("box", () => carton(a, [0.38, 0.34, 0.3], [0.04, 0.01, floor], 0.07, { word: "KEYS", crushed: 0.04, isSealed: true }, KRAFT), turnedBy(0.07));
  for (const i of [0, 1, 2]) keyboard(a, [0.52, -0.05 + (i % 2) * 0.014, floor + i * 0.033], 0.05 * (i - 1), true);
  a.good("keyboard", () => keyboard(a, [0.51, -0.06, floor + 0.099], -0.08), turnedBy(-0.08));
  for (const [i, year] of ["01", "02", "03", "04", "05", "06", "07"].entries()) {
    const lean = i > 5 ? -0.16 : 0;
    a.good("binder", () => binder(a, [-0.7 + i * 0.075 + (lean ? 0.052 : 0), (i % 3) * 0.006, high + (lean ? 0.006 : 0)], SPINES[i]!, lean, `20${year}`), [0, lean, 0]);
  }
  a.cylinder(0.1, 0.012, [0.2, -0.01, high], blend(0xc8794f, 0x000000, 0.2), 0.004, 20);
  a.good("pot_plant", () => pottedPlant(a, [0.2, -0.01, high + 0.012]));
  a.good("tin", () => sewingTin(a, [0.55, -0.03, high]), turnedBy(0.25));
  return a;
}

function shelfPaint(): Carver {
  const a = new Carver(953, 0.35);
  const [floor, low, high, top] = ON;
  rack(a, 1.6, "PAINT");
  for (const [x, color, turn] of [[-0.62, 0xd9534a, 0.2], [-0.38, 0x3f86b8, -0.3]] as const) paintTin(a, [x, 0.03, low], 1, color, turn);
  for (const [x, y, z, size, color, turn] of [[-0.5, 0.02, low + 0.201, 1, 0xf0c04c, 0.5], [-0.13, -0.03, low, 0.8, 0x5aa36a, 0.1], [0.08, 0.05, low, 0.8, 0xe08a5a, -0.4], [-0.66, 0, high, 0.7, 0x6f4a7c, 0.3], [-0.48, 0.06, high, 0.7, 0x3f7f8c, -0.2]] as const) {
    a.good("paint", () => paintTin(a, [x, y, z], size, color, turn), turnedBy(turn));
  }
  a.good("bucket", () => bucket(a, [0.5, 0, low]), turnedBy(0.3));
  carton(a, [0.54, 0.38, 0.3], [-0.45, 0, floor], 0.03, { word: "WINTER" }, 0xb8443f);
  const bulbs = [0xffd27a, 0xff8f7a, 0x9fe0c4, 0x9cc8ff] as const;
  const string = Array.from({ length: 24 }, (_, i): Vec => [-0.45 + Math.cos(i * 0.9) * (0.08 + i * 0.005), Math.sin(i * 0.9) * 0.13, floor + 0.31 + (i % 4) * 0.008]);
  a.closeUp(() => {
    a.tube([...string, [-0.2, -0.17, floor + 0.3], [-0.17, -0.2, floor + 0.18]], 0.0035, 0x37543c, 5);
    for (const [i, [x, y, z]] of string.entries()) turned(a, [[0.006, 0], [0.006, 0.01], [0.0115, 0.017], [0.008, 0.032], [0, 0.036]], [x, y, z], bulbs[i % 4]!, 8, { turn: [Math.sin(i) * 0.8, Math.cos(i) * 0.8, 0] });
  });
  a.good("cable", () => coil(a, [0.1, 0.01, floor], 0xd98663), turnedBy(0.5));
  a.good("cable", () => coil(a, [0.52, 0, floor], 0x3a4048), turnedBy(0.5));
  for (const [i, color] of [0xe9d9b8, 0xbfd0c8, 0xd8b0a0].entries()) a.good("paper_roll", () => roll(a, [-0.32, -0.08 + i * 0.08, high + 0.036], 0.036, 0.9 - i * 0.07, color));
  a.good("toolbox", () => toolbox(a, [0.42, -0.02, top], 0.06, 0xc8463c), turnedBy(0.06));
  return a;
}

function vice(a: Carver, at: Vec): void {
  const [blue, steel] = [0x3f6f8a, blend(STEEL, IRON, 0.2)];
  a.at(at, [0, 0, 0], () => {
    turned(a, [[0.09, 0], [0.09, 0.016], [0.07, 0.022], [0.055, 0.05], [0, 0.05]], [0, 0, 0], blue, 24, { smooth: 40 });
    for (const t of [0.6, 2.7, 4.6]) turned(a, [[0.011, 0], [0.011, 0.007], [0, 0.008]], [Math.cos(t) * 0.075, Math.sin(t) * 0.075, 0.017], STEEL, 6);
    a.box([0.1, 0.13, 0.08], [0, 0.035, 0.09], blue, 0.014);
    a.box([0.07, 0.18, 0.05], [0, -0.085, 0.08], blend(blue, 0x000000, 0.15), 0.01);
    a.box([0.14, 0.045, 0.075], [0, 0.0, 0.135], blue, 0.01);
    a.box([0.14, 0.045, 0.1], [0, -0.115, 0.122], blue, 0.01);
    for (const y of [-0.026, -0.089]) a.box([0.132, 0.009, 0.026], [0, y, 0.158], steel, 0.002);
    turned(a, [[0.012, 0], [0.012, 0.05], [0.019, 0.052], [0.019, 0.078], [0.012, 0.084], [0, 0.084]], [0, -0.17, 0.08], steel, 16, { turn: [UP, 0, 0] });
    a.cylinder(0.006, 0.2, [-0.12, -0.236, 0.055], STEEL, 0, 10, { turn: [0, 1.32, 0] });
    for (const [x, z] of [[-0.12, 0.055], [0.074, 0.104]] as const) a.ball(0.011, [x, -0.236, z], STEEL, 2);
  });
}

function workbench(): Carver {
  const a = new Carver(955, 0.4);
  const top = 0.895;
  for (const [i, y] of [-0.207, 0, 0.207].entries()) {
    const tone = blend(OAK, WALNUT, [0.05, 0.22, 0.12][i]!);
    a.box([1.7, 0.204, 0.07], [0, y, 0.86], tone, 0.006);
    for (const [x, long] of [[-0.3, 0.8], [0.36, 0.6]] as const) a.box([long, 0.002, 0.001], [x + i * 0.05, y + 0.03 * (i - 1), top + 0.0003], blend(tone, 0x000000, 0.25));
    for (const x of SIDES) turned(a, [[0.01, 0], [0, 0.0012]], [x * 0.76, y, top], IRON, 10);
  }
  for (const x of SIDES) {
    for (const y of SIDES) a.box([0.085, 0.085, 0.825], [x * 0.76, y * 0.235, 0.4125], WALNUT, 0.008);
    a.box([0.05, 0.4, 0.09], [x * 0.76, 0, 0.77], WALNUT, 0.006);
  }
  a.box([1.44, 0.03, 0.1], [0, -0.25, 0.772], WALNUT, 0.006);
  a.box([1.56, 0.5, 0.035], [0, 0, 0.2], blend(WALNUT, OAK, 0.3), 0.006);
  stool(a, 0.32, 0.02, TEAL);
  a.good("toolbox", () => toolbox(a, [-0.42, -0.02, 0.2175], 0.08, 0x3f6f8a), turnedBy(0.08));
  a.box([1.66, 0.02, 0.74], [0, 0.295, 1.32], PEGBOARD, 0.004);
  for (const z of [0.96, 1.68]) a.box([1.7, 0.034, 0.03], [0, 0.29, z], WALNUT, 0.004);
  for (const x of SIDES) a.box([0.03, 0.034, 0.74], [x * 0.835, 0.29, 1.32], WALNUT, 0.004);
  a.closeUp(() => {
    along(21, 1.6, (x) => { for (let z = 1.02; z < 1.65; z += 0.076) a.quad(0.008, 0.008, [x, 0.2845, z], blend(PEGBOARD, 0x000000, 0.45)); });
  });
  hangTools(a, 0.2848);
  a.box([0.44, 0.14, 0.014], [0.6, 0.218, 1.119], OAK, 0.003);
  for (const [i, x] of [0.46, 0.6, 0.74].entries()) jar(a, x, 0.225, 1.126, 0.1, [STEEL, BRASS, 0x7a6a58][i]!, [0xc8463c, 0xf0c04c, 0x3f86b8][i]!);
  vice(a, [0.58, -0.1, top]);
  a.good("mug", () => {
    turned(a, [[0.03, 0], [0.034, 0.004], [0.036, 0.085], [0.0375, 0.09], [0.033, 0.09], [0.031, 0.07], [0, 0.07]], [-0.24, -0.1, top], 0xe9e2d4, 22, { smooth: 40 });
    a.ring(0.022, 0.005, [-0.284, -0.1, top + 0.046], 0xe9e2d4, 14, 7, [UP, 0, 0]);
    turned(a, [[0.0315, 0.0705], [0, 0.071]], [-0.24, -0.1, top], 0x5a3a26, 18);
    turned(a, [[0.0372, 0.03], [0.0376, 0.044]], [-0.24, -0.1, top], REDS[0], 22);
  });
  a.good("paper", () => a.at([0.09, -0.08, top], turnedBy(0.3), () => {
    a.box([0.297, 0.21, 0.0016], [0, 0, 0.0015], 0x4a78a0);
    for (const [x, y, w, d] of [[-0.05, 0.05, 0.14, 0.002], [-0.05, -0.05, 0.14, 0.002], [-0.12, 0, 0.002, 0.1], [0.02, 0, 0.002, 0.1], [0.09, -0.07, 0.07, 0.026]] as const) a.box([w, d, 0.0006], [x, y, 0.0026], CREAM);
    a.ring(0.028, 0.0012, [-0.05, 0, 0.0024], CREAM, 18, 4);
  }), turnedBy(0.3));
  a.at([0.21, -0.18, top + 0.0045], turnedBy(-0.5), () => turned(a, [[0, 0], [0.0036, 0.012], [0.0042, 0.013], [0.0042, 0.13], [0.0036, 0.145], [0, 0.145]], [0, 0, 0], MUSTARD, 6, { turn: [0, UP, 0], smooth: 30 }));
  a.closeUp(() => {
    for (let i = 0; i < 7; i += 1) a.ring(0.011 + a.random() * 0.007, 0.0018, [0.36 + a.random() * 0.12, -0.24 + a.random() * 0.1, top + 0.008], blend(OAK, 0xffffff, 0.3), 9, 4, [UP + a.random() - 0.5, a.random(), 0], 4.6);
  });
  return a;
}

function chairStack(): Carver {
  const a = new Carver(956, 0.35);
  const [up, ahead] = [0.075, -0.045];
  chair(a, [0, 0, 0], 0, TEAL);
  chair(a, [0.004, ahead, up], 0.012, 0xd98663);
  a.good("chair", () => chair(a, [-0.004, ahead * 2, up * 2], -0.018, MUSTARD), turnedBy(-0.018));
  const [wine, back] = [0x7a4a5e, 0xb9a58c];
  a.at([0.52, 0.12, 0], [0.06, -0.05, 0], () => {
    turned(a, [[0.03, 0.012], [0.03, 0], [0.108, 0], [0.112, 0.01], [0.112, 1.54], [0.108, 1.55], [0.03, 1.55], [0.03, 1.53]], [0, 0, 0], back, 24, { smooth: 40 });
    for (const z of [0, 1.55]) a.tube(Array.from({ length: 49 }, (_, i): Vec => [Math.cos(i * 0.39) * (0.034 + i * 0.0015), Math.sin(i * 0.39) * (0.034 + i * 0.0015), z]), 0.0035, wine, 4);
    a.box([0.008, 0.03, 1.54], [0.092, -0.068, 0.775], wine, 0.004, { turn: [0, 0, 0.6] });
    for (const z of [0.4, 1.12]) {
      turned(a, [[0.113, -0.009], [0.1165, 0], [0.113, 0.009]], [0, 0, z], CREAM, 24);
      a.ball(0.013, [0, -0.118, z], CREAM, 2);
      for (const side of SIDES) a.tube([[0, -0.12, z], [side * 0.03, -0.134, z + 0.012], [side * 0.034, -0.13, z - 0.03]], 0.0035, CREAM, 5);
    }
  });
  return a;
}

function crateStack(): Carver {
  const a = new Carver(958, 0.35);
  const step = 0.272;
  const glass = [0x4d7a4a, 0x7a4a2a, 0x3f6e72] as const;
  crate(a, [-0.26, 0, 0], 0.03, REDS[0], true);
  crate(a, [-0.25, 0.01, step], -0.05, TEAL, true);
  a.good("crate", () => crate(a, [-0.26, 0, step * 2], 0.06, MUSTARD), turnedBy(0.06));
  crate(a, [0.26, 0.02, 0], -0.04, MUSTARD, true);
  crate(a, [0.27, 0, step], 0.08, REDS[0]);
  eachCell([0.27, 0, step], 0.08, ([x, y, z], i) => i !== 7 && bottle(a, x, y, z, 0.262, glass[(i * 5) % 3]!));
  return a;
}

export const CELLAR_WARES = {
  shelf_office: shelfOffice,
  shelf_paint: shelfPaint,
  workbench,
  chair_stack: chairStack,
  crate_stack: crateStack,
} satisfies Readonly<Record<string, () => Carver>>;
