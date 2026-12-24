import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, type Vec } from "../../world/sculptor.ts";
import { BRASS, IRON, OAK, plank, SIDES, STEEL, TAU, UP, WALNUT } from "../../world/shopJoinery.ts";
import { enlarged, GLOSSY, scattered } from "../kitchen/ingredients.ts";
import { bean } from "./machine.ts";
import { BAR, STOOL_HEIGHT } from "./places.ts";

const SHINY = { code: CHROME_CODE } as const;
const GLAZE = 0xf3ece0;
const TEAL = 0x2f5552;
const PAPER = 0xf6efe0;
const KRAFT = 0xb98d5c;

const bar = (): Carver => {
  const a = new Carver(1821, 0.45);
  const { length, depth, top } = BAR;
  a.box([length - 0.1, depth - 0.14, 0.1], [0, 0.03, 0.05], 0x1f2324, 0.008);
  a.box([length - 0.04, depth - 0.08, top - 0.15], [0, 0.03, (top - 0.05) / 2 + 0.05], 0x1d3230, 0.01, GLOSSY);
  const [columns, rows, pitch] = [37, 8, 0.0985];
  for (let row = 0; row < rows; row += 1) for (let i = 0; i < columns; i += 1) {
    const x = (i - (columns - 1) / 2) * pitch;
    a.quad(0.092, 0.092, [x, -depth / 2 + 0.0675, 0.165 + row * pitch], blend(TEAL, 0x6d9a8e, 0.15 + a.random() * 0.55), GLOSSY);
  }
  for (const y of [-0.155, 0, 0.155]) plank(a, [length, 0.15, 0.045], [0, y * 1.02 + 0.0, top - 0.0225], blend(OAK, 0x9c6a3e, a.random() * 0.5));
  a.box([length, 0.09, 0.045], [0, depth / 2 - 0.05, top - 0.0225], WALNUT, 0.006, GLOSSY);
  a.box([length, 0.075, 0.045], [0, -depth / 2 + 0.04, top - 0.0225], WALNUT, 0.012, GLOSSY);
  a.tube([[-length / 2 + 0.15, -depth / 2 - 0.09, 0.22], [length / 2 - 0.15, -depth / 2 - 0.09, 0.22]], 0.018, BRASS, 10, SHINY);
  for (let i = 0; i < 5; i += 1) {
    const x = ((i / 4) * 2 - 1) * (length / 2 - 0.2);
    a.tube([[x, -depth / 2 + 0.07, 0.3], [x, -depth / 2 - 0.03, 0.29], [x, -depth / 2 - 0.09, 0.22]], 0.011, BRASS, 7, SHINY);
  }
  return a;
};

const stool = (): Carver => {
  const a = new Carver(1822, 0.3);
  a.lathe([[0.2, 0], [0.19, 0.016], [0.05, 0.034], [0.03, 0.06]], [0, 0, 0], IRON, 26, { ...GLOSSY, isOpen: true });
  a.cylinder(0.022, STOOL_HEIGHT - 0.1, [0, 0, 0.03], IRON, 0.003, 12, GLOSSY);
  a.ring(0.16, 0.011, [0, 0, 0.24], BRASS, 26, 7);
  for (let i = 0; i < 3; i += 1) a.tube([[0, 0, 0.24], [Math.cos(i * 2.09) * 0.16, Math.sin(i * 2.09) * 0.16, 0.24]], 0.008, BRASS, 6);
  a.lathe([[0.03, 0], [0.12, 0.012], [0.17, 0.022]], [0, 0, STOOL_HEIGHT - 0.08], IRON, 20, { ...GLOSSY, isOpen: true });
  a.lathe([[0.165, 0], [0.182, 0.014], [0.182, 0.032], [0.168, 0.046], [0.1, 0.044], [0, 0.038]], [0, 0, STOOL_HEIGHT - 0.055], 0x9c5b35, 28, { ...GLOSSY, isOpen: true });
  a.ring(0.176, 0.004, [0, 0, STOOL_HEIGHT - 0.022], 0x6d3a20, 28, 5);
  for (let i = 0; i < 12; i += 1) a.ball(0.006, [Math.cos((i / 12) * TAU) * 0.183, Math.sin((i / 12) * TAU) * 0.183, STOOL_HEIGHT - 0.036], BRASS, 1, SHINY);
  return a;
};

