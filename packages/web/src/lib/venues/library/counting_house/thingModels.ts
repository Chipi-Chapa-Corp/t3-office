import { Carver } from "../../../world/carver.ts";
import { blend, LAMP_CODES, type Vec } from "../../../world/sculptor.ts";
import { candle } from "../fire.ts";
import { ROOM, WINDOW } from "./plan.ts";
import { BRASS, INK, IRON, LINEN, OAK, PAIR, PAPER, RUBBED, TAU, UPRIGHT } from "./roomModels.ts";

const HOLLY = 0x2f6b3c;
const BERRY = 0xd0322e;
const STEEL = 0x6b7078;
const COPPER = 0xb06a42;
const FLAT = { turn: [-UPRIGHT, 0, 0] } as const;
const LEG = [[0.016, 0], [0.026, 0.02], [0.02, 0.05], [0.028, 0.07], [0.02, 0.09], [0.03, 0.3], [0.032, 0.42], [0.02, 0.5], [0.03, 0.52], [0.03, 0.55]] as const;

function ledger(a: Carver, [x, y, z]: Vec, [wide, deep, thick]: Vec, color: number, turn: number): void {
  a.at([x, y, z + thick / 2], [0, 0, turn], () => {
    a.box([wide - 0.012, deep - 0.016, thick - 0.01], [0.004, 0, 0], PAPER);
    for (const s of PAIR) a.box([wide, deep, 0.005], [0, 0, s * (thick / 2 - 0.0025)], color, 0.0015);
    a.box([0.008, deep, thick], [-wide / 2, 0, 0], color, 0.003);
    for (const s of PAIR) {
      a.box([0.05, 0.05, 0.006], [wide / 2 - 0.02, s * (deep / 2 - 0.02), thick / 2 - 0.002], RUBBED, 0.002, { turn: [0, 0, UPRIGHT / 2] });
      a.box([0.003, 0.012, thick], [-wide / 2 - 0.004, s * deep * 0.28, 0], RUBBED);
    }
    a.box([wide * 0.4, deep * 0.26, 0.001], [0, 0, thick / 2 + 0.0006], PAPER);
  });
}

function openLedger(a: Carver, wide: number, deep: number): void {
  for (const s of PAIR) {
    const page = (lift: number): Vec[] => Array.from({ length: 6 }, (_, i): Vec => [(s * i * wide) / 10, lift, 0.008 + 0.022 * Math.sin((i / 5) * Math.PI * 0.86)]);
    a.sheet([page(-deep / 2), page(deep / 2)], [0, 0, -40], () => ({ color: PAPER }), 80);
    a.box([wide / 2, deep + 0.02, 0.006], [(s * wide) / 4, 0, 0.003], 0x5b2f2a, 0.002);
    for (let line = 0; line < 9; line += 1) {
      a.quad(wide * (0.2 + a.random() * 0.1), 0.0022, [s * wide * 0.24, deep * (0.36 - line * 0.085), 0.031], blend(INK, PAPER, 0.25), FLAT);
      a.quad(0.02, 0.0022, [s * wide * 0.42, deep * (0.36 - line * 0.085), 0.0235], blend(INK, PAPER, 0.25), FLAT);
    }
  }
}

function quill(a: Carver, [x, y, z]: Vec, turn: number): void {
  a.at([x, y, z], [0, 0, turn], () => {
    a.tube([[0, 0, 0], [0.03, 0, 0.07], [0.075, 0, 0.15]], 0.0018, 0xe9dcc0, 5);
    for (const side of PAIR) {
      const edge = [[0.03, 0.07, 0.002], [0.04, 0.09, 0.013], [0.057, 0.12, 0.014], [0.078, 0.155, 0.002]] as const;
      const rows = [0, 1].map((share) => edge.map(([ax, up, reach]): Vec => [ax, side * reach * share, up]));
      for (const seen of [-40, 40]) a.sheet(rows, [seen, 0, -seen], () => ({ color: 0xf2ead8 }), 80);
    }
  });
}

function coins(a: Carver, [x, y, z]: Vec, count: number): void {
  for (let i = 0; i < count; i += 1) a.cylinder(0.0125, 0.0034, [x + (a.random() - 0.5) * 0.003, y + (a.random() - 0.5) * 0.003, z + i * 0.0036], i % 3 ? 0xd9b45c : RUBBED, 0.0008, 14);
}

