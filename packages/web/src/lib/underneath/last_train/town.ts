import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { print } from "../print.ts";
import { STREET } from "./sizes.ts";

const [WHITE, WOOD, GRAIN, CARD, GLUE, COTTON, LEAD] = [0xffffff, 0x93683d, 0x5f3f22, 0xa88458, 0xc99a45, 0xd9d6cc, 0x33363b] as const;
const [GREEN, GREEN_PALE, LAKE, LAKE_PALE, SAND, WINDOW, GLASS, CREAM] = [0x33502a, 0x4f7038, 0x17394c, 0x2f6177, 0x3a3835, 0xffb45e, 0x1c2b31, 0xd9cdb0] as const;
const [BRASS, MATCH, TIP, ROOFING, INK] = [0xa8833f, 0xc9a873, 0x8c2a22, 0x6b2f27, 0x17181a] as const;
const UP = Math.PI / 2;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const PAINTED = { paint: true } as const;
const LIT = { glow: true } as const;
const BELOW: Vec = [0, 0, -99];

type Spot = readonly [x: number, y: number];

function stripe(a: Carver, path: readonly Spot[], wideAt: (share: number) => number, lift: number, color: number): void {
  const last = path.length - 1;
  a.sheet([1, -1].map((side) => path.map(([x, y], i): Vec => {
    const [[ax, ay], [bx, by]] = [path[Math.max(0, i - 1)]!, path[Math.min(last, i + 1)]!];
    const long = Math.hypot(bx - ax, by - ay);
    const half = (side * wideAt(i / last)) / 2;
    return [x - ((by - ay) / long) * half, y + ((bx - ax) / long) * half, lift];
  })), BELOW, () => ({ color }));
}

const sweep = (count: number, at: (share: number) => Spot): Spot[] => Array.from({ length: count }, (_, i) => at(i / (count - 1)));

function brush(a: Carver, [x, y]: Spot, long: number, wide: number, angle: number, lift: number, color: number): void {
  const bow = (a.random() - 0.5) * 0.25;
  a.at([x, y, lift], [0, 0, angle], () => {
    for (let lane = 0; lane < 3; lane += 1) {
      const [from, to, aside] = [-long * (0.42 + a.random() * 0.08), long * (0.32 + a.random() * 0.2), (lane - 1) * (wide / 3)];
      stripe(a, sweep(4, (share) => [from + (to - from) * share, aside + bow * Math.sin(share * Math.PI)]), (share) => (wide / 3) * (share === 1 ? 0.25 : 1.04), lane * 0.002, blend(color, WHITE, lane % 2 ? 0.05 : 0));
    }
  });
}

function glueAlong(a: Carver, wide: number, deep: number): void {
  for (const y of SIDES) for (let i = 0; i < 5; i += 1) a.ball(0.06 + a.random() * 0.07, [(i / 4 - 0.5) * wide, (y * deep) / 2, 0.01], GLUE, 1, { stretch: [1.7, 0.8, 0.7] });
  for (const x of SIDES) a.ball(0.12, [(x * wide) / 2, -deep / 2 - 0.02, 0.01], GLUE, 2, { stretch: [1.2, 1, 0.5] });
}