const dripStand = (): Carver => {
  const a = enlarged(1823, 0.1);
  a.box([0.17, 0.17, 0.018], [0, 0, 0.009], WALNUT, 0.005, GLOSSY);
  a.lathe([[0.05, 0], [0.048, 0.002], [0, 0.002]], [0, -0.004, 0.018], 0x3a2417, 22, { isOpen: true });
  a.tube([[0, 0.072, 0.014], [0, 0.072, 0.108], [0, 0.066, 0.118], [0, 0.052, 0.12]], 0.006, BRASS, 10, SHINY);
  a.ring(0.046, 0.005, [0, 0, 0.12], BRASS, 30, 8);
  a.lathe([[0.064, 0.117], [0.066, 0.121], [0.03, 0.124], [0.022, 0.11], [0.016, 0.11], [0.02, 0.13], [0.03, 0.142], [0.063, 0.196], [0.066, 0.2], [0.061, 0.2], [0.03, 0.15]], [0, 0, 0], GLAZE, 30, { ...GLOSSY, isOpen: true });
  a.tube([[0, -0.052, 0.186], [0, -0.084, 0.186], [0, -0.09, 0.166], [0, -0.078, 0.148], [0, -0.042, 0.152]], 0.0052, GLAZE, 8, GLOSSY);
  const pleats = 40;
  a.sheet([[0.022, 0.139], [0.06, 0.2], [0.07, 0.216]].map(([r, z], row) => Array.from({ length: pleats + 1 }, (_, i): Vec => {
    const radius = r! + (i % 2 ? 0.0024 : 0) * row;
    return [Math.cos((i / pleats) * TAU) * radius, Math.sin((i / pleats) * TAU) * radius, z!];
  })), [0, 0, 0.6], (_, column) => ({ color: column % 2 ? PAPER : 0xe9dfc9 }), 20);
  return a;
};

const grounds = (): Carver => {
  const a = enlarged(1824, 0.02);
  a.lathe([[0.043, -0.004], [0.043, 0], [0.034, 0.004], [0.018, 0.0085], [0, 0.01]], [0, 0, 0], 0xffffff, 26, { paint: true, isOpen: true, smooth: 80, foot: 0xa09080 });
  scattered(a, 26, 0.038, (x, y) => a.ball(0.0024 + a.random() * 0.002, [x, y, 0.0095 - Math.hypot(x, y) * 0.2], 0xe8dccb, 1, { paint: true, stretch: [1, 1, 0.5] }));
  return a;
};

const kettle = (): Carver => {
  const a = enlarged(1825, 0.12);
  a.lathe([[0, 0.002], [0.062, 0.002], [0.066, 0], [0.07, 0.004], [0.069, 0.03], [0.058, 0.082], [0.046, 0.098], [0.043, 0.102]], [0, 0, 0], STEEL, 32, { ...SHINY, isOpen: true });
  a.ring(0.0685, 0.0024, [0, 0, 0.034], BRASS, 32, 5);
  a.lathe([[0.045, 0.1], [0.044, 0.107], [0.018, 0.115], [0.007, 0.117], [0.006, 0.122], [0.011, 0.128], [0.011, 0.137], [0, 0.141]], [0, 0, 0], STEEL, 26, { ...SHINY, isOpen: true });
  a.ball(0.0115, [0, 0, 0.134], WALNUT, 2, GLOSSY);
  a.tube([[0, -0.058, 0.022], [0, -0.092, 0.03], [0, -0.108, 0.058], [0, -0.112, 0.098], [0, -0.13, 0.13], [0, -0.158, 0.136], [0, -0.168, 0.13]], 0.0068, STEEL, 10, SHINY);
  a.tube([[0, 0.05, 0.092], [0, 0.082, 0.112], [0, 0.112, 0.102], [0, 0.116, 0.068], [0, 0.104, 0.034]], 0.0088, WALNUT, 9, GLOSSY);
  return a;
};

