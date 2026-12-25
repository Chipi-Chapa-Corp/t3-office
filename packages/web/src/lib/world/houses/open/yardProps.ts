import { Carver } from "../../carver.ts";
import { blend, type Vec } from "../../sculptor.ts";
import { along, BRASS, CREAM, IRON, LIT, OAK, SIDES, TAU, turned, UP } from "../../shopJoinery.ts";
import { GRATE, IRON_TREAD } from "../yardStair.ts";
import { INK, WORN } from "./hallCraft.ts";

const PAINT = blend(IRON, 0xffffff, 0.1);
const RUBBED = blend(IRON, 0xffffff, 0.34);
const RUST = 0x7a4a34;
const TERRACOTTA = 0xc4553f;
const WICKER = 0xc9995e;
const LINEN = 0xefe9dc;
const DENIM = 0x3f5878;

function ironTread(): Carver {
  const a = new Carver(9201, 0.2);
  const { w, d } = IRON_TREAD;
  a.at([0, -d / 2, 0], [0, 0, 0], () => {
    for (const side of SIDES) {
      a.box([0.022, d - 0.03, 0.045], [(side * w) / 2, 0, -0.0225], RUBBED, 0.008);
      a.box([w, 0.012, 0.05], [0, side * (d / 2 - 0.02), -0.025], PAINT, 0.003);
      for (const x of [-0.07, 0.07]) a.ball(0.009, [x, side * (d / 2 - 0.012), -0.028], RUBBED, 1);
    }
    along(6, w - 0.02, (x) => a.box([0.006, d - 0.05, 0.026], [x, 0, -0.016], PAINT));
    along(11, d - 0.04, (y) => a.box([w - 0.02, 0.005, 0.012], [0, y, -0.008], RUBBED));
  });
  return a;
}

function ironLanding(): Carver {
  const a = new Carver(9202, 0.2);
  const { w, d } = GRATE;
  a.at([0, -d / 2, 0], [0, 0, 0], () => {
    for (const side of SIDES) {
      a.box([0.05, d, 0.06], [side * (w / 2 - 0.025), 0, -0.024], PAINT, 0.006);
      a.box([w - 0.1, 0.05, 0.06], [0, side * (d / 2 - 0.025), -0.024], PAINT, 0.006);
    }
    along(38, w - 0.1, (x) => a.box([0.007, d - 0.1, 0.026], [x, 0, -0.012], PAINT));
    along(16, d - 0.1, (y) => a.box([w - 0.1, 0.006, 0.01], [0, y, -0.004], RUBBED));
    for (const x of SIDES) for (const y of SIDES) a.cylinder(0.014, 0.008, [x * (w / 2 - 0.025), y * (d / 2 - 0.025), 0.006], RUST, 0.003, 6);
  });
  return a;
}

function finial(): Carver {
  const a = new Carver(9203, 0.1);
  turned(a, [[0.052, 0], [0.058, 0.008], [0.05, 0.02], [0.026, 0.03], [0.022, 0.042], [0.04, 0.06], [0.047, 0.085], [0.04, 0.11], [0.02, 0.126], [0.012, 0.14], [0, 0.15]], [0, 0, 0], RUBBED, 22);
  return a;
}