function desk(): Carver {
  const a = new Carver(1921, 0.4);
  a.box([1.5, 0.74, 0.04], [0, 0, 0.8], OAK.dark, 0.014);
  a.box([1.28, 0.54, 0.006], [0, 0, 0.8205], 0x3a4a3c, 0.002);
  for (const s of PAIR) a.quad(1.24, 0.004, [0, s * 0.25, 0.8238], RUBBED, FLAT);
  a.box([1.42, 0.66, 0.14], [0, 0, 0.71], OAK.plain, 0.008);
  for (const s of PAIR) {
    a.box([0.42, 0.64, 0.64], [s * 0.48, 0, 0.33], OAK.plain, 0.01);
    a.box([0.46, 0.68, 0.06], [s * 0.48, 0, 0.03], OAK.dark, 0.012);
    for (const face of PAIR) {
      for (const up of [0.17, 0.39, 0.58]) {
        const high = up > 0.5 ? 0.13 : 0.19;
        a.box([0.36, 0.008, high], [s * 0.48, face * 0.32, up], OAK.black);
        a.box([0.348, 0.016, high - 0.012], [s * 0.48, face * 0.322, up], blend(OAK.plain, OAK.pale, 0.35), 0.006);
        a.lathe([[0.009, 0], [0.007, 0.008], [0.015, 0.018], [0.011, 0.028], [0, 0.03]], [s * 0.48, face * 0.33, up], BRASS, 12, { turn: [-face * UPRIGHT, 0, 0], smooth: 60 });
      }
    }
  }
  a.at([-0.2, 0.13, 0.824], [0, 0, 0], () => openLedger(a, 0.5, 0.34));
  ledger(a, [0.5, -0.12, 0.824], [0.3, 0.22, 0.045], 0x5a2f2b, 0.12);
  ledger(a, [0.49, -0.11, 0.869], [0.26, 0.2, 0.035], 0x33443f, -0.2);
  ledger(a, [0.5, -0.12, 0.904], [0.24, 0.18, 0.05], 0x6d5a34, 0.34);
  a.box([0.26, 0.18, 0.1], [0.47, 0.2, 0.874], STEEL, 0.008);
  a.box([0.27, 0.19, 0.02], [0.47, 0.2, 0.922], blend(STEEL, IRON, 0.5), 0.006);
  a.tube([[0.43, 0.2, 0.932], [0.435, 0.2, 0.95], [0.505, 0.2, 0.95], [0.51, 0.2, 0.932]], 0.005, BRASS, 7);
  a.box([0.022, 0.006, 0.03], [0.47, 0.107, 0.885], BRASS, 0.002);
  for (const [i, count] of [7, 5, 9, 3].entries()) coins(a, [0.18 + (i % 2) * 0.034, 0.18 - Math.floor(i / 2) * 0.036, 0.824], count);
  inkwell(a, [0.16, -0.16, 0.824]);
  a.lathe([[0.016, 0], [0.013, 0.008], [0.015, 0.014]], [0.16, -0.16, 0.864], BRASS, 12, { isOpen: true });
  quill(a, [0.16, -0.16, 0.86], 2.4);
  candle(a, [-0.58, 0.18, 0.822], 0.13);
  return a;
}

function inkwell(a: Carver, [x, y, z]: Vec): void {
  a.lathe([[0, 0], [0.034, 0], [0.037, 0.006], [0.036, 0.022], [0.026, 0.032], [0.015, 0.036], [0.018, 0.041], [0.012, 0.041], [0.011, 0.033], [0, 0.033]], [x, y, z], 0x24344a, 18, { smooth: 45 });
}