const trickle = (): Carver => {
  const a = enlarged(1826, 0);
  a.lathe([[0.0026, 0], [0.0021, 0.5], [0.0028, 1]], [0, 0, 0], 0xffffff, 7, { ...GLOSSY, paint: true, isOpen: true });
  return a;
};

const cup = (): Carver => {
  const a = enlarged(1827, 0.05);
  a.lathe([[0.024, 0], [0.026, 0.002], [0.026, 0.006], [0.036, 0.016], [0.0405, 0.034], [0.041, 0.068], [0.0405, 0.0705], [0.0385, 0.0705], [0.038, 0.066], [0.037, 0.034], [0.03, 0.014], [0, 0.0105]], [0, 0, 0], 0xffffff, 30, { ...GLOSSY, paint: true, isOpen: true });
  a.lathe([[0.0262, 0.0062], [0.0355, 0.0152], [0.0385, 0.022]], [0, 0, 0], 0xb98d68, 30, { isOpen: true, smooth: 80 });
  a.tube([[0.039, 0, 0.056], [0.056, 0, 0.058], [0.064, 0, 0.044], [0.056, 0, 0.026], [0.0385, 0, 0.024]], 0.0046, 0xffffff, 8, { ...GLOSSY, paint: true });
  return a;
};

const coffee = (): Carver => {
  const a = enlarged(1828, 0);
  a.lathe([[0.037, 0], [0.0355, 0.0006], [0, 0.0006]], [0, 0, 0], 0xffffff, 26, { ...GLOSSY, paint: true, isOpen: true });
  a.ring(0.0355, 0.0011, [0, 0, 0.0004], 0xf2c48a, 26, 4);
  for (const [x, y] of [[0.03, 0.01], [0.027, 0.016], [0.031, 0.002], [-0.02, -0.026]] as const) a.ball(0.0021, [x, y, 0.0008], 0xf2c48a, 1, { stretch: [1, 1, 0.5] });
  return a;
};

const mat = (): Carver => {
  const a = new Carver(1829, 0);
  a.box([0.3, 0.42, 0.006], [0, 0, 0.003], 0x2c3a38, 0.002);
  for (let i = 0; i < 9; i += 1) a.box([0.004, 0.41, 0.003], [-0.13 + i * 0.0325, 0, 0.0065], 0x46605b);
  return a;
};

const operatorMat = (): Carver => {
  const a = new Carver(1830, 0);
  a.box([0.8, 0.52, 0.014], [0, 0, 0.007], 0x24282a, 0.005);
  for (let row = 0; row < 7; row += 1) for (let i = 0; i < 11; i += 1) a.lathe([[0.017, 0], [0.014, 0.004], [0, 0.004]], [-0.34 + i * 0.068, -0.2 + row * 0.067, 0.014], 0x3b4245, 8, { isOpen: true });
  for (const x of SIDES) a.box([0.03, 0.5, 0.004], [x * 0.375, 0, 0.016], 0xe0a83e, 0.001);
  return a;
};

const coffeeBag = (): Carver => {
  const a = new Carver(1831, 0.08);
  a.good("tin", () => {
    const rows = [[0, 0.96, 1], [0.012, 1, 1], [0.1, 1.02, 1.04], [0.165, 1, 0.8], [0.2, 0.98, 0.3], [0.232, 0.98, 0.1]] as const;
    a.sheet(rows.map(([z, wide, thick]) => Array.from({ length: 17 }, (_, i): Vec => {
      const angle = (i / 16) * TAU;
      const square = 1 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))) ** 0.8;
      return [Math.cos(angle) * 0.056 * wide * square, Math.sin(angle) * 0.034 * thick * square, z];
    })), [0, 0, 0.1], () => ({ color: KRAFT }), 50);
    a.box([0.118, 0.012, 0.018], [0, 0, 0.226], 0x33393b, 0.003);
    a.box([0.084, 0.003, 0.095], [0, -0.0355, 0.088], 0xffffff, 0.001, { paint: true });
    a.box([0.074, 0.002, 0.034], [0, -0.0378, 0.108], PAPER);
    bean(a, [0, -0.0385, 0.073], [UP, 0.5, 0], 0.012);
    for (const [z, half] of [[0.115, 0.026], [0.106, 0.018], [0.1, 0.022]] as const) a.box([half * 2, 0.002, 0.003], [0, -0.0392, z], 0x3a2a20);
    a.lathe([[0.008, 0], [0.006, 0.002], [0, 0.002]], [0, -0.032, 0.176], STEEL, 10, { turn: [UP, 0, 0], isOpen: true });
  });
  return a;
};

