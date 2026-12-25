import { BodyForm, oval } from "../bodyForm.ts";
import { Carver } from "../carver.ts";
import { LACQUER_CODE, type Vec } from "../sculptor.ts";
import { BRASS, LIT, SIDES, TAU, turned, UP } from "../shopJoinery.ts";
import { flame } from "./flames.ts";

const [WAX, DRIP, MELT, COAT, HEM, PLATE, EDGE, BOOT, STRAP, GUN, STOCK, SOUL, FIRE, CORE] = [0xeadfc2, 0xf3ead2, 0xd9b77a, 0x54432f, 0x3c2f22, 0x5c6470, 0x8e98a5, 0x211d1c, 0x2e211a, 0x353a42, 0x6b4128, 0x1bb3a6, 0xf07a18, 0xffd58a] as const;

function lowerBody(a: Carver): void {
  for (const side of SIDES) {
    const [x, y] = [side * 0.062, side > 0 ? -0.022 : 0.024];
    new BodyForm([[[side * 0.045, 0.004, 0.36], 0, 0], [[side * 0.048, 0.004, 0.345], 0.043, 0.046], [[x * 0.95, y * 0.6, 0.235], 0.035, 0.038], [[x, y, 0.16], 0.029, 0.032], [[x, y, 0.15], 0, 0]]).draw(a, 10, 2, { color: HEM });
    new BodyForm([[[x, y, 0.19], 0, 0], [[x, y, 0.186], 0.036, 0.039], [[x, y, 0.165], 0.0365, 0.0395], [[x, y, 0.1], 0.029, 0.031], [[x, y - 0.006, 0.066], 0.031, 0.032, 0.042], [[x, y - 0.012, 0.048], 0.034, 0.034, 0.064], [[x, y - 0.012, 0.043], 0, 0]]).draw(a, 12, 2, { color: BOOT, code: LACQUER_CODE });
    for (const z of [0.108, 0.142]) a.ring(0.0345 + (z - 0.1) * 0.05, 0.0042, [x, y, z], STRAP, 14, 4);
    a.ball(0.028, [x, y - 0.022, 0.215], PLATE, 2, { stretch: [1, 0.72, 1.15], code: LACQUER_CODE });
  }
}

function coat(a: Carver): void {
  const rows = [[0.372, 0.088, 0.066], [0.33, 0.098, 0.078], [0.26, 0.118, 0.1], [0.195, 0.134, 0.118]] as const;
  const [sides, gap] = [26, 0.62];
  const at = (z: number, wide: number, deep: number, i: number, out: number): Vec => {
    const angle = -UP + gap / 2 + (i / sides) * (TAU - gap);
    const pleat = 1 + Math.sin(i * 1.55) * 0.035 * ((0.38 - z) / 0.18);
    return [Math.cos(angle) * (wide * pleat + out), Math.sin(angle) * (deep * pleat + out), z];
  };
  a.sheet([...rows.map(([z, wide, deep]) => Array.from({ length: sides + 1 }, (_, i) => at(z, wide, deep, i, 0))), ...rows.toReversed().map(([z, wide, deep]) => Array.from({ length: sides + 1 }, (_, i) => at(z + 0.001, wide, deep, i, -0.007)))], [0, 0, 0.3], (row, column) => ({ color: row > 2 || column === 0 || column === sides - 1 ? HEM : COAT }), 60);
  a.mirrored(() => {
    const torso = new BodyForm([[[0, 0.004, 0.345], 0, 0], [[0, 0.004, 0.35], 0.084, 0.06, 0.062], [[0, 0.003, 0.4], 0.082, 0.058, 0.06], [[0, 0, 0.48], 0.1, 0.066, 0.07], [[0, 0.002, 0.545], 0.098, 0.058, 0.06], [[0, 0.004, 0.585], 0.056, 0.042, 0.042], [[0, 0.004, 0.6], 0, 0]]);
    torso.draw(a, 18, 2, { color: COAT });
    torso.pad(a, 3.15, 0, oval(14, 0.85, 0.125, (turn) => 1 / Math.max(Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))) ** 0.5), 0.0145, { color: PLATE, code: LACQUER_CODE }, 0.003, [0.5, 0.88]);
    a.ball(0.0125, [0, -0.0855, 0.497], SOUL, 2, { stretch: [1, 0.5, 1.25], ...LIT });
  });
  a.lathe([[0.0855, 0.366], [0.0905, 0.369], [0.0905, 0.389], [0.0855, 0.392]], [0, 0.002, 0], STRAP, 22, { smooth: 30, isOpen: true, stretch: [1, 0.76, 1] });
  a.box([0.034, 0.012, 0.03], [0, -0.0715, 0.3795], BRASS, 0.004, { code: LACQUER_CODE });
  a.box([0.02, 0.01, 0.017], [0, -0.0755, 0.3795], STRAP, 0.002);
  for (const [x, y, turn] of [[-0.066, -0.05, -0.65], [0.066, -0.05, 0.65], [0.09, 0.012, 1.6]] as const) {
    a.at([x, y, 0.368], [0, 0, turn], () => {
      a.box([0.036, 0.022, 0.042], [0, -0.006, 0], STRAP, 0.006);
      a.box([0.039, 0.025, 0.014], [0, -0.0065, 0.0155], 0x48352a, 0.004);
      a.ball(0.0032, [0, -0.0195, 0.0115], BRASS, 1);
    });
  }
}