function clerkDesk(): Carver {
  const a = new Carver(1922, 0.4);
  for (const x of PAIR) for (const y of PAIR) a.box([0.045, 0.045, y > 0 ? 1.04 : 0.94], [x * 0.35, y * 0.2 - 0.18, y > 0 ? 0.52 : 0.47], OAK.plain, 0.008);
  for (const x of PAIR) a.box([0.03, 0.4, 0.05], [x * 0.35, -0.18, 0.2], OAK.dark, 0.006);
  a.box([0.7, 0.03, 0.05], [0, 0.02, 0.2], OAK.dark, 0.006);
  a.box([0.78, 0.5, 0.09], [0, -0.18, 0.95], OAK.plain, 0.01);
  a.at([0, -0.2, 1.045], [0.2, 0, 0], () => {
    a.box([0.8, 0.48, 0.022], [0, 0, 0], blend(OAK.plain, OAK.dark, 0.3), 0.007);
    a.box([0.8, 0.018, 0.03], [0, -0.235, 0.018], OAK.dark, 0.005);
    a.at([-0.03, 0.02, 0.012], [0, 0, 0.03], () => openLedger(a, 0.42, 0.29));
    a.box([0.3, 0.022, 0.006], [0.02, -0.17, 0.016], OAK.pale, 0.002, { turn: [0, 0, 0.12] });
  });
  a.box([0.8, 0.12, 0.018], [0, 0.03, 1.1], OAK.dark, 0.005);
  for (const x of PAIR) a.lathe([[0.012, 0], [0.018, 0.02], [0.009, 0.05], [0.016, 0.07], [0, 0.082]], [x * 0.37, 0.06, 1.108], OAK.dark, 12, { smooth: 55 });
  candle(a, [0.3, 0.03, 1.108], 0.055);
  inkwell(a, [0.14, 0.03, 1.1085]);
  quill(a, [0.14, 0.03, 1.13], 1.1);
  a.at([0.05, -0.62, 0], [0, 0, 0.25], () => {
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * TAU + 0.4;
      a.tube([[Math.cos(angle) * 0.17, Math.sin(angle) * 0.17, 0], [Math.cos(angle) * 0.1, Math.sin(angle) * 0.1, 0.72]], 0.015, OAK.plain, 8);
      const next = angle + TAU / 4;
      a.tube([[Math.cos(angle) * 0.143, Math.sin(angle) * 0.143, 0.27], [Math.cos(next) * 0.143, Math.sin(next) * 0.143, 0.27]], 0.01, OAK.dark, 7);
    }
    a.cylinder(0.16, 0.03, [0, 0, 0.71], OAK.dark, 0.01, 24);
    a.lathe([[0.145, 0.74], [0.15, 0.755], [0.12, 0.775], [0, 0.782]], [0, 0, 0], 0x6e4334, 24, { smooth: 60 });
  });
  return a;
}

function stove(): Carver {
  const a = new Carver(1923, 0.3);
  a.box([0.6, 0.52, 0.03], [0, -0.24, 0.015], 0x6d675d, 0.01);
  for (const s of PAIR) for (const y of [-0.1, -0.34]) a.tube([[s * 0.17, y, 0.03], [s * 0.19, y, 0.1], [s * 0.15, y, 0.18]], 0.014, IRON, 7);
  a.lathe([[0.13, 0.16], [0.19, 0.2], [0.2, 0.42], [0.21, 0.44]], [0, -0.22, 0], IRON, 20, { isOpen: true, smooth: 40 });
  a.lathe([[0.18, 0.44], [0.175, 0.26], [0, 0.25]], [0, -0.22, 0], 0x18130f, 20, { isOpen: true });
  for (const up of [0.24, 0.31, 0.38]) a.ring(0.203, 0.006, [0, -0.22, up], blend(IRON, LINEN, 0.14), 24, 5);
  a.tube([[0, -0.06, 0.44], [0, -0.05, 0.9], [0, -0.05, 1.7], [0, 0.03, 1.85]], 0.05, IRON, 14);
  for (const up of [0.95, 1.5]) a.ring(0.052, 0.007, [0, -0.05, up], blend(IRON, LINEN, 0.14), 16, 5);
  a.lathe([[0.085, 0], [0.085, 0.012], [0.05, 0.016]], [0, 0.0, 1.83], blend(IRON, LINEN, 0.14), 18, { turn: [UPRIGHT, 0, 0] });
  for (let i = 0; i < 7; i += 1) a.ball(0.04, [Math.cos(i * 0.9) * 0.1, -0.22 + Math.sin(i * 0.9) * 0.1, 0.28 + a.random() * 0.02], 0x2a2422, 1, { rough: 0.3 });
  return a;
}

function ember(): Carver {
  const a = new Carver(1924, 0);
  a.ball(0.045, [0, -0.22, 0.32], 0xff6a24, 1, { rough: 0.3, glow: true });
  a.ball(0.03, [0.05, -0.26, 0.31], 0xd94a18, 1, { rough: 0.3, glow: true });
  a.lathe([[0, 0], [0.022, 0.03], [0.014, 0.075], [0, 0.12]], [0, -0.22, 0.33], 0xffb04a, 8, { smooth: 80, code: LAMP_CODES.brake });
  return a;
}