function bistroChair(): Carver {
  const a = new Carver(9204, 0.3);
  for (const side of SIDES) {
    const x = side * 0.19;
    a.tube([[x, -0.2, 0.01], [x, -0.05, 0.3], [x, 0.1, 0.56], [x, 0.17, 0.74], [x, 0.2, 0.86]], 0.0105, PAINT, 10);
    a.tube([[x * 0.9, 0.2, 0.01], [x * 0.9, 0.02, 0.27], [x * 0.9, -0.17, 0.44]], 0.0105, PAINT, 10);
    a.cylinder(0.013, 0.03, [x - 0.015, 0.035, 0.255], WORN, 0.003, 12, { turn: [0, UP, 0] });
    for (const y of [-0.2, 0.2]) a.cylinder(0.015, 0.014, [y > 0 ? x * 0.9 : x, y, 0], INK, 0.003, 12);
  }
  for (const [y, z] of [[-0.12, 0.165], [0.13, 0.125]] as const) a.tube([[-0.18, y, z], [0.18, y, z]], 0.008, PAINT, 8);
  along(6, 0.38, (y, i) => {
    a.box([0.42, 0.05, 0.017], [0, y - 0.01, 0.445 - Math.abs(i - 2.5) * 0.002], blend(OAK, 0xffffff, 0.04 * (i % 3)), 0.006);
    for (const side of SIDES) a.cylinder(0.006, 0.003, [side * 0.18, y - 0.01, 0.4525], WORN, 0.001, 8);
  });
  for (const [z, y] of [[0.63, 0.115], [0.71, 0.15], [0.79, 0.175]] as const) a.box([0.42, 0.016, 0.055], [0, y, z], blend(OAK, 0xffffff, z - 0.6), 0.006, { turn: [-0.28, 0, 0] });
  a.box([0.37, 0.35, 0.055], [0, -0.015, 0.482], TERRACOTTA, 0.026);
  const welt = 0.168;
  a.tube([[-welt, -0.175, 0.482], [welt, -0.175, 0.482], [welt + 0.012, -0.16, 0.482], [welt + 0.012, 0.135, 0.482], [welt, 0.15, 0.482], [-welt, 0.15, 0.482], [-welt - 0.012, 0.135, 0.482], [-welt - 0.012, -0.16, 0.482]], 0.006, CREAM, 6, { isClosed: true });
  for (const x of [-0.08, 0.08]) for (const y of [-0.095, 0.065]) a.ball(0.011, [x, y, 0.508], CREAM, 1, { stretch: [1, 1, 0.5] });
  a.box([0.24, 0.05, 0.24], [0.03, 0.09, 0.625], 0xe0b04a, 0.024, { turn: [-0.3, 0.16, 0] });
  for (const z of [0.57, 0.62, 0.67]) a.box([0.2, 0.003, 0.012], [0.03, 0.055 + (z - 0.57) * 0.3, z], CREAM, 0, { turn: [-0.3, 0.16, 0] });
  return a;
}