function arms(a: Carver): void {
  a.at([0.012, -0.128, 0.462], [0, -0.5, 0], () => {
    a.box([0.092, 0.03, 0.044], [-0.005, 0, 0], GUN, 0.006, { code: LACQUER_CODE });
    a.plate([[-0.05, 0.014], [-0.05, -0.012], [-0.088, -0.02], [-0.15, -0.046], [-0.156, -0.004], [-0.1, 0.012]], 0.024, [0, 0.012, 0], STOCK, 0.005, { turn: [UP, 0, 0] });
    a.cylinder(0.0095, 0.17, [0.038, 0, 0.007], GUN, 0.002, 10, { turn: [0, UP, 0], code: LACQUER_CODE });
    a.cylinder(0.0145, 0.03, [0.186, 0, 0.007], 0x23262c, 0.003, 10, { turn: [0, UP, 0] });
    a.box([0.088, 0.027, 0.022], [0.084, 0, -0.011], STOCK, 0.006);
    a.cylinder(0.0145, 0.036, [0.008, 0, -0.062], SOUL, 0.004, 10, LIT);
    for (const z of [-0.064, -0.03]) a.cylinder(0.0165, 0.007, [0.008, 0, z], GUN, 0.002, 10);
    a.box([0.014, 0.018, 0.034], [-0.036, 0, -0.034], STOCK, 0.004, { turn: [0, 0.3, 0] });
    a.box([0.007, 0.008, 0.012], [0.12, 0, 0.0205], GUN, 0.001);
    a.box([0.012, 0.012, 0.01], [-0.034, 0, 0.0265], BRASS, 0.002);
  });
  const along = (x: number, z: number): Vec => [0.012 + x * 0.8776 - z * 0.4794, -0.128, 0.462 + x * 0.4794 + z * 0.8776];
  for (const [side, elbow, hand] of [[-1, [-0.142, -0.045, 0.415], along(-0.038, -0.034)], [1, [0.146, -0.062, 0.432], along(0.085, -0.021)]] as const) {
    const wrist: Vec = [hand[0] + (elbow[0] - hand[0]) * 0.24, hand[1] + (elbow[1] - hand[1]) * 0.24, hand[2] + (elbow[2] - hand[2]) * 0.24 - 0.002];
    new BodyForm([[[side * 0.07, 0, 0.56], 0, 0], [[side * 0.098, 0, 0.545], 0.035, 0.037], [[side * 0.128, -0.014, 0.48], 0.031, 0.032], [elbow as Vec, 0.029, 0.029], [wrist, 0.0245, 0.0245], [hand, 0, 0]], [0, 1, 0]).draw(a, 10, 2, (row) => ({ color: row > 5 ? HEM : COAT }));
    new BodyForm([[wrist, 0, 0], [[(wrist[0] * 2 + hand[0]) / 3, (wrist[1] * 2 + hand[1]) / 3, (wrist[2] * 2 + hand[2]) / 3], 0.0175, 0.018], [hand, 0.0235, 0.0215], [[hand[0] - side * 0.016, hand[1] - 0.012, hand[2] + 0.004], 0.018, 0.017], [[hand[0] - side * 0.022, hand[1] - 0.016, hand[2] + 0.006], 0, 0]], [0, 0, 1]).draw(a, 10, 1, { color: BOOT });
    a.at([side * 0.106, 0, 0.557], [0, side * 0.55, 0], () => {
      for (const [i, radius] of [0.053, 0.046, 0.036].entries()) a.lathe([[radius, -0.026 + i * 0.013], [radius * 1.02, -0.02 + i * 0.013], [radius * 0.86, 0.001 + i * 0.012], [radius * 0.45, 0.012 + i * 0.012], [0, 0.015 + i * 0.012]], [0, 0, 0], i % 2 ? EDGE : PLATE, 14, { smooth: 50, isOpen: true, code: LACQUER_CODE });
      a.ball(0.0065, [0, 0, 0.041], BRASS, 1);
    });
  }
}

