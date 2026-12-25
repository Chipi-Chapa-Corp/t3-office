import { Carver } from "../carver.ts";
import { PAINT } from "../paints.ts";
import type { Vec } from "../sculptor.ts";
import { spot } from "../vehicles/bodyPlan.ts";
import { TWO_WHEELERS } from "../vehicles/catalog.ts";
import { carveCargoBike } from "../vehicles/twoWheelers.ts";

const { cream, sky, amber, oak, walnut, red, white, ink, navy, teal, stone } = PAINT;
const SIDES = [-1, 1] as const;
const QUARTER_TURN = Math.PI / 2;
const [KRAFT, TAPE, SEAM] = [0xc79a63, 0xe3c795, 0x8f6a3f];
const [STEEL, IRON, RUBBER] = [0xb4bac2, 0x3b3f47, 0x2c2d33];
const MILK = 0xf8f4ea;
const [PLANKS, PLANK, HEIGHT, HOLE] = [8, 0.4, 2.2, 0.32];
const PEEPHOLES: ReadonlyMap<number, number> = new Map([[2, 1.52], [5, 0.98]]);

function siteHoarding(): Carver {
  const a = new Carver(71, 0.9);
  for (let i = 0; i < PLANKS; i += 1) {
    const x = (i - (PLANKS - 1) / 2) * PLANK;
    const eye = PEEPHOLES.get(i);
    const boards = eye ? [[0, eye - HOLE / 2], [eye + HOLE / 2, HEIGHT]] as const : [[0, HEIGHT]] as const;
    for (const [low, high] of boards) a.box([PLANK, 0.05, high - low], [x, 0, (low + high) / 2], i % 2 ? sky : cream);
    if (eye) a.ring(HOLE / 2 + 0.02, 0.035, [x, 0, eye], amber, 10, 4, [Math.PI / 2, 0, 0]);
  }
  a.box([PLANKS * PLANK, 0.1, 0.09], [0, 0, HEIGHT], oak);
  for (const x of [-1.2, 1.2]) a.box([0.09, 0.5, 0.04], [x, -0.27, 0.02], oak);
  return a;
}

function wheel(a: Carver, at: Vec, radius: number, tyre: number, spokes: number): void {
  a.ring(radius - tyre, tyre, at, RUBBER, 24, 8, [0, QUARTER_TURN, 0]);
  a.ring(radius - tyre * 2, 0.009, at, STEEL, 24, 6, [0, QUARTER_TURN, 0]);
  a.tube([[at[0] - 0.045, at[1], at[2]], [at[0] + 0.045, at[1], at[2]]], 0.022, STEEL, 8);
  for (let i = 0; i < spokes; i += 1) {
    const turn = (Math.PI * 2 * i) / spokes;
    const lean = i % 2 ? 0.03 : -0.03;
    a.tube([[at[0] + lean, at[1], at[2]], [at[0], at[1] + Math.cos(turn) * (radius - tyre * 2), at[2] + Math.sin(turn) * (radius - tyre * 2)]], 0.003, STEEL, 3);
  }
}

function parkedCargoBike(): Carver {
  const a = new Carver(72, 0.5);
  const { wheels: { radius, front, rear }, pedals: { crank: [ahead, up] } } = TWO_WHEELERS.cargo_father;
  carveCargoBike(a, false);
  for (const { at } of [front, rear]) {
    wheel(a, spot(at, 0, radius), radius, 0.026, 16);
    a.ring(radius + 0.03, 0.012, spot(at, 0, radius), STEEL, 14, 5, [0, QUARTER_TURN, 0], Math.PI);
  }
  a.ring(0.085, 0.007, spot(ahead, 0.05, up), STEEL, 18, 5, [0, QUARTER_TURN, 0]);
  for (const s of SIDES) {
    a.tube([spot(ahead, s * 0.06, up), spot(ahead + s * 0.12, s * 0.075, up + s * 0.12)], 0.01, STEEL, 6);
    a.box([0.09, 0.07, 0.022], spot(ahead + s * 0.12, s * 0.125, up + s * 0.12), RUBBER, 0.006);
    a.tube([spot(0.1, s * 0.12, 0.26), spot(0.02, s * 0.24, 0.012)], 0.013, STEEL, 6);
  }
  a.tube([spot(rear.at + 0.1, 0.06, 0.52), spot(rear.at - 0.02, 0.09, 0.44), spot(rear.at + 0.1, 0.06, 0.36)], 0.011, teal, 6);
  a.box([0.05, 0.035, 0.07], spot(rear.at + 0.11, 0.07, 0.44), ink, 0.01);
  return a;
}