function bistroTable(): Carver {
  const a = new Carver(9205, 0.3);
  const top = 0.7;
  turned(a, [[0, top - 0.02], [0.27, top - 0.02], [0.285, top - 0.012], [0.285, top], [0.275, top + 0.006], [0.268, top], [0, top]], [0, 0, 0], 0x2f6a6c, 40);
  a.ring(0.281, 0.006, [0, 0, top - 0.004], INK, 40, 6);
  a.ring(0.2, 0.0022, [0, 0, top + 0.0005], CREAM, 36, 4);
  for (let i = 0; i < 3; i += 1) a.at([0, 0, 0], [0, 0, (i / 3) * TAU + 0.4], () => {
    a.tube([[0.2, 0, top - 0.025], [0.06, 0, 0.42], [0.05, 0, 0.32], [0.13, 0, 0.12], [0.235, 0, 0.012]], 0.0105, PAINT, 10);
    a.ball(0.018, [0.238, 0, 0.012], INK, 1);
  });
  for (const z of [0.42, 0.32]) a.ring(0.058, 0.007, [0, 0, z], WORN, 24, 8);
  a.at([0.1, -0.09, top + 0.001], [0, 0, 0.7], () => {
    turned(a, [[0.03, 0], [0.037, 0.004], [0.039, 0.05], [0.041, 0.092], [0.038, 0.092], [0.036, 0.07], [0, 0.07]], [0, 0, 0], CREAM, 26);
    a.ring(0.0405, 0.0024, [0, 0, 0.078], TERRACOTTA, 26, 5);
    a.tube([[0.038, 0, 0.076], [0.062, 0, 0.072], [0.066, 0, 0.045], [0.052, 0, 0.024], [0.038, 0, 0.02]], 0.0055, CREAM, 8);
    a.cylinder(0.0355, 0.001, [0, 0, 0.071], 0x4a2c1c, 0, 22);
  });
  a.at([-0.09, -0.02, top + 0.002], [0, 0, -0.35], () => {
    a.box([0.19, 0.27, 0.008], [0, 0, 0.004], 0xe6e0d0, 0.002);
    a.box([0.186, 0.13, 0.007], [0.003, 0.062, 0.0115], CREAM, 0.002, { turn: [0.03, 0, 0.03] });
    a.write("THE LANTERN", 0.016, [0.003, 0.1, 0.0165], INK, [-UP, 0, 0.03], 0.0014);
    for (let i = 0; i < 5; i += 1) a.box([0.07, 0.0028, 0.0006], [-0.045, 0.078 - i * 0.014, 0.0158], INK);
    a.box([0.07, 0.055, 0.0006], [0.05, 0.05, 0.0158], 0x9aa0a4);
  });
  a.at([0.04, 0.15, top + 0.001], [0, 0, 0], () => {
    turned(a, [[0.036, 0], [0.042, 0.006], [0.042, 0.07], [0.036, 0.082], [0.036, 0.092], [0.033, 0.092], [0.033, 0.01], [0, 0.01]], [0, 0, 0], 0x9db8b4, 24);
    a.cylinder(0.026, 0.045, [0, 0, 0.012], CREAM, 0.004, 18);
    turned(a, [[0.0035, 0.06], [0.0085, 0.072], [0.006, 0.088], [0, 0.104]], [0, 0, 0], 0xffc060, 12, LIT);
    a.tube([[-0.038, 0, 0.088], [-0.03, 0, 0.14], [0, 0, 0.158], [0.03, 0, 0.14], [0.038, 0, 0.088]], 0.0018, WORN, 5);
  });
  return a;
}

function washBasket(): Carver {
  const a = new Carver(9206, 0.3);
  const [bands, posts] = [7, 22];
  const radiusAt = (t: number) => 0.17 + 0.05 * t;
  for (let band = 0; band < bands; band += 1) {
    const [t, z] = [(band + 0.5) / bands, 0.02 + band * 0.032];
    const path = Array.from({ length: posts }, (_, i): Vec => {
      const angle = (i / posts) * TAU;
      const r = radiusAt(t) + ((i + band) % 2 ? 0.006 : -0.006);
      return [Math.cos(angle) * r * 1.25, Math.sin(angle) * r, z];
    });
    a.tube(path, 0.0145, blend(WICKER, band % 2 ? 0x8a5a30 : 0xffffff, 0.12), 6, { isClosed: true });
  }
  a.at([0, 0, 0.246], [0, 0, 0], () => a.tube(Array.from({ length: 30 }, (_, i): Vec => [Math.cos((i / 30) * TAU) * 0.275, Math.sin((i / 30) * TAU) * 0.222, 0]), 0.016, 0x9a6a3a, 8, { isClosed: true }));
  for (const side of SIDES) a.tube([[side * 0.27, -0.06, 0.245], [side * 0.3, -0.04, 0.31], [side * 0.3, 0.04, 0.31], [side * 0.27, 0.06, 0.245]], 0.011, 0x9a6a3a, 8);
  a.cylinder(0.19, 0.02, [0, 0, 0.005], WICKER, 0, 24);
  for (const [x, y, r, color] of [[-0.09, 0.03, 0.12, LINEN], [0.1, -0.03, 0.115, 0x7f9fb5], [0.02, 0.07, 0.1, TERRACOTTA], [0, -0.08, 0.09, 0xe0b04a]] as const) a.ball(r, [x, y, 0.185], color, 3, { stretch: [1.1, 0.9, 0.62], rough: 0.09 });
  return a;
}