function candle(a: Carver): void {
  turned(a, [[0.05, 0.574], [0.066, 0.582], [0.07, 0.598], [0.066, 0.613], [0.056, 0.617], [0.054, 0.606]], [0, 0.002, 0], PLATE, 20, { smooth: 40, code: LACQUER_CODE });
  a.ring(0.068, 0.0042, [0, 0.002, 0.6145], BRASS, 20, 5);
  const sides = 18;
  const melt = Array.from({ length: sides }, (_, i) => Math.sin(i * 0.95 + 0.4) * 0.007 + Math.sin(i * 2.2) * 0.004);
  const ring = (z: number, radius: number, share: number): Vec[] => melt.map((sag, i) => [Math.cos((i / sides) * TAU) * radius, 0.002 + Math.sin((i / sides) * TAU) * radius, z + sag * share]);
  a.loft([ring(0.598, 0.0535, 0), ring(0.65, 0.052, 0), ring(0.7, 0.0505, 0.3), ring(0.752, 0.049, 1), ring(0.76, 0.0445, 1), ring(0.754, 0.034, 0.8), [[0, 0.002, 0.742]]], [0, 0.002, 0.68], (row) => ({ color: row > 3 ? MELT : row === 3 ? DRIP : WAX }), 60);
  for (const [angle, long, wide] of [[0.35, 0.07, 0.0088], [1.25, 0.042, 0.0074], [2.1, 0.083, 0.0095], [3.05, 0.05, 0.0078], [3.75, 0.066, 0.008], [5.68, 0.048, 0.0076]] as const) {
    const at = (z: number, out: number): Vec => [Math.cos(angle) * (0.0495 + out), 0.002 + Math.sin(angle) * (0.0495 + out), z];
    new BodyForm([[at(0.757, -0.01), 0, 0], [at(0.75, 0), wide * 1.15, 0.0065], [at(0.75 - long * 0.55, 0.0008), wide * 0.72, 0.0052], [at(0.75 - long * 0.9, 0.0016), wide * 1.02, 0.0068], [at(0.75 - long, 0.0012), 0, 0]], [-Math.sin(angle), Math.cos(angle), 0]).draw(a, 7, 1, { color: DRIP });
  }
  for (const side of SIDES) {
    a.at([side * 0.0215, -0.0475, 0.689], [0, side * -0.22, side * 0.42], () => {
      a.ball(0.0128, [0, 0.0025, 0], 0x2b1c10, 2, { stretch: [1.15, 0.5, 0.72] });
      a.ball(0.0092, [0, -0.0012, 0], SOUL, 2, { stretch: [1.15, 0.5, 0.6], ...LIT });
    });
  }
  a.at([0, 0.002, 0], [0, 0, 0], () => {
    const guard = Array.from({ length: 11 }, (_, i): Vec => [Math.sin(((i / 10) * 2 - 1) * 1.25) * 0.0545, -Math.cos(((i / 10) * 2 - 1) * 1.25) * 0.0545, 0.654]);
    const rim = (z: number, out: number) => guard.map(([x, y]): Vec => [x * (1 + out), y * (1 + out), z + (z > 0.65 ? Math.abs(x) * -0.12 : 0)]);
    a.sheet([rim(0.612, 0.09), rim(0.64, 0.11), rim(0.667, 0.07), rim(0.6675, 0)], [0, 0.03, 0.64], () => ({ color: PLATE, code: LACQUER_CODE }), 50);
    for (const x of [-0.02, -0.007, 0.007, 0.02]) a.box([0.0052, 0.006, 0.02], [x, -Math.sqrt(0.0598 ** 2 - x * x), 0.637], 0x14161a, 0.0015);
  });
  a.tube([[0, 0.002, 0.738], [0.002, 0.002, 0.762], [0.006, 0.001, 0.776]], 0.0034, 0x1c1512, 5);
  flame(a, [0.003, 0.002, 0.758], 0.0245, 0.098, 1.8, FIRE, 10);
  flame(a, [0.003, -0.014, 0.766], 0.0125, 0.052, 1.2, CORE);
}

function trooper(): Carver {
  const a = new Carver(904, 0.1);
  turned(a, [[0.225, 0], [0.225, 0.02], [0.214, 0.03], [0.202, 0.03], [0.198, 0.04], [0.188, 0.044], [0, 0.044]], [0, 0, 0], 0x343b45, 28, { smooth: 25 });
  a.ring(0.2135, 0.0042, [0, 0, 0.0325], BRASS, 28, 4);
  lowerBody(a);
  coat(a);
  arms(a);
  candle(a);
  return a;
}

export const TROOPER = { deadlock_trooper: trooper } as const;
