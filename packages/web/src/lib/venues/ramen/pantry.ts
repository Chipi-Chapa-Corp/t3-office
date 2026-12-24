import type { GoodKind } from "../../things/goodKinds.ts";
import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, type Vec } from "../../world/sculptor.ts";
import { BRASS, LEAVES } from "../../world/shopJoinery.ts";
import { GLOSSY, noodleNest, noodleStrand } from "../kitchen/ingredients.ts";

const TIN = 0xd5dadb;
const CEDAR = [0xb98452, 0xa87444] as const;
const PAPER = 0xf6ead0;
const INK = 0x2a2220;
const RED = 0xb5382a;

const carve = (seed: number, reach: number, draw: (a: Carver) => void) => (): Carver => {
  const a = new Carver(seed, reach);
  draw(a);
  return a;
};

const carveGood = (kind: GoodKind, seed: number, reach: number, draw: (a: Carver) => void) => carve(seed, reach, (a) => a.good(kind, () => draw(a)));

export const PANTRY = {
  flask: carveGood("sake_flask", 1361, 0, (a) => a.lathe([[0.035, 0], [0.05, 0.02], [0.052, 0.09], [0.022, 0.15], [0.02, 0.2], [0.028, 0.21]], [0, 0, 0], 0xffffff, 12, { smooth: 70, paint: true, isOpen: true })),
  cup: carveGood("cup", 1362, 0, (a) => a.lathe([[0.026, 0], [0.034, 0.004], [0.038, 0.06], [0.034, 0.06], [0.029, 0.008], [0, 0.007]], [0, 0, 0], 0xffffff, 12, { smooth: 60, paint: true, isOpen: true })),
  egg: carveGood("egg", 1363, 0, (a) => a.lathe([[0, 0], [0.02, 0.004], [0.031, 0.02], [0.03, 0.036], [0.018, 0.058], [0, 0.066]], [0, 0, 0], 0xe6bd92, 10, { smooth: 90 })),
  leek: carveGood("leek", 1364, 0.1, (a) => {
    a.tube([[0, 0, 0], [0, 0.01, 0.27]], 0.017, 0xf4f4e2, 6, { ...GLOSSY, foot: 0xe2dcb4 });
    for (const [i, lean] of [-0.05, 0.035].entries()) a.tube([[0, 0.01, 0.26], [lean * 0.4, 0, 0.39], [lean + 0.02, -0.03, 0.56 + i * 0.05]], 0.0125, LEAVES[i]!, 5);
  }),
  jar: carve(1365, 0.12, (a) => {
    a.lathe([[0.055, 0], [0.07, 0.02], [0.073, 0.13], [0.05, 0.17], [0.05, 0.19]], [0, 0, 0], 0xffffff, 14, { smooth: 80, paint: true, isOpen: true });
    a.lathe([[0.055, 0], [0.056, 0.012], [0.014, 0.02], [0.014, 0.036], [0, 0.038]], [0, 0, 0.19], CEDAR[0], 12, { ...GLOSSY, isOpen: true });
    a.box([0.05, 0.002, 0.08], [0, -0.073, 0.08], PAPER);
    for (const z of [0.095, 0.069]) a.quad(0.026, 0.012, [0, -0.0745, z], INK);
  }),
  rice_pot: carve(1366, 0.2, (a) => {
    a.lathe([[0.17, 0], [0.19, 0.02], [0.2, 0.2], [0.19, 0.24]], [0, 0, 0], 0xe9dcc0, 20, { ...GLOSSY, isOpen: true });
    a.lathe([[0.2, 0], [0.205, 0.02], [0.12, 0.05], [0.04, 0.055], [0.04, 0.085], [0, 0.09]], [0, 0, 0.235], 0x8a5a34, 20, { ...GLOSSY, isOpen: true });
    a.lathe([[0.203, 0.095], [0.203, 0.107]], [0, 0, 0], 0x23365c, 20, { ...GLOSSY, isOpen: true });
  }),
  cutting_board: carve(1367, 0.15, (a) => {
    a.box([0.66, 0.4, 0.05], [0, 0, 0.025], 0xc4915d, 0.01, GLOSSY);
    for (const y of [-0.12, 0.02]) a.box([0.65, 0.003, 0.002], [0, y, 0.0505], CEDAR[1]);
  }),
  pork_roll: carveGood("pork", 1368, 0.15, (a) => {
    a.at([0, 0, 0.068], [0, Math.PI / 2, 0], () => a.lathe([[0.045, -0.1], [0.066, -0.09], [0.072, -0.02], [0.07, 0.06], [0.064, 0.1], [0, 0.1]], [0, 0, 0], 0x8a4224, 16, { ...GLOSSY, isOpen: true }));
    for (let i = 0; i < 6; i += 1) a.ring(0.0705, 0.003, [-0.085 + i * 0.034, 0, 0.068], 0xe7d3a6, 12, 3, [0, Math.PI / 2, 0]);
  }),
  knife: carveGood("knife", 1369, 0, (a) => {
    a.box([0.26, 0.052, 0.003], [-0.09, 0, 0.0025], 0xeef2f3, 0, { code: CHROME_CODE });
    a.box([0.12, 0.024, 0.018], [0.1, 0.012, 0.009], 0x33261f, 0.006, GLOSSY);
  }),
  egg_box: carve(1370, 0.12, (a) => {
    a.box([0.34, 0.26, 0.012], [0, 0, 0.006], CEDAR[1]);
    for (const s of [-1, 1]) {
      a.box([0.34, 0.012, 0.06], [0, s * 0.124, 0.03], CEDAR[0], 0.003);
      a.box([0.012, 0.236, 0.06], [s * 0.164, 0, 0.03], CEDAR[0], 0.003);
    }
  }),
  water_jug: carve(1371, 0.12, (a) => {
    a.lathe([[0.075, 0], [0.085, 0.01], [0.088, 0.2], [0.07, 0.24], [0.072, 0.25]], [0, 0, 0], 0xbcd6dc, 16, { ...GLOSSY, isOpen: true });
    a.cylinder(0.076, 0.02, [0, 0, 0.249], CEDAR[0], 0, 14, GLOSSY);
    a.tube([[0, -0.08, 0.05], [0, -0.13, 0.05], [0, -0.135, 0.03]], 0.009, BRASS, 5, { code: CHROME_CODE });
  }),
  noodle_tray: carve(1372, 0.12, (a) => {
    a.box([0.52, 0.36, 0.05], [0, 0, 0.025], CEDAR[0], 0.006);
    a.box([0.47, 0.31, 0.02], [0, 0, 0.043], 0xf4ecd9);
    a.box([0.08, 0.01, 0.02], [0, -0.182, 0.028], 0x3a2a22);
  }),
  noodle_nest: carveGood("noodles", 1328, 0.15, (a) => noodleNest(a, [0, 0, 0], 0.27, 11, 0.0175)),
  slurped_noodles: carve(1376, 0, (a) => {
    for (const [x, y, phase] of [[-0.012, 0, 0], [0.004, 0.009, 2], [0.014, -0.006, 4]] as const) noodleStrand(a, Array.from({ length: 6 }, (_, i): Vec => [x * (1 + i * 0.5) + 0.006 * Math.sin(i * 1.9 + phase), y + 0.006 * Math.cos(i * 1.7 + phase), -i * 0.066]), 0.0042);
  }),
  dough: carveGood("dough", 1373, 0.1, (a) => a.ball(0.066, [0, 0, 0.036], 0xf5e4b8, 2, { stretch: [1.3, 1.1, 0.75], rough: 0.05 })),
  flour_bag: carve(1374, 0.2, (a) => {
    a.ball(0.15, [0, 0, 0.12], 0xefe2c6, 2, { stretch: [1.15, 0.95, 1], rough: 0.08 });
    a.lathe([[0.05, 0], [0.028, 0.05], [0.06, 0.1]], [0, 0, 0.23], 0xe2d2ae, 9, { isOpen: true });
    a.ring(0.032, 0.007, [0, 0, 0.28], RED, 9, 4);
  }),
  noodle_maker: carve(1375, 0.15, (a) => {
    a.box([0.3, 0.24, 0.05], [0, 0, 0.025], 0x26303c, 0.012);
    for (const x of [-0.13, 0.13]) a.box([0.03, 0.18, 0.28], [x, 0, 0.18], 0x9a2a22, 0.012, GLOSSY);
    for (const [y, z] of [[-0.032, 0.17], [0.034, 0.17], [-0.01, 0.255]] as const) a.cylinder(0.03, 0.24, [-0.12, y, z], TIN, 0, 10, { turn: [0, Math.PI / 2, 0], code: CHROME_CODE });
    a.tube([[0.145, 0, 0.2], [0.2, 0, 0.2], [0.2, -0.09, 0.26], [0.26, -0.09, 0.26]], 0.009, TIN, 5, { code: CHROME_CODE });
    a.ball(0.02, [0.27, -0.09, 0.26], RED, 1, GLOSSY);
    for (let i = 0; i < 12; i += 1) {
      const x = -0.1 + i * 0.018;
      const drift = (a.random() - 0.5) * 0.014;
      a.tube([[x, -0.05, 0.155], [x, -0.1, 0.09], [x + drift, -0.13, 0.03], [x + drift * 2, -0.19 - a.random() * 0.03, 0.01]].map(([across, back, up]): Vec => [across!, back!, up!]), 0.0046, blend(0xf3d58c, 0xfbeab8, a.random()), 4);
    }
    a.box([0.21, 0.13, 0.006], [0, 0.085, 0.235], 0xf5dfa6, 0, { turn: [-0.7, 0, 0] });
  }),
} as const;