function scuttle(): Carver {
  const a = new Carver(1925, 0.2);
  a.lathe([[0.09, 0], [0.095, 0.012], [0.08, 0.03], [0.13, 0.1], [0.16, 0.24], [0.168, 0.25], [0.15, 0.24], [0.11, 0.1], [0, 0.09]], [0, 0, 0], COPPER, 24, { smooth: 45, stretch: [1, 1.2, 1], isOpen: true });
  for (const up of [0.11, 0.2]) a.ring(up > 0.15 ? 0.152 : 0.135, 0.004, [0, 0, up], blend(COPPER, RUBBED, 0.5), 24, 5);
  a.tube([[-0.16, 0, 0.23], [-0.15, 0, 0.36], [0, 0, 0.42], [0.15, 0, 0.36], [0.16, 0, 0.23]], 0.007, IRON, 7);
  a.cylinder(0.014, 0.1, [-0.05, 0, 0.415], OAK.dark, 0.003, 10, { turn: [0, UPRIGHT, 0] });
  for (let i = 0; i < 12; i += 1) a.ball(0.042 + a.random() * 0.012, [Math.cos(i * 2.4) * 0.09 * Math.sqrt(i / 12), Math.sin(i * 2.4) * 0.11 * Math.sqrt(i / 12), 0.2 + (1 - i / 12) * 0.05], 0x2b2729, 1, { rough: 0.34 });
  a.at([0.06, 0.02, 0.25], [0.5, 0.35, 0.4], () => {
    a.box([0.09, 0.11, 0.006], [0, 0, 0], IRON, 0.002);
    a.tube([[0, 0.05, 0.004], [0, 0.12, 0.02], [0, 0.26, 0.03]], 0.007, IRON, 7);
    a.ball(0.013, [0, 0.268, 0.03], BRASS, 2, { smooth: 80 });
  });
  return a;
}

function pegs(): Carver {
  const a = new Carver(1926, 0.15);
  a.box([0.8, 0.024, 0.11], [0, -0.012, 0], OAK.dark, 0.007);
  for (const x of [-0.28, 0, 0.28]) a.lathe([[0.013, 0], [0.01, 0.05], [0.017, 0.075], [0.013, 0.09], [0, 0.093]], [x, -0.022, 0], OAK.pale, 12, { turn: [UPRIGHT - 0.2, 0, 0], smooth: 55 });
  a.tube([[0.28, -0.1, 0], [0.27, -0.09, -0.3], [0.28, -0.08, -0.72]], 0.012, INK, 7);
  a.tube([[0.28, -0.1, 0], [0.31, -0.1, 0.035], [0.34, -0.09, 0], [0.335, -0.08, -0.05]], 0.012, INK, 7);
  return a;
}

function comforter(): Carver {
  const a = new Carver(1927, 0.12);
  for (const [side, long] of [[-1, 0.95], [1, 0.8]] as const) {
    const rows = Array.from({ length: 13 }, (_, i): Vec[] => [-1, -0.33, 0.33, 1].map((across, k): Vec => [-0.28 + side * 0.035 + across * 0.042, -0.07 - 0.012 * Math.cos(k * 2.1 + i) - 0.02 * Number(side > 0), 0.045 - (i / 12) * long]));
    for (const seen of [-40, 40]) a.sheet(rows, [0, seen, 0], (row) => ({ color: [0xa33a34, 0xe5dcc4, 0x3f5f7a][Math.floor(row / 1.5) % 3]! }), 80);
    for (let i = 0; i < 6; i += 1) a.quad(0.006, 0.055, [-0.28 + side * 0.035 + (i / 5 - 0.5) * 0.08, -0.075, 0.02 - long], 0xe5dcc4);
  }
  a.lathe([[0.15, 0], [0.155, 0.006], [0.095, 0.014], [0.09, 0.03], [0.1, 0.19], [0.094, 0.196], [0, 0.198]], [0, -0.14, -0.03], 0x2f2a2c, 28, { smooth: 40, turn: [0.25, 0, 0] });
  a.lathe([[0.0935, 0.02], [0.0945, 0.05]], [0, -0.14, -0.03], 0x5b2a2a, 28, { isOpen: true, turn: [0.25, 0, 0] });
  return a;
}

