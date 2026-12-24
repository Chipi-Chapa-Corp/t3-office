import { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { any, BRASS, CREAM, disc, IRON, LIT, OAK, SIDES, STEEL, UP, WALNUT } from "../shopJoinery.ts";
import { CELLAR_WARES } from "./cellarWares.ts";
import { LEVER_PROPS } from "./leverProps.ts";

const COPPER = 0xb8704a;
const ENAMEL = 0xe9e6dc;
const NAVY = 0x33476b;
const GREY = 0x9ba4a6;
const TANK = 0xb5483c;
const RUBBER = 0x24272c;
const WARM = 0xffe6bd;

function pipe(a: Carver, path: readonly Vec[], radius: number, color: number): void {
  a.tube(path, radius, color, 9, { smooth: 60 });
  for (const at of path.slice(1, -1)) a.ball(radius * 1.32, at, blend(color, 0, 0.16), 2);
}

function gauge(a: Carver, at: Vec, radius: number, needle: number): void {
  a.at(at, [UP, 0, 0], () => {
    a.cylinder(radius, 0.05, [0, 0, 0], BRASS, 0.008, 18);
    a.cylinder(radius * 0.84, 0.004, [0, 0, 0.05], 0xfffbf0, 0, 18);
    a.box([radius * 0.09, radius * 0.7, 0.004], [Math.sin(needle) * radius * 0.28, Math.cos(needle) * radius * 0.28, 0.057], 0xb8312c, 0, { turn: [0, 0, -needle] });
    a.cylinder(radius * 0.11, 0.01, [0, 0, 0.054], IRON, 0, 8);
  });
}

function wheel(a: Carver, at: Vec, turn: Vec, radius: number, color: number): void {
  a.at(at, turn, () => {
    a.cylinder(radius * 0.17, 0.09, [0, 0, -0.05], IRON, 0, 8);
    a.ring(radius, radius * 0.15, [0, 0, 0.03], color, 16, 6);
    for (let i = 0; i < 3; i += 1) a.box([radius * 2, radius * 0.18, radius * 0.14], [0, 0, 0.03], color, 0, { turn: [0, 0, (i * Math.PI) / 3] });
  });
}

function drum(a: Carver, x: number, door: number, isWasher: boolean): void {
  a.box([0.62, 0.6, 0.86], [x, 0, 0.45], ENAMEL, 0.022);
  a.box([0.6, 0.012, 0.13], [x, -0.301, 0.8], 0xd2d4d0, 0.004);
  a.cylinder(0.036, 0.03, [x + 0.2, -0.3, 0.8], IRON, 0.006, 14, { turn: [UP, 0, 0] });
  a.box([0.13, 0.006, 0.05], [x - 0.02, -0.31, 0.8], 0x9fe0c4, 0, LIT);
  for (let i = 0; i < 3; i += 1) a.cylinder(0.012, 0.014, [x - 0.24 + i * 0.045, -0.306, 0.8], i === 0 ? 0xd9534a : GREY, 0, 8, { turn: [UP, 0, 0] });
  a.ring(0.2, 0.03, [x, -0.305, 0.44], isWasher ? STEEL : 0xc8ccc8, 24, 8, [UP, 0, 0]);
  a.cylinder(0.18, 0.012, [x, -0.298, 0.44], door, 0, 24, { turn: [UP, 0, 0] });
  if (isWasher) for (let i = 0; i < 9; i += 1) a.ball(0.05 + a.random() * 0.025, [x + (a.random() - 0.5) * 0.22, -0.3, 0.35 + a.random() * 0.12], any(a, [0xd9a7a0, 0x8fb0ba, 0xe9e0cd, 0xe0c27a]), 2, { stretch: [1.3, 0.35, 0.8] });
  a.box([0.05, 0.03, 0.09], [x + 0.21, -0.32, 0.44], GREY, 0.008);
  a.box([0.6, 0.5, 0.05], [x, 0.02, 0.025], RUBBER);
}

function neonTube(isLit: boolean): Carver {
  const a = new Carver(961, 0);
  a.box([1.4, 0.13, 0.055], [0, 0, -0.2], 0xdde0dc, 0.012);
  for (const y of SIDES) a.cylinder(0.018, 1.28, [-0.64, y * 0.035, -0.245], isLit ? WARM : 0xb9bcb8, 0, 8, { glow: isLit, turn: [0, UP, 0] });
  for (const x of SIDES) {
    a.box([0.03, 0.12, 0.05], [x * 0.66, 0, -0.24], 0xc4c8c6, 0.006);
    a.tube([[x * 0.5, 0, -0.17], [x * 0.5, 0, 0]], 0.006, IRON, 4);
  }
  return a;
}

export const CELLAR_ROOM_PROPS = {
  boiler: () => {
    const a = new Carver(950, 0.45);
    a.cylinder(0.52, 0.09, [0, 0, 0], IRON, 0.02, 24);
    a.lathe([[0.46, 0.09], [0.48, 0.14], [0.48, 1.42], [0.44, 1.56], [0.28, 1.68], [0.14, 1.71], [0.14, 1.78]], [0, 0, 0], NAVY, 28, { smooth: 60 });
    for (const z of [0.2, 0.86, 1.4]) a.lathe([[0.483, z], [0.497, z + 0.008], [0.497, z + 0.052], [0.483, z + 0.06]], [0, 0, 0], BRASS, 28, { isOpen: true });
    for (let i = 0; i < 14; i += 1) { const t = (i / 14) * Math.PI * 2; a.ball(0.013, [Math.cos(t) * 0.497, Math.sin(t) * 0.497, 0.89], 0xe4c07c, 1); }
    a.box([0.4, 0.1, 0.34], [0, -0.47, 0.42], IRON, 0.02);
    for (let i = 0; i < 4; i += 1) a.box([0.27, 0.012, 0.022], [0, -0.523, 0.34 + i * 0.05], 0xffa250, 0, LIT);
    a.box([0.03, 0.04, 0.14], [0.17, -0.535, 0.42], BRASS, 0.008);
    for (const z of [0.32, 0.52]) a.cylinder(0.018, 0.08, [-0.19, -0.52, z - 0.04], STEEL, 0, 8);
    gauge(a, [-0.13, -0.47, 1.12], 0.095, 0.7);
    gauge(a, [0.13, -0.47, 1.12], 0.095, -0.5);
    pipe(a, [[0, 0, 1.76], [0, 0, 2.12], [0, 0.32, 2.12], [0, 0.48, 2.12]], 0.105, STEEL);
    a.ring(0.112, 0.014, [0, 0, 1.94], GREY, 18, 5);
    pipe(a, [[0.44, 0, 0.32], [0.62, 0, 0.32], [0.62, 0, 2.38]], 0.032, COPPER);
    pipe(a, [[-0.42, 0.06, 1.3], [-0.62, 0.06, 1.3], [-0.62, 0.06, 2.38]], 0.032, COPPER);
    pipe(a, [[0.62, 0, 1.02], [0.62, -0.42, 1.02]], 0.026, COPPER);
    wheel(a, [0.62, -0.42, 1.02], [UP, 0, 0], 0.075, 0xc8463c);
    wheel(a, [-0.62, 0.01, 1.62], [UP, 0, 0], 0.075, 0x3f7f8c);
    return a;
  },
  water_tank: () => {
    const a = new Carver(951, 0.45);
    for (const [x, y] of [[-0.18, -0.18], [0.18, -0.18], [0, 0.2]] as const) a.cylinder(0.022, 0.34, [x, y, 0], IRON, 0, 8);
    a.lathe([[0.02, 0.28], [0.2, 0.31], [0.31, 0.42], [0.33, 0.56], [0.33, 1.06], [0.31, 1.2], [0.2, 1.31], [0.02, 1.34]], [0, 0, 0], TANK, 24, { smooth: 60 });
    a.ring(0.332, 0.012, [0, 0, 0.81], blend(TANK, 0, 0.3), 24, 5);
    a.box([0.2, 0.006, 0.13], [0, -0.332, 0.98], CREAM, 0.004);
    pipe(a, [[0, 0, 1.32], [0, 0, 1.52], [0, 0.26, 1.52], [0, 0.26, 2.38]], 0.026, COPPER);
    gauge(a, [0, -0.04, 1.52], 0.06, 0.2);
    pipe(a, [[0, 0, 0.3], [0, 0, 0.14], [-0.5, 0, 0.14]], 0.026, COPPER);
    a.cylinder(0.075, 0.2, [-0.36, 0, 0.15], 0x3f7f58, 0.02, 14);
    a.box([0.12, 0.12, 0.1], [-0.36, 0, 0.4], IRON, 0.012);
    return a;
  },
  washing_machines: () => {
    const a = new Carver(954, 0.4);
    drum(a, -0.34, 0x4a6470, true);
    drum(a, 0.34, 0x2f3942, false);
    a.box([1.36, 0.62, 0.04], [0, 0, 0.9], OAK, 0.012);
    a.lathe([[0.17, 0], [0.22, 0.2], [0.23, 0.21]], [0.36, 0, 0.92], 0xd8b88a, 16);
    for (let i = 0; i < 7; i += 1) a.ball(0.09, [0.36 + (a.random() - 0.5) * 0.2, (a.random() - 0.5) * 0.2, 1.12 + a.random() * 0.05], any(a, [0xf2ede0, 0x8fb0ba, 0xd9a7a0, 0xe0c27a]), 2, { stretch: [1.2, 1, 0.6] });
    a.box([0.16, 0.1, 0.25], [-0.42, 0.08, 1.045], 0x4a78a0, 0.02);
    a.cylinder(0.03, 0.04, [-0.42, 0.08, 1.17], 0xf0c04c, 0, 10);
    pipe(a, [[-0.6, 0.26, 0.98], [-0.6, 0.26, 1.35], [0.5, 0.26, 1.35], [0.5, 0.26, 2.4]], 0.02, COPPER);
    return a;
  },
  cellar_sofa: () => {
    const a = new Carver(957, 0.4);
    const [cloth, shade] = [0xb0603f, 0x8f4a32];
    a.box([1.96, 0.82, 0.22], [0, 0, 0.23], shade, 0.05);
    for (const x of SIDES) {
      a.box([0.2, 0.84, 0.42], [x * 0.94, 0, 0.42], cloth, 0.08);
      a.box([0.84, 0.66, 0.17], [x * 0.425, -0.07, 0.41], cloth, 0.06);
      a.box([0.84, 0.2, 0.46], [x * 0.425, 0.3, 0.66], cloth, 0.08, { turn: [-0.14, 0, 0] });
      for (const y of SIDES) a.cylinder(0.03, 0.13, [x * 0.86, y * 0.32, 0], WALNUT, 0, 8);
    }
    a.box([0.4, 0.14, 0.36], [-0.62, 0.12, 0.67], 0xe0c27a, 0.06, { turn: [-0.3, 0.12, 0.1] });
    a.box([0.62, 0.26, 0.02], [0.5, -0.19, 0.496], 0x5f8a80, 0.008);
    a.box([0.62, 0.12, 0.02], [0.5, -0.364, 0.469], 0x5f8a80, 0.008, { turn: [0.58, 0, 0] });
    a.box([0.62, 0.02, 0.24], [0.5, -0.412, 0.32], 0x5f8a80, 0.008);
    return a;
  },
  ceiling_pipes: () => {
    const a = new Carver(960, 0.2);
    for (const [y, z, radius, color] of [[0, -0.27, 0.085, 0xc9ccc8], [-0.2, -0.3, 0.036, COPPER], [-0.3, -0.3, 0.036, COPPER], [-0.44, -0.27, 0.055, 0x4f7c86]] as const) {
      a.tube([[-3.35, y, z], [3.35, y, z]], radius, color, 12, { smooth: 60 });
      for (const x of [-2.6, -0.9, 0.9, 2.6]) a.ring(radius + 0.006, 0.014, [x, y, z], IRON, 14, 5, [0, UP, 0]);
    }
    for (const x of [-2.6, -0.9, 0.9, 2.6]) {
      a.box([0.04, 0.62, 0.03], [x, -0.2, -0.2], IRON);
      for (const y of [0.08, -0.48]) a.box([0.02, 0.02, 0.2], [x, y, -0.1], IRON);
    }
    wheel(a, [1.7, -0.44, -0.4], [Math.PI, 0, 0], 0.075, 0xe0b04c);
    disc(a, 0.075, 0.09, [0.2, -0.44, -0.315], 0x4f7c86, 14, 0, { turn: [0, UP, 0] });
    return a;
  },
  cellar_joist: () => {
    const a = new Carver(962, 0);
    for (const z of [-0.006, -0.154]) a.box([6.7, 0.13, 0.012], [0, 0, z], 0x66717c);
    a.box([6.7, 0.012, 0.14], [0, 0, -0.08], 0x66717c);
    return a;
  },
  neon_tube: () => neonTube(true),
  neon_tube_off: () => neonTube(false),
  ...CELLAR_WARES,
  ...LEVER_PROPS,
} satisfies Readonly<Record<string, () => Carver>>;