function pegs(a: Carver, ...at: readonly number[]): void {
  for (const x of at) {
    for (const side of SIDES) a.box([0.012, 0.006, 0.07], [x, side * 0.0055, 0.002], blend(OAK, 0xffffff, 0.2), 0.002, { turn: [side * -0.05, 0, 0] });
    a.ring(0.0065, 0.0018, [x, 0, 0.004], WORN, 10, 4, [0, UP, 0]);
  }
}

type Cut = readonly [z: number, left: number, right: number];

function cloth(a: Carver, cuts: readonly Cut[], phase: number, colourAt: (across: number, row: number) => number): void {
  const columns = 9;
  const long = cuts.at(-1)![0];
  const rows = cuts.map(([z, left, right]) =>
    Array.from({ length: columns }, (_, i): Vec => {
      const x = left + ((right - left) * i) / (columns - 1);
      return [x, Math.sin(x * 17 + phase + z * 2.4) * 0.034 * Math.sqrt(z / long), -z];
    }),
  );
  for (const side of SIDES) a.sheet(rows, [0, side * 4, -0.3], (row, column) => ({ color: colourAt((column + 0.5) / (columns - 1), row) }), 70);
}

const lengths = (count: number, long: number, left: number, right: number): readonly Cut[] => Array.from({ length: count + 1 }, (_, i): Cut => [0.001 + (long * i) / count, left, right]);

function washedShirt(): Carver {
  const a = new Carver(9207, 0.1);
  const blue = 0x7f9fb5;
  cloth(a, [[0.001, -0.24, 0.24], [0.1, -0.25, 0.25], [0.2, -0.23, 0.23], [0.4, -0.235, 0.235], [0.56, -0.245, 0.245], [0.66, -0.24, 0.24]], 0.4, (across, row) => (row === 4 ? blend(blue, 0, 0.12) : Math.floor(across * 8) % 2 ? blue : blend(blue, 0xffffff, 0.4)));
  for (const side of SIDES) cloth(a, [[0.001, side * 0.24 - 0.02, side * 0.24 + 0.02], [0.08, side * 0.31 - 0.07, side * 0.31 + 0.06], [0.24, side * 0.33 - 0.055, side * 0.33 + 0.06], [0.42, side * 0.34 - 0.045, side * 0.34 + 0.05], [0.48, side * 0.34 - 0.042, side * 0.34 + 0.046]], side, (_, row) => (row === 3 ? LINEN : blue));
  a.box([0.022, 0.012, 0.6], [0, -0.012, -0.34], LINEN, 0.004);
  for (let i = 0; i < 5; i += 1) a.cylinder(0.0065, 0.004, [0, -0.018, -0.1 - i * 0.115], CREAM, 0.001, 10, { turn: [UP, 0, 0] });
  a.box([0.1, 0.01, 0.1], [0.12, -0.03, -0.2], blend(blue, 0, 0.12), 0.004);
  pegs(a, -0.2, 0.2);
  return a;
}

function washedTowel(): Carver {
  const a = new Carver(9208, 0.1);
  cloth(a, lengths(12, 0.84, -0.26, 0.26), 1.3, (_, row) => (row === 8 || row === 10 ? TERRACOTTA : row === 9 ? 0xe0b04a : LINEN));
  along(18, 0.5, (x) => a.tube([[x, Math.sin(x * 17 + 1.3 + 2.02) * 0.034, -0.84], [x * 1.01, Math.sin(x * 17 + 1.3 + 2.1) * 0.034, -0.875]], 0.0028, LINEN, 4));
  pegs(a, -0.23, 0, 0.23);
  return a;
}