function poorBox(): Carver {
  const a = new Carver(1928, 0.12);
  a.box([0.2, 0.13, 0.22], [0, -0.065, 0], OAK.dark, 0.008);
  a.box([0.22, 0.15, 0.022], [0, -0.07, 0.118], OAK.plain, 0.007, { turn: [0.12, 0, 0] });
  a.box([0.06, 0.012, 0.004], [0, -0.075, 0.1335], INK, 0, { turn: [0.12, 0, 0] });
  for (const x of [-0.075, 0.075]) a.box([0.022, 0.004, 0.2], [x, -0.132, 0], IRON, 0.001);
  a.box([0.09, 0.003, 0.05], [0, -0.1315, 0.035], RUBBED, 0.001);
  a.write("POOR", 0.022, [0, -0.1345, 0.035], INK, [0, 0, 0], 0.0018);
  a.box([0.034, 0.016, 0.03], [0, -0.138, -0.05], BRASS, 0.005);
  a.tube([[-0.01, -0.14, -0.036], [-0.009, -0.14, -0.018], [0.009, -0.14, -0.018], [0.01, -0.14, -0.036]], 0.003, STEEL, 6);
  return a;
}

function chest(): Carver {
  const a = new Carver(1929, 0.3);
  a.box([0.8, 0.48, 0.36], [0, 0, 0.2], 0x4a3a30, 0.012);
  a.box([0.84, 0.52, 0.05], [0, 0, 0.025], IRON, 0.01);
  for (const x of [-0.36, -0.12, 0.12, 0.36]) {
    a.box([0.05, 0.5, 0.36], [x, 0, 0.2], IRON, 0.005);
    for (const up of [0.08, 0.2, 0.32]) a.ball(0.011, [x, -0.252, up], blend(IRON, LINEN, 0.25), 1, { stretch: [1, 0.5, 1] });
  }
  a.at([0, 0.24, 0.385], [-0.42, 0, 0], () => {
    a.box([0.82, 0.5, 0.055], [0, -0.25, 0.03], 0x4a3a30, 0.012);
    for (const x of [-0.36, -0.12, 0.12, 0.36]) a.box([0.052, 0.51, 0.065], [x, -0.25, 0.03], IRON, 0.006);
    a.box([0.1, 0.02, 0.11], [0, -0.505, 0.01], BRASS, 0.005);
  });
  a.box([0.12, 0.014, 0.14], [0, -0.247, 0.3], BRASS, 0.005);
  a.cylinder(0.012, 0.002, [0, -0.254, 0.31], INK, 0, 10, { turn: [UPRIGHT, 0, 0] });
  a.box([0.7, 0.4, 0.01], [0, 0, 0.372], INK);
  for (let i = 0; i < 6; i += 1) coins(a, [-0.25 + i * 0.09, -0.15 + (i % 2) * 0.05, 0.376], 2 + (i % 4));
  return a;
}

function link(): Carver {
  const a = new Carver(1930, 0.05);
  const [long, wide] = [0.075, 0.033];
  const loop = Array.from({ length: 16 }, (_, i): Vec => {
    const angle = (i / 16) * TAU;
    return [Math.cos(angle) * wide + Math.sign(Math.cos(angle)) * (long - wide), Math.sin(angle) * wide, 0];
  });
  a.tube(loop, 0.0125, STEEL, 8, { isClosed: true });
  a.ring(0.0128, 0.002, [0, wide, 0], blend(STEEL, LINEN, 0.3), 10, 4, [0, UPRIGHT, 0]);
  return a;
}

function burden(): Carver {
  const a = new Carver(1931, 0.08);
  a.box([0.15, 0.1, 0.075], [0, 0, 0.0375], IRON, 0.008);
  a.box([0.156, 0.106, 0.018], [0, 0, 0.077], STEEL, 0.006);
  for (const x of [-0.05, 0.05]) a.box([0.014, 0.108, 0.09], [x, 0, 0.043], blend(IRON, LINEN, 0.2), 0.002);
  a.box([0.03, 0.006, 0.035], [0, -0.053, 0.05], BRASS, 0.002);
  a.tube([[-0.03, 0, 0.086], [-0.026, 0, 0.11], [0.026, 0, 0.11], [0.03, 0, 0.086]], 0.0045, STEEL, 6);
  return a;
}