function house(seed: number, wide: number, deep: number, high: number, storeys: number): Carver {
  const a = new Carver(seed, 0.5);
  const rise = wide * 0.42;
  const front = -deep / 2;
  a.box([wide, deep, high], [0, 0, high / 2], WHITE, 0.03, PAINTED);
  a.box([wide + 0.012, deep + 0.012, 0.16], [0, 0, 0.08], WOOD);
  for (const y of SIDES) a.plate([[-wide / 2, 0], [wide / 2, 0], [0, rise]], 0.05, [0, y > 0 ? deep / 2 : front + 0.05, high], WHITE, 0, { turn: [UP, 0, 0], ...PAINTED });
  for (let i = 0; i < 12; i += 1) a.quad(0.5 + a.random() * 0.9, 0.05 + a.random() * 0.05, [(a.random() - 0.5) * (wide - 1.4), front - 0.004 - i * 0.0004, 0.3 + a.random() * (high - 0.4)], i % 2 ? 0xe2e2e2 : 0xf4f4f4, { ...PAINTED, turn: [0, (a.random() - 0.5) * 0.05, 0] });
  const slope = Math.atan2(rise, wide / 2);
  const long = Math.hypot(rise, wide / 2) + 0.28;
  for (const side of SIDES) a.at([side * (wide / 4 + 0.05), 0, high + rise / 2 + 0.03], [0, side * slope, 0], () => {
    a.box([long, deep + 0.36, 0.09], [0, 0, 0], CARD);
    a.box([long - 0.02, deep + 0.34, 0.016], [0, 0, 0.05], ROOFING, 0.006);
    for (let row = 1; row < 6; row += 1) a.box([0.018, deep + 0.33, 0.006], [(row / 6 - 0.5) * long, 0, 0.061], 0x47201b);
  });
  for (let storey = 0; storey < storeys; storey += 1) for (const x of SIDES) {
    if (storey === 0 && x > 0) continue;
    const isLit = (storey + (x > 0 ? 1 : 0)) % 2 === 0;
    a.at([x * wide * 0.25, front - 0.012, high * ((storey + 0.55) / storeys)], [0, (a.random() - 0.5) * 0.09, 0], () => {
      a.quad(0.66, 0.78, [0, 0, 0], CREAM);
      a.quad(0.54, 0.66, [0, -0.004, 0], isLit ? WINDOW : GLASS, isLit ? LIT : {});
      a.quad(0.05, 0.68, [0.012, -0.008, 0], CREAM);
      a.quad(0.56, 0.045, [0, -0.008, 0.04], CREAM);
    });
  }
  a.at([wide * 0.24, front - 0.012, 0.92], [0, 0.02, 0], () => {
    a.quad(0.78, 1.7, [0, 0, 0], 0x4a2a1c);
    for (const z of [-0.4, 0.38]) a.quad(0.5, 0.6, [0, -0.004, z], 0x5f3826);
    a.ball(0.045, [0.27, -0.005, -0.05], BRASS, 1, { stretch: [1, 0.4, 1] });
    for (const [x, drop] of [[-0.3, 0.12], [-0.18, 0.05]] as const) {
      a.quad(0.035, drop, [x, 0, -0.85 - drop / 2], 0x4a2a1c);
      a.ball(0.024, [x, 0, -0.85 - drop], 0x4a2a1c, 1, { stretch: [1, 0.4, 1.3] });
    }
  });
  a.box([0.2, 0.2, 0.9], [-wide * 0.24, deep * 0.18, high + rise * 0.75], MATCH, 0.01);
  a.tube([[-wide * 0.24, deep * 0.18, high + rise * 0.75 + 0.4], [-wide * 0.2, deep * 0.18, high + rise + 0.6], [-wide * 0.08, deep * 0.1, high + rise + 1.1]], 0.012, LEAD, 4);
  for (const [x, z, size] of [[-0.23, 0.3, 0.17], [-0.17, 0.62, 0.24], [-0.06, 1.02, 0.33]] as const) a.ball(size, [wide * x, deep * 0.16, high + rise + z], COTTON, 2, { rough: 0.08, stretch: [1.2, 0.9, 0.85] });
  glueAlong(a, wide, deep);
  return a;
}