function washedTrousers(): Carver {
  const a = new Carver(9209, 0.1);
  const seam = blend(DENIM, 0xe0b04a, 0.6);
  cloth(a, [[0.001, -0.2, 0.2], [0.045, -0.2, 0.2], [0.05, -0.202, 0.202], [0.26, -0.225, 0.225]], 0, (_, row) => (row === 0 ? blend(DENIM, 0, 0.2) : DENIM));
  for (const side of SIDES) {
    cloth(a, [[0.25, side * 0.115 - 0.112, side * 0.115 + 0.112], [0.5, side * 0.12 - 0.098, side * 0.12 + 0.098], [0.8, side * 0.125 - 0.088, side * 0.125 + 0.088], [0.92, side * 0.125 - 0.09, side * 0.125 + 0.09], [0.96, side * 0.125 - 0.092, side * 0.125 + 0.092]], side * 0.8, (across, row) => (row === 3 ? blend(DENIM, 0xffffff, 0.35) : blend(DENIM, 0xffffff, 0.2 * (1 - Math.abs(across * 2 - 1)))));
    a.tube([[side * 0.09, -0.02, -0.055], [side * 0.12, -0.024, -0.1], [side * 0.2, -0.012, -0.12]], 0.0024, seam, 4);
    a.box([0.012, 0.012, 0.055], [side * 0.12, -0.012, -0.026], blend(DENIM, 0, 0.25), 0.003);
  }
  a.cylinder(0.011, 0.006, [0, -0.012, -0.024], BRASS, 0.002, 14, { turn: [UP, 0, 0] });
  pegs(a, -0.17, 0.17);
  return a;
}

function washedSocks(): Carver {
  const a = new Carver(9210, 0.1);
  ([[-0.13, TERRACOTTA, 0.05], [-0.045, TERRACOTTA, -0.04], [0.065, 0xe0b04a, 0.03], [0.15, DENIM, -0.06]] as const).forEach(([x, color, lean]) => a.at([x, 0, 0], [0, lean, 0], () => {
    a.tube([[0, 0, 0.004], [0, 0, -0.06], [0.002, -0.004, -0.13], [0.006, -0.008, -0.175], [0.03, -0.012, -0.21], [0.07, -0.014, -0.222], [0.1, -0.014, -0.224]], 0.026, color, 12);
    a.ball(0.026, [0.1, -0.014, -0.224], blend(color, 0xffffff, 0.4), 2);
    a.ball(0.0285, [0.018, -0.01, -0.196], blend(color, 0xffffff, 0.4), 2);
    for (const z of [-0.02, -0.04]) a.ring(0.0262, 0.003, [0, 0, z], CREAM, 16, 5);
    pegs(a, 0);
  }));
  return a;
}

function festoon(): Carver {
  const a = new Carver(9211, 0.1);
  const [bulbs, half] = [8, 1.2];
  const dropAt = (x: number) => -0.16 * (1 - (((x + half) % 1.2) / 0.6 - 1) ** 2);
  a.tube(Array.from({ length: 33 }, (_, i): Vec => [((i / 32) * 2 - 1) * half, 0, dropAt(((i / 32) * 2 - 1) * half * 0.9999)]), 0.0055, INK, 6);
  along(bulbs, half * 2, (x) => {
    const z = dropAt(x);
    turned(a, [[0.0085, 0.004], [0.0145, -0.004], [0.0145, -0.036], [0.012, -0.04]], [x, 0, z], INK, 12);
    turned(a, [[0.011, -0.038], [0.014, -0.05], [0.026, -0.072], [0.029, -0.09], [0.023, -0.109], [0.01, -0.119], [0, -0.121]], [x, 0, z], 0xffd9a0, 16, LIT);
  });
  for (const x of [-half, 0, half * 0.999]) a.ring(0.014, 0.0035, [x, 0, 0.004], WORN, 12, 5, [UP, 0, 0]);
  return a;
}

export const YARD_PROPS = {
  yard_chair: bistroChair,
  yard_festoon: festoon,
  yard_finial: finial,
  yard_landing: ironLanding,
  yard_table: bistroTable,
  yard_tread: ironTread,
  yard_wash_basket: washBasket,
  yard_washed_shirt: washedShirt,
  yard_washed_socks: washedSocks,
  yard_washed_towel: washedTowel,
  yard_washed_trousers: washedTrousers,
} satisfies Readonly<Record<string, () => Carver>>;