function carton(a: Carver, [w, d, h]: Vec, at: Vec, turn: number): void {
  a.at(at, [0, 0, turn], () => {
    a.box([w, d, h], [0, 0, h / 2], KRAFT, 0.012);
    a.box([w * 0.96, 0.006, 0.004], [0, 0, h], SEAM);
    a.box([0.055, d * 0.98, 0.003], [0, 0, h + 0.002], TAPE);
    for (const s of SIDES) a.box([0.055, 0.003, h * 0.34], [0, s * (d / 2 + 0.001), h * 0.82], TAPE);
    a.box([w * 0.36, 0.003, h * 0.34], [w * 0.24, -d / 2 - 0.002, h * 0.46], white);
    for (const [i, share] of [0.24, 0.18, 0.26].entries()) a.box([w * share, 0.002, 0.007], [w * 0.24, -d / 2 - 0.004, h * (0.55 - i * 0.075)], ink);
    for (const x of [-0.34, -0.26]) a.box([0.012, 0.002, 0.05], [w * x, -d / 2 - 0.002, h * 0.24], SEAM);
    for (const x of [-0.34, -0.26]) a.plate([[-0.022, 0], [0.022, 0], [0, 0.03]], 0.002, [w * x, -d / 2 - 0.001, h * 0.24 + 0.024], SEAM, 0, { turn: [QUARTER_TURN, 0, 0] });
  });
}

function parcelDelivery(): Carver {
  const a = new Carver(73, 0.6);
  for (const s of SIDES) {
    a.tube([[s * 0.19, 0.2, 0.05], [s * 0.19, 0.23, 0.95], [s * 0.18, 0.3, 1.16], [s * 0.13, 0.36, 1.22]], 0.016, red, 8, { smooth: 60 });
    a.tube([[s * 0.13, 0.36, 1.22], [s * 0.03, 0.375, 1.235]], 0.021, RUBBER, 8);
    wheel(a, [s * 0.27, 0.3, 0.125], 0.125, 0.026, 0);
    a.at([s * 0.27, 0.3, 0.125], [0, QUARTER_TURN, 0], () => a.cylinder(0.075, 0.03, [0, 0, -0.015], amber, 0.006, 14));
    a.tube([[s * 0.19, 0.21, 0.32], [s * 0.21, 0.3, 0.125]], 0.011, red, 6);
  }
  a.tube([[-0.29, 0.3, 0.125], [0.29, 0.3, 0.125]], 0.011, STEEL, 8);
  for (const z of [0.3, 0.6, 0.9]) a.box([0.38, 0.012, 0.035], [0, 0.222, z], red, 0.004);
  a.box([0.46, 0.3, 0.012], [0, 0.05, 0.018], STEEL, 0.003);
  carton(a, [0.5, 0.36, 0.32], [0, 0.02, 0.026], 0);
  carton(a, [0.42, 0.33, 0.24], [0.02, 0.035, 0.348], 0.06);
  carton(a, [0.3, 0.24, 0.17], [-0.05, 0.06, 0.59], -0.14);
  carton(a, [0.4, 0.34, 0.28], [0.62, -0.02, 0], 0.32);
  a.at([0.62, -0.02, 0.286], [0, 0, 0.5], () => {
    a.box([0.17, 0.24, 0.012], [0, 0, 0.006], walnut, 0.003);
    a.box([0.15, 0.2, 0.004], [0, -0.008, 0.014], white);
    for (const y of [0.05, 0.02, -0.01, -0.04]) a.box([0.11, 0.004, 0.002], [0, y, 0.017], ink);
    a.box([0.06, 0.02, 0.012], [0, 0.1, 0.02], STEEL, 0.003);
    a.tube([[0.055, -0.07, 0.022], [0.02, 0.05, 0.022]], 0.004, navy, 6);
  });
  return a;
}