function garland(): Carver {
  const a = new Carver(1932, 0.15);
  const swag = (from: Vec, to: Vec, drop: number, count: number) => {
    const spot = (share: number): Vec => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, from[2] + (to[2] - from[2]) * share - drop * 4 * share * (1 - share)];
    a.tube(Array.from({ length: 9 }, (_, i) => spot(i / 8)), 0.018, 0x3b2f22, 5);
    for (let i = 0; i < count; i += 1) {
      const [x, y, z] = spot((i + 0.5) / count);
      for (let k = 0; k < 2; k += 1) a.leaf(0.1 + a.random() * 0.03, 0.055, [x, y - 0.012, z], [-0.3 - a.random() * 0.9, 0, a.random() * TAU], blend(HOLLY, 0x4f8f4c, a.random()), HOLLY, 0);
      if (i % 3 === 0) for (const s of PAIR) a.ball(0.0115, [x + s * 0.014, y - 0.035, z - 0.012 + s * 0.006], BERRY, 1, { smooth: 80 });
    }
  };
  const y = -ROOM.back - 0.05;
  swag([-2.6, y, 2.62], [WINDOW.x - 1, y, 2.62], 0.2, 24);
  swag([WINDOW.x - 1, y, 2.62], [2.6, y, 2.62], 0.2, 24);
  for (const x of [-2.6, WINDOW.x - 1, 2.6]) {
    for (const s of PAIR) a.sheet([[[x, y - 0.05, 2.63], [x, y - 0.03, 2.6]], [[x + s * 0.09, y - 0.07, 2.68], [x + s * 0.09, y - 0.05, 2.61]], [[x + s * 0.02, y - 0.055, 2.625], [x + s * 0.02, y - 0.04, 2.6]]], [x, y + 1, 2.64], () => ({ color: BERRY }), 70);
    a.ball(0.02, [x, y - 0.06, 2.62], BERRY, 2, { smooth: 80 });
    for (const s of PAIR) a.box([0.028, 0.004, 0.2], [x + s * 0.03, y - 0.05, 2.5], BERRY, 0, { turn: [0, s * 0.16, 0] });
  }
  return a;
}

function sideboard(): Carver {
  const a = new Carver(1933, 0.35);
  a.box([1.56, 0.56, 0.035], [0, 0, 0.8], OAK.dark, 0.012);
  a.box([1.42, 0.46, 0.12], [0, 0, 0.725], OAK.plain, 0.008);
  for (const s of PAIR) {
    a.box([0.6, 0.008, 0.09], [s * 0.35, -0.231, 0.725], OAK.black);
    a.box([0.588, 0.016, 0.078], [s * 0.35, -0.233, 0.725], blend(OAK.plain, OAK.pale, 0.35), 0.006);
    a.ball(0.014, [s * 0.35, -0.248, 0.725], BRASS, 2, { smooth: 80 });
    for (const y of PAIR) {
      a.lathe(LEG, [s * 0.66, y * 0.19, 0.03], OAK.plain, 12, { smooth: 40 });
      a.box([0.064, 0.064, 0.1], [s * 0.66, y * 0.19, 0.62], OAK.plain, 0.006);
      a.ball(0.026, [s * 0.66, y * 0.19, 0.025], OAK.dark, 2, { smooth: 80, stretch: [1, 1, 0.8] });
    }
  }
  a.box([1.3, 0.4, 0.025], [0, 0, 0.18], OAK.dark, 0.008);
  return a;
}