export const TOWN_MODELS = {
  town_ground: () => {
    const a = new Carver(5401, 0);
    a.box([44, 26, 0.3], [0, 0, -0.15], WOOD);
    const knots: readonly (readonly [number, number, number])[] = [[-6.5, -8.6, 1.7], [5.5, -10.6, 1.3], [-14, 3, 2.4]];
    const bend = (x: number, y: number) => knots.reduce((sum, [kx, ky, size]) => sum + Math.sign(y - ky) * size * Math.exp(-(((x - kx) / (size * 1.4)) ** 2) - Math.abs(y - ky) / size), y);
    for (let line = 0; line < 23; line += 1) {
      const y = -12.8 + line * 0.34 + a.random() * 0.12;
      const wide = 0.02 + a.random() ** 2 * 0.09;
      stripe(a, sweep(20, (share) => [-21.8 + share * 43.6, bend(-21.8 + share * 43.6, y) + 0.05 * Math.sin(share * 11 + line)]), (share) => wide * (0.5 + 0.5 * Math.sin(share * 9 + line * 2) ** 2), 0.004, blend(GRAIN, WOOD, a.random() * 0.45));
    }
    for (const [x, y, size] of knots) for (let ring = 1; ring < 4; ring += 1) stripe(a, sweep(15, (share) => [x + Math.cos(share * TAU) * size * 0.2 * ring, y + Math.sin(share * TAU) * size * 0.13 * ring]), () => 0.05, 0.005, GRAIN);
    stripe(a, sweep(40, (share) => [-22 + share * 44, 4]), () => 18, 0.007, GREEN);
    for (let i = 0; i < 24; i += 1) {
      const isEdge = i < 20;
      const at: Spot = isEdge ? [-21 + i * 2.15 + a.random() * 0.5, -5 + (a.random() - 0.5) * 1.3] : [(a.random() - 0.5) * 32, -3.5 + a.random() * 13];
      brush(a, at, 3 + a.random() * 2, 1.7 + a.random() * 0.9, STREET.lean + UP + (a.random() - 0.5) * 0.5, 0.01 + i * 0.0004, blend(GREEN, GREEN_PALE, isEdge ? a.random() * 0.25 : 0.2 + a.random() * 0.5));
    }
    a.at([STREET.middle[0], STREET.middle[1], 0], [0, 0, STREET.lean], () => {
      a.box([STREET.wide, STREET.long, 0.05], [0, 0, 0.04], SAND, 0.01);
      for (let i = 0; i < 36; i += 1) a.quad(0.05, 0.05, [(a.random() - 0.5) * STREET.wide, (a.random() - 0.5) * STREET.long, 0.067], a.random() < 0.5 ? 0x5d5a54 : 0x1f1e1d, { turn: [-UP, 0, a.random()] });
      for (let i = 0; i < 8; i += 1) stripe(a, sweep(6, (share) => [0.04 * Math.sin(share * 4 + i), (i - 3.9) * 2.2 + share * 1.15]), (share) => 0.15 - 0.05 * share + 0.02 * Math.sin(share * 9 + i), 0.07, CREAM);
    });
    a.at([7.4, -4.4, 0.05], [0, 0, 0.25], () => {
      const shore = (size: number) => sweep(29, (share) => [Math.cos(share * TAU) * 2.7 * size * (1 + 0.05 * Math.sin(share * TAU * 3)), Math.sin(share * TAU) * 1.75 * size]);
      a.plate(shore(1).slice(0, -1), 0.02, [0, 0, -0.01], LAKE);
      stripe(a, shore(1), () => 0.14, 0.013, CREAM);
      a.at([-0.35, 0.1, 0], [0, 0, 0.5], () => {
        for (let ridge = 1; ridge < 9; ridge += 1) {
          const [from, to] = ridge % 3 === 0 ? [0.08, 0.86] : [0, 1];
          a.tube(sweep(21, (share) => {
            const angle = (from + (to - from) * share) * TAU;
            return [Math.cos(angle) * ridge * 0.135 + Math.sin(angle) * 0.03 * ridge, Math.sin(angle) * ridge * 0.1];
          }).map(([x, y]): Vec => [x, y, 0.012]), 0.022, LAKE_PALE, 3);
        }
      });
    });
    print(a, "GLUE HERE", 0.34, [-3.6, -8.3, 0.012], LEAD, [-UP, 0, 0.12], 0.022);
    print(a, "385", 0.26, [-2.12, -9.3, 0.012], LEAD, [-UP, 0, -0.06], 0.02);
    return a;
  },
  house_low: () => house(5410, 2.9, 2.4, 2.3, 1),
  house_tall: () => house(5411, 2.3, 2.2, 3.7, 2),
  matchbox_tower: () => {
    const a = new Carver(5412, 0.5);
    const [wide, deep, high] = [2.1, 1.35, 4.2];
    a.box([wide, deep, high], [0, 0, high / 2], 0xb9a27a, 0.03);
    for (const x of SIDES) a.box([0.012, deep - 0.12, high - 0.1], [x * (wide / 2 + 0.004), 0, high / 2], 0x3b241c);
    a.quad(wide - 0.14, high - 0.14, [0, -deep / 2 - 0.004, high / 2], 0x9a3326);
    a.quad(wide - 0.34, high - 0.34, [0, -deep / 2 - 0.007, high / 2], 0xd8bf7c);
    print(a, "LAST", 0.5, [0, -deep / 2 - 0.011, 1.55], INK, [0, 0, 0], 0.075);
    print(a, "MATCHES", 0.27, [0, -deep / 2 - 0.011, 1.0], INK, [0, 0, 0], 0.045);
    print(a, "39 LEFT", 0.17, [0, -deep / 2 - 0.011, 0.62], 0x9a3326, [0, 0, 0], 0.028);
    a.at([0, -deep / 2 - 0.01, 3.05], [UP, 0, 0], () => {
      a.lathe([[0.7, 0], [0.74, 0.05], [0.7, 0.12], [0.6, 0.13], [0.54, 0.08], [0, 0.07]], [0, 0, 0], CREAM, 22, { smooth: 50 });
      for (const x of SIDES) for (const y of SIDES) a.cylinder(0.075, 0.012, [x * 0.15, y * 0.15, 0.072], INK, 0, 14);
      for (const turn of [0.785, 2.356]) a.box([0.44, 0.05, 0.04], [0, 0, 0.1], 0x7a2a2b, 0.015, { turn: [0, 0, turn] });
    });
    a.lathe([[0.52, 0], [0.52, 1.05], [0.5, 1.1]], [0, 0, high], 0xd2a42e, 6);
    a.lathe([[0.5, 0], [0.17, 1.05]], [0, 0, high + 1.1], 0xc79a68, 14, { smooth: 60 });
    a.lathe([[0.17, 0], [0.03, 0.42], [0, 0.45]], [0, 0, high + 2.15], LEAD, 14, { smooth: 60 });
    glueAlong(a, wide, deep);
    return a;
  },
  match_lamp: () => {
    const a = new Carver(5413, 0.2);
    a.box([0.1, 0.1, 2.3], [0, 0, 1.15], MATCH, 0.008);
    a.box([0.104, 0.104, 0.5], [0, 0, 2.02], 0x2a201a, 0.01);
    a.ball(0.11, [0, 0, 2.34], TIP, 2, { stretch: [0.9, 0.9, 1.35], rough: 0.1 });
    a.lathe([[0.03, 0], [0.13, 0.13], [0.09, 0.34], [0.03, 0.55], [0, 0.66]], [0, 0, 2.36], 0xffa63e, 12, { ...LIT, smooth: 80 });
    a.ball(0.2, [0, 0, 0], GLUE, 2, { stretch: [1.1, 0.9, 0.4] });
    return a;
  },
  brush_tree: () => {
    const a = new Carver(5414, 0.4);
    a.lathe([[0.42, 0], [0.44, 0.04], [0.3, 0.09], [0.06, 0.11]], [0, 0, 0], BRASS, 20, { smooth: 40 });
    for (const turn of [0, Math.PI]) a.tube(Array.from({ length: 8 }, (_, i): Vec => [Math.cos(i * 1.3 + turn) * 0.035, Math.sin(i * 1.3 + turn) * 0.035, 0.1 + i * 0.12]), 0.03, LEAD, 4);
    for (let tier = 0; tier < 5; tier += 1) {
      const [far, z] = [0.82 - tier * 0.15, 0.75 + tier * 0.42];
      for (let i = 0; i < 10; i += 1) {
        const angle = ((i + tier * 0.4) / 10) * TAU;
        a.tube([[0, 0, z + 0.32], [Math.cos(angle) * far, Math.sin(angle) * far, z - 0.05 + a.random() * 0.1]], 0.08, tier % 2 ? 0x2e4c2c : 0x274327, 3);
      }
    }
    return a;
  },
  painted_folk: () => {
    const a = new Carver(5415, 0.3);
    a.cylinder(0.32, 0.07, [0, 0, 0], WOOD, 0.015, 24);
    a.at([0, 0.03, 0.07], [UP, 0, 0], () => {
      a.plate([[-0.27, 0], [0.27, 0], [0.24, 0.55], [0.23, 0.95], [0.18, 1.17], [0.08, 1.25], [-0.08, 1.25], [-0.18, 1.17], [-0.23, 0.95], [-0.24, 0.55]], 0.06, [0, 0, 0], WHITE, 0.008, PAINTED);
      a.plate(sweep(19, (share) => [Math.cos(share * TAU) * 0.125, 1.39 + Math.sin(share * TAU) * 0.16]).slice(0, -1), 0.06, [0, 0, 0], 0xd8b48c, 0.008);
      a.plate([[-0.21, 1.49], [0.21, 1.49], [0.21, 1.525], [0.12, 1.53], [0.115, 1.7], [-0.115, 1.7], [-0.12, 1.53], [-0.21, 1.525]], 0.064, [0, 0, -0.002], INK, 0.006);
    });
    for (const x of SIDES) {
      a.quad(0.022, 0.03, [x * 0.045, -0.034, 1.47], INK);
      a.quad(0.012, 0.75, [x * 0.12, -0.034, 0.6], 0x9a9a9a, { ...PAINTED, turn: [0, x * 0.04, 0] });
      a.quad(0.07, 0.04, [x * 0.085, -0.034, 1.425], 0xc77f63);
    }
    for (const z of [0.55, 0.75, 0.95]) a.cylinder(0.016, 0.004, [0.01, -0.03, z], BRASS, 0, 10, { turn: [UP, 0, 0] });
    a.ball(0.12, [0, -0.02, 0.07], GLUE, 1, { stretch: [1.8, 0.8, 0.3] });
    return a;
  },
  empty_base: () => {
    const a = new Carver(5416, 0.2);
    a.cylinder(0.32, 0.07, [0, 0, 0], WOOD, 0.015, 24);
    a.box([0.5, 0.07, 0.012], [0, 0.03, 0.072], GLUE, 0.005);
    print(a, "YOU", 0.12, [0, -0.17, 0.0712], INK, [-UP, 0, 0], 0.016);
    return a;
  },
} satisfies Recipes;