function milkCrate(a: Carver, at: Vec, turn: number, color: number, isMissing: (bottle: number) => boolean): void {
  const [w, d, h] = [0.44, 0.33, 0.26];
  a.at(at, [0, 0, turn], () => {
    a.box([w, d, 0.014], [0, 0, 0.012], color, 0.003);
    for (const x of SIDES) {
      for (const y of SIDES) a.box([0.03, 0.03, h], [x * (w / 2 - 0.012), y * (d / 2 - 0.012), h / 2], color, 0.006);
      for (const [z, tall] of [[0.05, 0.05], [0.13, 0.03]] as const) a.box([0.012, d - 0.03, tall], [x * (w / 2 - 0.006), 0, z], color, 0.003);
      a.box([0.012, 0.09, 0.05], [x * (w / 2 - 0.006), 0.105, h - 0.028], color, 0.003);
      a.box([0.012, 0.09, 0.05], [x * (w / 2 - 0.006), -0.105, h - 0.028], color, 0.003);
      a.box([0.014, d - 0.03, 0.014], [x * (w / 2 - 0.006), 0, h - 0.007], color, 0.004);
      for (const z of [0.05, 0.14, h - 0.022]) a.box([w - 0.03, 0.012, 0.044], [0, x * (d / 2 - 0.006), z], color, 0.003);
    }
    for (let i = 0; i < 12; i += 1) {
      if (isMissing(i)) continue;
      milkBottle(a, [((i % 4) - 1.5) * 0.1, (Math.floor(i / 4) - 1) * 0.095, 0.02], i % 5 === 0 ? red : i % 3 === 0 ? sky : STEEL);
    }
  });
}

function milkBottle(a: Carver, [x, y, z]: Vec, cap: number): void {
  a.lathe([[0, 0], [0.034, 0], [0.038, 0.012], [0.038, 0.14], [0.03, 0.175], [0.019, 0.2], [0.019, 0.222], [0.022, 0.228]], [x, y, z], MILK, 12, { smooth: 60 });
  a.lathe([[0.024, 0], [0.024, 0.012], [0.019, 0.019], [0, 0.019]], [x, y, z + 0.225], cap, 12, { smooth: 40 });
}

function milkRound(): Carver {
  const a = new Carver(74, 0.5);
  milkCrate(a, [0, 0, 0], 0.05, teal, () => true);
  milkCrate(a, [0.015, 0.01, 0.262], -0.04, navy, (i) => i === 6 || i === 11);
  milkBottle(a, [0.33, -0.05, 0], STEEL);
  milkBottle(a, [0.4, 0.04, 0], red);
  a.box([0.075, 0.003, 0.1], [0.33, -0.095, 0.09], white, 0, { turn: [0.1, 0, 0.12] });
  for (const z of [0.12, 0.1, 0.08]) a.box([0.045, 0.002, 0.005], [0.33, -0.1, z], navy, 0, { turn: [0.1, 0, 0.12] });
  return a;
}

function paintTin(a: Carver, at: Vec, color: number): void {
  a.at(at, [0, 0, 0], () => {
    a.lathe([[0, 0], [0.083, 0], [0.086, 0.006], [0.082, 0.012], [0.082, 0.168], [0.087, 0.174], [0.087, 0.182], [0.072, 0.182], [0.072, 0.15], [0, 0.15]], [0, 0, 0], STEEL, 20, { smooth: 30 });
    a.lathe([[0.0835, 0.04], [0.0835, 0.14]], [0, 0, 0], cream, 20);
    a.lathe([[0.0845, 0.07], [0.0845, 0.11]], [0, 0, 0], color, 20);
    a.cylinder(0.071, 0.002, [0, 0, 0.156], color, 0, 20);
    a.box([0.018, 0.005, 0.1], [0.03, -0.0855, 0.13], color, 0.002);
    for (const s of SIDES) a.ball(0.009, [s * 0.086, 0, 0.15], IRON, 1);
    a.tube([[-0.088, 0, 0.15], [-0.075, 0.06, 0.09], [0, 0.098, 0.055], [0.075, 0.06, 0.09], [0.088, 0, 0.15]], 0.0025, IRON, 5);
  });
}

