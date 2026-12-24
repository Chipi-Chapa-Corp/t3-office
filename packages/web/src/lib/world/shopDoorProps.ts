import { Carver } from "./carver.ts";
import { curved, POLISHED, screw } from "./pieces/fittings.ts";
import { blend } from "./sculptor.ts";
import { DOOR, SHOP } from "./shopPlan.ts";

const WHITE = 0xffffff;
const BRASS = 0xc9a053;
const IRON = 0x2b3038;
const CREAM = 0xefe5d2;
const SIDES = [-1, 1] as const;
const UP = Math.PI / 2;
const PAINTED = { paint: true } as const;
const THICK = 0.045;
const GAP = 0.012;

export const LEAF = { w: DOOR.w - DOOR.jamb * 2 - GAP * 2, h: DOOR.leaf - GAP * 2 } as const;
const [LEFT, MIDDLE, RIGHT] = [GAP, GAP + LEAF.w / 2, GAP + LEAF.w];

function bar(a: Carver, x: number, z: number, w: number, h: number, deep = THICK): void {
  a.box([w, deep, h], [x, 0, z], WHITE, 0.006, PAINTED);
}

function frame(a: Carver, stile: number, bottom: number): void {
  for (const x of [LEFT + stile / 2, RIGHT - stile / 2]) bar(a, x, GAP + LEAF.h / 2, stile, LEAF.h);
  bar(a, MIDDLE, GAP + bottom / 2, LEAF.w - stile * 2, bottom);
  bar(a, MIDDLE, GAP + LEAF.h - stile / 2, LEAF.w - stile * 2, stile);
}

function furniture(a: Carver, low: number, tall: number): void {
  const x = RIGHT - 0.065;
  for (const side of SIDES) {
    const out = side * (THICK / 2 + 0.05);
    a.tube([[x, side * 0.02, low], [x, out, low + 0.02], [x, out, low + tall - 0.02], [x, side * 0.02, low + tall]], 0.013, BRASS, 7);
    a.box([0.07, 0.006, tall + 0.08], [x, side * (THICK / 2 + 0.002), low + tall / 2], BRASS, 0.002);
  }
  for (const z of [0.25, LEAF.h / 2, LEAF.h - 0.22]) a.cylinder(0.012, 0.09, [LEFT - 0.004, -THICK / 2, z], BRASS, 0, 6);
}

function openSign(a: Carver, z: number): void {
  const y = -THICK / 2 - 0.012;
  for (const side of SIDES) a.tube([[MIDDLE + side * 0.13, y, z + 0.07], [MIDDLE, y, z + 0.2]], 0.003, IRON, 4);
  a.box([0.34, 0.014, 0.15], [MIDDLE, y, z], CREAM, 0.006);
  a.write("OPEN", 0.075, [MIDDLE, y - 0.009, z], IRON, [0, 0, 0], 0.005);
}

export const SHOP_DOOR_PROPS = {
  door_timber: () => {
    const a = new Carver(601, 0.12);
    frame(a, 0.12, 0.24);
    bar(a, MIDDLE, 0.82, LEAF.w - 0.24, 0.12);
    for (const side of SIDES) {
      const x = MIDDLE + side * (LEAF.w - 0.24) * 0.25;
      a.box([(LEAF.w - 0.24) / 2, 0.02, 0.5], [x, 0, 0.51], WHITE, 0, PAINTED);
      a.box([(LEAF.w - 0.24) / 2 - 0.1, 0.034, 0.4], [x, 0, 0.51], WHITE, 0.012, PAINTED);
    }
    bar(a, MIDDLE, 0.51, 0.08, 0.5);
    a.box([0.24, THICK + 0.012, 0.05], [MIDDLE, 0, 0.82], BRASS, 0.006);
    furniture(a, 0.92, 0.26);
    openSign(a, 1.42);
    return a;
  },
  door_arches: () => {
    const a = new Carver(602, 0.12);
    frame(a, 0.13, 0.42);
    a.box([LEAF.w - 0.4, THICK + 0.014, 0.24], [MIDDLE, 0, 0.23], WHITE, 0.01, PAINTED);
    for (const side of SIDES) bar(a, MIDDLE + side * 0.2, 1.12, 0.03, LEAF.h - 0.55, 0.03);
    for (const z of [0.72, 1.66]) bar(a, MIDDLE, z, LEAF.w - 0.26, 0.03, 0.03);
    furniture(a, 0.86, 0.36);
    openSign(a, 1.36);
    return a;
  },
  door_steel: () => {
    const a = new Carver(603, 0.12);
    frame(a, 0.06, 0.22);
    for (const z of [0.86, 1.4]) bar(a, MIDDLE, z, LEAF.w - 0.12, 0.03, 0.03);
    bar(a, MIDDLE, 1.02, 0.03, LEAF.h - 0.28, 0.03);
    furniture(a, 0.8, 0.5);
    openSign(a, 1.16);
    return a;
  },
  shop_bell: () => {
    const a = new Carver(604, 0);
    a.plate([[-0.03, -0.055], [0.03, -0.055], [0.036, -0.045], [0.036, 0.045], [0.026, 0.058], [0, 0.068], [-0.026, 0.058], [-0.036, 0.045], [-0.036, -0.045]], 0.007, [0, 0, 0.03], BRASS, 0.002, { turn: [-UP, 0, 0] });
    a.closeUp(() => {
      for (const z of [-0.005, 0.068]) screw(a, [0, 0.0075, z], [-UP, 0, 0]);
    });
    a.tube(curved([[0, 0.006, 0.04], [0, 0.05, 0.088], [0, 0.115, 0.09], [0, 0.158, 0.045], [0, 0.15, -0.01], [0, 0.122, -0.022], [0, 0.112, 0.004], [0, 0.126, 0.018]], 4), 0.0052, BRASS, 7);
    a.at([0, 0.135, -0.034], [0.12, 0, 0], () => {
      a.ring(0.0105, 0.0028, [0, 0, 0.004], BRASS, 12, 5, [0, UP, 0]);
      a.lathe([[0, 0], [0.012, -0.002], [0.017, -0.008], [0.03, -0.014], [0.038, -0.03], [0.041, -0.055], [0.05, -0.074], [0.063, -0.086], [0.064, -0.091], [0.058, -0.09], [0.044, -0.07], [0.034, -0.05], [0.03, -0.03], [0, -0.022]], [0, 0, 0], BRASS, 26, { ...POLISHED, smooth: 60 });
      a.closeUp(() => {
        for (const z of [-0.0335, -0.0785]) a.ring(z < -0.05 ? 0.0555 : 0.0392, 0.0016, [0, 0, z], blend(BRASS, IRON, 0.25), 24, 4);
      });
      a.tube([[0, 0, -0.026], [0.004, 0, -0.088]], 0.0026, IRON, 5);
      a.ball(0.0115, [0.0045, 0, -0.094], IRON, 2);
      a.tube([[0.0045, 0, -0.1], [0.0055, 0, -0.128]], 0.0016, 0xb8473c, 4);
      a.box([0.022, 0.0035, 0.03], [0.006, 0, -0.142], 0xb8473c, 0.001);
    });
    return a;
  },
} satisfies Readonly<Record<string, () => Carver>>;

export const PANE = { x: MIDDLE, w: LEAF.w - 0.08, y0: SHOP.floor + 0.2, y1: LEAF.h - 0.05 } as const;