function feast(): Carver {
  const a = new Carver(1934, 0.15);
  const roast = 0xb0672c;
  a.box([1.2, 0.58, 0.004], [0, 0, 0.002], LINEN, 0.001);
  for (const s of PAIR) a.box([1.2, 0.004, 0.13], [0, s * 0.291, -0.062], LINEN, 0.001);
  a.at([-0.26, 0, 0.004], [0, 0, 0.12], () => {
    a.lathe([[0.1, 0], [0.2, 0.012], [0.215, 0.022], [0.19, 0.018], [0, 0.01]], [0, 0, 0], 0xdfe6ea, 32, { stretch: [1.3, 0.85, 1], smooth: 50 });
    a.ball(0.11, [0, 0, 0.09], roast, 3, { stretch: [1.45, 0.98, 0.82], smooth: 80 });
    a.ball(0.06, [0.13, 0, 0.1], blend(roast, 0x7a3f18, 0.3), 2, { stretch: [1, 1.1, 0.9], smooth: 80 });
    for (const s of PAIR) {
      a.ball(0.045, [-0.07, s * 0.09, 0.08], blend(roast, 0xd9954a, 0.4), 2, { stretch: [1.5, 0.8, 1], smooth: 80 });
      a.tube([[-0.12, s * 0.09, 0.08], [-0.2, s * 0.075, 0.1]], 0.012, 0xe8d6b0, 7);
      a.lathe([[0.012, 0], [0.024, 0.012], [0.02, 0.03]], [-0.195, s * 0.077, 0.1], LINEN, 10, { turn: [0, -1.3, 0] });
      a.ball(0.034, [0.02, s * 0.105, 0.1], blend(roast, 0xd9954a, 0.25), 2, { stretch: [1.7, 0.5, 0.9], smooth: 80 });
    }
    for (let i = 0; i < 9; i += 1) {
      const angle = (i / 9) * TAU;
      a.ball(0.026, [Math.cos(angle) * 0.21, Math.sin(angle) * 0.135, 0.032], i % 3 ? 0xd9a557 : 0xb8452f, 2, { smooth: 80 });
    }
  });
  a.at([0.17, -0.07, 0.004], [0, 0, 0], () => {
    a.lathe([[0.06, 0], [0.11, 0.008], [0.116, 0.014], [0, 0.01]], [0, 0, 0], 0xdfe6ea, 26, { smooth: 50 });
    a.ball(0.078, [0, 0, 0.075], 0x4a2818, 3, { smooth: 80, stretch: [1, 1, 0.92] });
    for (let i = 0; i < 16; i += 1) {
      const [angle, up] = [i * 2.4, 0.02 + (i / 16) * 0.055];
      const reach = Math.sqrt(Math.max(0, 0.078 ** 2 - (up / 0.92) ** 2));
      a.ball(0.007, [Math.cos(angle) * reach, Math.sin(angle) * reach, 0.075 + up], i % 2 ? 0x1f1410 : 0xb5702f, 1);
    }
    a.lathe([[0, 0.149], [0.035, 0.143], [0.05, 0.128], [0.045, 0.124]], [0, 0, 0], 0xf6eedd, 16, { smooth: 80, isOpen: true });
    for (const s of PAIR) a.leaf(0.05, 0.028, [0, 0, 0.15], [0.35, 0, s * 1.3], 0x4f8f4c, HOLLY, 0);
    for (const s of PAIR) a.ball(0.008, [s * 0.008, -0.006, 0.156], BERRY, 1, { smooth: 80 });
  });
  a.at([0.42, 0.05, 0.004], [0, 0, 0], () => {
    a.lathe([[0.045, 0], [0.05, 0.01], [0.02, 0.026], [0.024, 0.04], [0.085, 0.07], [0.11, 0.13], [0.114, 0.135], [0.106, 0.13], [0.08, 0.074], [0, 0.06]], [0, 0, 0], RUBBED, 28, { smooth: 50 });
    a.cylinder(0.1, 0.003, [0, 0, 0.115], 0x8a2f22, 0, 26);
    for (const [x, y] of [[0.03, 0.04], [-0.04, -0.02], [0.02, -0.05]] as const) a.cylinder(0.024, 0.006, [x, y, 0.116], 0xe8902f, 0.002, 14);
    a.tube([[0.03, -0.02, 0.1], [0.09, -0.09, 0.16], [0.13, -0.13, 0.17]], 0.004, RUBBED, 6);
  });
  for (const [x, y] of [[0.36, -0.17], [0.5, -0.15]] as const) a.lathe([[0.022, 0], [0.024, 0.004], [0.022, 0.05], [0.027, 0.075], [0.024, 0.074], [0.019, 0.02], [0, 0.018]], [x, y, 0.004], RUBBED, 16, { smooth: 50 });
  candle(a, [-0.02, 0.18, 0.004], 0.14);
  candle(a, [0.27, 0.2, 0.004], 0.1);
  return a;
}

export const THING_MODELS = {
  carol_desk: desk,
  carol_clerk: clerkDesk,
  carol_stove: stove,
  carol_ember: ember,
  carol_scuttle: scuttle,
  carol_pegs: pegs,
  carol_comforter: comforter,
  carol_poorbox: poorBox,
  carol_chest: chest,
  carol_link: link,
  carol_burden: burden,
  carol_garland: garland,
  carol_sideboard: sideboard,
  carol_feast: feast,
};