function paintersLadder(): Carver {
  const a = new Carver(75, 0.6);
  const [high, foot, rise] = [1.62, 0.5, 5];
  const lean = (z: number) => -foot * (1 - z / high);
  a.plate([[-0.62, -0.78], [0.5, -0.84], [0.68, -0.2], [0.6, 0.62], [-0.2, 0.7], [-0.7, 0.42]], 0.006, [0, 0, 0], cream, 0.002);
  for (const [x, y, r] of [[-0.4, -0.62, 0.035], [-0.33, -0.55, 0.018], [0.42, 0.3, 0.028], [0.36, -0.7, 0.02]] as const) a.cylinder(r, 0.002, [x, y, 0.006], teal, 0, 10);
  for (const s of SIDES) {
    a.at([s * 0.24, lean(high / 2), high / 2], [-Math.atan2(foot, high), 0, 0], () => a.box([0.03, 0.075, high * 1.045], [0, 0, 0], oak, 0.006));
    a.at([s * 0.2, foot * 0.42, high / 2 - 0.03], [Math.atan2(foot * 0.84, high), 0, 0], () => a.box([0.028, 0.045, high], [0, 0, 0], walnut, 0.005));
    a.cylinder(0.014, 0.008, [s * 0.256, -0.01, high - 0.06], STEEL, 0.002, 10, { turn: [0, QUARTER_TURN * s, 0] });
    a.tube([[s * 0.2, lean(0.62), 0.62], [s * 0.2, -0.04, 0.55], [s * 0.2, foot * 0.5, 0.62]], 0.004, cream, 5);
  }
  for (let step = 1; step <= rise; step += 1) {
    const z = (high * step) / (rise + 1);
    a.box([0.47, 0.095, 0.024], [0, lean(z), z], oak, 0.005);
    a.box([0.4, 0.05, 0.002], [0, lean(z) - 0.01, z + 0.0125], step < 3 ? cream : walnut);
  }
  for (const z of [0.4, 1.05]) a.box([0.38, 0.018, 0.035], [0, foot * 0.84 * (1 - z / high) + 0.005, z], walnut, 0.004);
  a.box([0.52, 0.3, 0.026], [0, 0.03, high + 0.013], oak, 0.006);
  paintTin(a, [-0.12, 0.03, high + 0.026], teal);
  a.at([0.12, -0.02, high + 0.04], [0, QUARTER_TURN, 0.5], () => {
    a.lathe([[0, -0.1], [0.012, -0.1], [0.014, -0.05], [0.008, 0.02], [0.016, 0.05]], [0, 0, 0], walnut, 8, { smooth: 60 });
    a.box([0.014, 0.055, 0.04], [0, 0, 0.068], STEEL, 0.003);
    a.box([0.012, 0.052, 0.05], [0, 0, 0.112], 0xd8b98a, 0.004);
    a.box([0.014, 0.053, 0.024], [0, 0, 0.142], teal, 0.004);
  });
  paintTin(a, [0.42, -0.36, 0.006], red);
  a.at([-0.5, -0.24, 0.006], [0, 0, 0.5], () => {
    for (const s of SIDES) a.at([0, 0, 0.2], [s * 0.24, 0, 0], () => a.box([0.36, 0.014, 0.42], [0, 0, 0], amber, 0.004));
    a.at([0, -0.062, 0.2], [0.24, 0, 0], () => {
      for (const [word, z] of [["WET", 0.05], ["PAINT", -0.07]] as const) a.write(word, 0.075, [0, 0, z], ink, [0, 0, 0], 0.007);
    });
  });
  return a;
}

function manholeCover(): Carver {
  const a = new Carver(76, 0);
  a.cylinder(0.36, 0.006, [0, 0, 0], stone, 0.002, 28);
  a.cylinder(0.31, 0.01, [0, 0, 0], IRON, 0.002, 28);
  for (const radius of [0.29, 0.2, 0.1]) a.ring(radius, 0.006, [0, 0, 0.011], 0x565b64, 28, 4);
  for (let i = 0; i < 16; i += 1) {
    const turn = (Math.PI * i) / 8;
    a.box([0.05, 0.014, 0.006], [Math.cos(turn) * 0.245, Math.sin(turn) * 0.245, 0.012], 0x565b64, 0.002, { turn: [0, 0, turn] });
    if (i % 2) a.box([0.05, 0.014, 0.006], [Math.cos(turn) * 0.15, Math.sin(turn) * 0.15, 0.012], 0x565b64, 0.002, { turn: [0, 0, turn] });
  }
  for (const s of SIDES) a.box([0.05, 0.02, 0.004], [s * 0.045, 0, 0.0115], RUBBER);
  return a;
}

export const MILE_PROPS = {
  site_hoarding: siteHoarding,
  parked_cargo_bike: parkedCargoBike,
  parcel_delivery: parcelDelivery,
  milk_round: milkRound,
  painters_ladder: paintersLadder,
  manhole_cover: manholeCover,
};