const beanJar = (): Carver => {
  const a = new Carver(1832, 0.06);
  a.good("jar", () => {
    a.lathe([[0.056, 0], [0.062, 0.006], [0.062, 0.13]], [0, 0, 0], 0xffffff, 26, { paint: true, isOpen: true, smooth: 80 });
    for (let i = 0; i < 54; i += 1) {
      const [turn, z] = [i * 2.39996, 0.012 + (i / 54) * 0.118];
      bean(a, [Math.cos(turn) * 0.0585, Math.sin(turn) * 0.0585, z], [UP, 0, turn + UP], 0.0098);
    }
    a.lathe([[0.064, 0.13], [0.0645, 0.176], [0.054, 0.19], [0.052, 0.198]], [0, 0, 0], 0xcfe0dd, 26, { ...GLOSSY, isOpen: true });
    a.lathe([[0.056, 0.196], [0.058, 0.2], [0.058, 0.212], [0.05, 0.217], [0, 0.218]], [0, 0, 0], 0xb07f4f, 26, { isOpen: true });
    a.box([0.056, 0.003, 0.034], [0, -0.0655, 0.098], PAPER, 0.001);
    a.box([0.038, 0.002, 0.004], [0, -0.0675, 0.102], 0x3a2a20);
  });
  return a;
};

const mug = (): Carver => {
  const a = new Carver(1833, 0.05);
  a.good("mug", () => {
    a.lathe([[0.03, 0], [0.036, 0.003], [0.04, 0.02], [0.041, 0.088], [0.0395, 0.091], [0.0375, 0.088], [0.036, 0.02], [0, 0.012]], [0, 0, 0], 0xffffff, 26, { ...GLOSSY, paint: true, isOpen: true });
    a.lathe([[0.0372, 0.004], [0.0408, 0.02], [0.0412, 0.03]], [0, 0, 0], 0xc29a72, 26, { isOpen: true });
    a.tube([[0.039, 0, 0.074], [0.06, 0, 0.076], [0.07, 0, 0.054], [0.062, 0, 0.03], [0.039, 0, 0.026]], 0.0055, 0xffffff, 8, { ...GLOSSY, paint: true });
  });
  return a;
};

const shelf = (): Carver => {
  const a = new Carver(1834, 0.25);
  a.box([1.7, 0.24, 0.036], [0, 0, 0], WALNUT, 0.007, GLOSSY);
  a.tube([[-0.83, -0.112, 0.05], [0.83, -0.112, 0.05]], 0.005, BRASS, 7, SHINY);
  for (const x of [-0.7, 0, 0.7]) {
    a.tube([[x, -0.112, 0.018], [x, -0.112, 0.05]], 0.005, BRASS, 6, SHINY);
    a.tube([[x, 0.11, -0.2], [x, 0.105, -0.05], [x, 0.05, -0.02], [x, -0.09, -0.02]], 0.009, IRON, 7, GLOSSY);
  }
  return a;
};

const slate = (): Carver => {
  const a = new Carver(1835, 0);
  a.box([1.5, 0.036, 0.62], [0, 0, 0], WALNUT, 0.01, GLOSSY);
  a.box([1.41, 0.01, 0.53], [0, -0.016, 0], 0x262c2b);
  a.write("COFFEE", 0.11, [0, -0.024, 0.165], 0xf3c778, [0, 0, 0], 0.0062);
  for (const [i, line] of ["BRASIL . NUT AND COCOA", "KENYA . BLACKCURRANT", "JAVA . CEDAR AND SPICE"].entries()) a.write(line, 0.05, [0, -0.023, 0.05 - i * 0.1], 0xf4ead6, [0, 0, 0], 0.0026);
  for (const x of SIDES) a.at([x * 0.6, -0.023, 0.17], [UP, 0, 0], () => bean(a, [0, 0, 0], [0, 0, x * 0.6], 0.028));
  return a;
};

const scale = (): Carver => {
  const a = enlarged(1836, 0.05);
  a.box([0.15, 0.19, 0.022], [0, 0, 0.013], 0x202425, 0.006, GLOSSY);
  a.box([0.138, 0.135, 0.005], [0, 0.018, 0.0265], STEEL, 0.002, SHINY);
  a.box([0.06, 0.002, 0.012], [0, -0.0955, 0.014], 0x7fe0c8, 0, { glow: true });
  a.lathe([[0.034, 0], [0.05, 0.004], [0.056, 0.03], [0.052, 0.03], [0.046, 0.007], [0, 0.007]], [0, 0.018, 0.029], BRASS, 24, { ...SHINY, isOpen: true });
  scattered(a, 24, 0.042, (x, y) => bean(a, [x, 0.018 + y, 0.041], [a.random(), a.random(), a.random() * TAU], 0.0068));
  return a;
};

const till = (): Carver => {
  const a = new Carver(1837, 0.12);
  a.box([0.3, 0.28, 0.1], [0, 0, 0.05], BRASS, 0.014, SHINY);
  a.box([0.27, 0.01, 0.06], [0, -0.142, 0.05], WALNUT, 0.004, GLOSSY);
  a.ball(0.01, [0, -0.152, 0.05], BRASS, 2, SHINY);
  a.box([0.27, 0.13, 0.17], [0, 0.065, 0.185], BRASS, 0.02, SHINY);
  for (let row = 0; row < 3; row += 1) for (let i = 0; i < 5; i += 1) {
    const [x, y, z] = [-0.09 + i * 0.045, -0.09 + row * 0.04, 0.115 + row * 0.018];
    a.cylinder(0.004, 0.02, [x, y, z - 0.016], IRON, 0, 6);
    a.lathe([[0.013, 0], [0.013, 0.005], [0, 0.006]], [x, y, z + 0.004], row === 2 ? 0xb5382a : PAPER, 12, { ...GLOSSY, isOpen: true });
  }
  a.box([0.2, 0.012, 0.06], [0, 0.0, 0.235], 0x15181a, 0.003);
  a.print("3.20", 0.034, [0, -0.008, 0.235], 0xf6efe0, [0, 0, 0], 0.003);
  a.tube([[0.15, 0.03, 0.12], [0.185, 0.03, 0.13], [0.2, -0.02, 0.18]], 0.007, IRON, 7);
  a.ball(0.017, [0.2, -0.025, 0.188], WALNUT, 2, GLOSSY);
  return a;
};

const lamp = (): Carver => {
  const a = new Carver(1838, 0);
  a.lathe([[0.05, 0], [0.045, -0.02], [0.01, -0.03]], [0, 0, 0], BRASS, 16, { ...SHINY, isOpen: true });
  a.tube([[0, 0, -0.02], [0, 0, -0.52]], 0.004, IRON, 5);
  a.lathe([[0.022, -0.5], [0.03, -0.53], [0.03, -0.58], [0.05, -0.6], [0.15, -0.68], [0.2, -0.77], [0.202, -0.785]], [0, 0, 0], TEAL, 30, { ...GLOSSY, isOpen: true });
  a.lathe([[0.196, -0.784], [0.146, -0.684], [0.04, -0.604]], [0, 0, 0], 0xffe3b0, 30, { glow: true, isOpen: true });
  a.ring(0.2, 0.006, [0, 0, -0.785], BRASS, 30, 6);
  a.ball(0.036, [0, 0, -0.7], 0xfff0c8, 2, { glow: true });
  return a;
};

export const BREWING = {
  bar, stool, drip_stand: dripStand, grounds, gooseneck: kettle, trickle, coffee_cup: cup, coffee, bar_mat: mat, operator_mat: operatorMat,
  coffee_bag: coffeeBag, bean_jar: beanJar, house_mug: mug, wall_shelf: shelf, slate, scale, till, lamp,
} as const;
