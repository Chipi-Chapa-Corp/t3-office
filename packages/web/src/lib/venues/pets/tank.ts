import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { along, any, BRASS, LEAVES, LIT, OAK, SIDES, UP } from "../../world/shopJoinery.ts";
import type { Pane, Piece, Recipes } from "../venue.ts";
import { chanceOf } from "./clockwork.ts";
import { RING } from "./sizes.ts";
import { MIDDLE, onRing, TOWER_ENDS } from "./water.ts";

const { inner, outer, gap, floor, water, lid, arch } = RING;
const FULL = Math.PI * 2;
const [BASES, LIDS, ARCHES] = [12, 11, 6];
const BASE = (FULL - gap * 2) / BASES;
const LID = (FULL - TOWER_ENDS * 2) / LIDS;
const ARCH = (TOWER_ENDS * 2) / ARCHES;
const FACETS = 24;
const SAGE = 0x3f7a6c;
const AQUA = 0x8ff0ee;
const SAND = 0xcdb07a;

type Outline = readonly (readonly [number, number])[];

function wedge(angle: number, from: number, to: number, steps = 4): Outline {
  const arc = (radius: number) => Array.from({ length: steps + 1 }, (_, i): readonly [number, number] => {
    const turn = (i / steps - 0.5) * angle;
    return [Math.sin(turn) * radius, -Math.cos(turn) * radius];
  });
  return [...arc(to), ...arc(from).toReversed()];
}

export const TANK = {
  tank_base: () => {
    const a = new Carver(4301, 0.3);
    a.plate(wedge(BASE, inner - 0.02, outer + 0.02), 0.08, [0, 0, 0], 0x3c4a46);
    a.plate(wedge(BASE, inner, outer), 0.34, [0, 0, 0.08], SAGE);
    for (let i = 0; i < 4; i += 1) a.at([0, 0, 0], [0, 0, (i / 4 - 0.375) * BASE], () => a.box([outer * BASE * 0.25 - 0.02, 0.024, 0.28], [0, -outer - 0.004, 0.25], blend(SAGE, 0x5a9684, a.random()), 0.006));
    a.plate(wedge(BASE, outer - 0.05, outer + 0.05), 0.04, [0, 0, floor - 0.03], OAK);
    a.plate(wedge(BASE, inner - 0.05, inner + 0.05), 0.04, [0, 0, floor - 0.03], OAK);
    a.plate(wedge(BASE, inner + 0.05, outer - 0.05), 0.05, [0, 0, floor - 0.03], SAND);
    for (let i = 0; i < 16; i += 1) {
      const [turn, radius] = [(a.random() - 0.5) * BASE, inner + 0.1 + a.random() * (outer - inner - 0.2)];
      a.ball(0.018 + a.random() * 0.03, [Math.sin(turn) * radius, -Math.cos(turn) * radius, floor + 0.024], any(a, [0xcbb28a, 0xf5ead0, 0x9a8f84, 0xd98c6a]), 1, { stretch: [1, 1, 0.6] });
    }
    return a;
  },
  tank_lid: () => {
    const a = new Carver(4302, 0);
    a.plate(wedge(LID, inner - 0.04, outer + 0.04), lid - water - 0.04, [0, 0, water + 0.04], SAGE, 0.012);
    a.plate(wedge(LID, inner + 0.03, outer - 0.03), 0.02, [0, 0, water + 0.022], AQUA, 0, LIT);
    a.plate(wedge(LID, outer + 0.03, outer + 0.055), 0.03, [0, 0, water + 0.07], BRASS);
    return a;
  },
  tank_arch: () => {
    const a = new Carver(4303, 0);
    a.plate(wedge(ARCH, inner - 0.04, outer + 0.04), 0.09, [0, 0, arch.high], SAGE, 0.012);
    a.plate(wedge(ARCH, inner + 0.03, outer - 0.03), 0.014, [0, 0, arch.high - 0.014], AQUA, 0, LIT);
    for (const radius of [inner, outer]) a.plate(wedge(ARCH, radius - 0.018, radius + 0.018), 0.035, [0, 0, arch.low - 0.02], BRASS);
    return a;
  },
  tank_post: () => {
    const a = new Carver(4304, 0);
    for (const radius of [inner, outer]) a.cylinder(0.02, arch.high - floor, [0, -radius, floor], BRASS, 0, 8);
    return a;
  },
  weed: () => {
    const a = new Carver(4305, 0.2);
    for (let i = 0; i < 9; i += 1) {
      const long = 0.34 + a.random() * 0.46;
      a.leaf(long, 0.045, [(a.random() - 0.5) * 0.14, (a.random() - 0.5) * 0.14, 0], [UP - 0.18 + a.random() * 0.25, 0, a.random() * FULL], blend(any(a, LEAVES), 0x8fd06a, 0.4), 0x2f5d46, 1);
    }
    return a;
  },
  coral: () => {
    const a = new Carver(4306, 0.2);
    a.ball(0.075, [0, 0, 0.005], 0xa8978c, 2, { stretch: [1.2, 1, 0.45], rough: 0.16 });
    for (let i = 0; i < 5; i += 1) {
      const [turn, lean, tall] = [(i / 5) * FULL + a.random() * 0.5, 0.05 + a.random() * 0.05, 0.2 + a.random() * 0.2];
      const on = (share: number, up: number, twist = 0): Vec => [Math.sin(turn + twist) * lean * share, Math.cos(turn + twist) * lean * share, tall * up];
      const twigs: Vec[][] = [[on(0.2, 0), on(1, 0.45), on(1.9, 1)], [on(0.8, 0.35), on(1.7, 0.5, 0.8), on(2.1, 0.78, 0.9)], [on(1.1, 0.5), on(1.3, 0.72, -1.2), on(1.7, 0.94, -1)]];
      for (const [nth, path] of twigs.entries()) {
        a.tube(path, 0.015 - nth * 0.002, 0xffffff, 7, { smooth: 80, paint: true });
        a.ball(0.0185 - nth * 0.002, path[2]!, 0xfff4e2, 1);
      }
    }
    return a;
  },
  castle: () => {
    const a = new Carver(4307, 0.3);
    const [stone, dark, tile] = [0xc9b7d8, 0x3a3550, 0xd9784e];
    const block = () => blend(stone, a.random() > 0.5 ? 0xffffff : 0x8f7fa8, 0.25);
    a.box([0.36, 0.18, 0.22], [0, 0, 0.11], stone, 0.012);
    for (let i = 0; i < 8; i += 1) a.box([0.052, 0.012, 0.028], [(i % 4) * 0.085 - 0.135 + (Math.floor(i / 4) % 2) * 0.03, -0.09, 0.045 + Math.floor(i / 4) * 0.066], block());
    const bend = Array.from({ length: 9 }, (_, i): readonly [number, number] => [Math.cos((i / 8) * Math.PI) * 0.045, 0.085 + Math.sin((i / 8) * Math.PI) * 0.045]);
    a.at([0, -0.094, 0], [UP, 0, 0], () => a.plate([[-0.045, 0], [0.045, 0], ...bend], 0.012, [0, 0, 0], dark));
    for (const [i, [x, up]] of bend.entries()) a.box([0.024, 0.03, 0.022], [x * 1.25, -0.1, 0.085 + (up - 0.085) * 1.25], block(), 0, { turn: [0, UP - (i / 8) * Math.PI, 0] });
    for (const x of [-0.026, 0, 0.026]) a.tube([[x, -0.109, 0.002], [x, -0.109, 0.122 - Math.abs(x) * 0.5]], 0.003, BRASS, 4);
    for (const [x, tall] of [[-0.19, 0.42], [0.19, 0.34]] as const) {
      a.lathe([[0.086, 0], [0.074, 0.05], [0.07, tall - 0.06], [0.086, tall - 0.03], [0.086, tall + 0.005], [0.06, tall + 0.005]], [x, 0, 0], stone, 18, { smooth: 40 });
      for (let i = 0; i < 6; i += 1) {
        const turn = i * 2.4;
        a.box([0.034, 0.01, 0.022], [x + Math.sin(turn) * 0.071, -Math.cos(turn) * 0.071, 0.06 + i * ((tall - 0.14) / 5)], block(), 0, { turn: [0, 0, turn] });
      }
      along(8, FULL, (turn) => a.box([0.03, 0.018, 0.03], [x + Math.sin(turn) * 0.078, -Math.cos(turn) * 0.078, tall + 0.018], stone, 0, { turn: [0, 0, turn] }));
      a.lathe([[0.066, 0], [0.062, 0.02], [0.034, 0.1], [0.008, 0.18], [0, 0.185]], [x, 0, tall + 0.005], tile, 18, { smooth: 60 });
      for (const [up, radius] of [[0.045, 0.054], [0.085, 0.04], [0.125, 0.0265]] as const) a.ring(radius, 0.0035, [x, 0, tall + up], blend(tile, 0x5a2a1a, 0.35), 18, 4);
      a.tube([[x, 0, tall + 0.18], [x, 0, tall + 0.25]], 0.003, BRASS, 5);
      a.quad(0.055, 0.03, [x + 0.029, 0, tall + 0.232], 0xf2c25e);
      a.quad(0.055, 0.03, [x + 0.029, 0, tall + 0.232], 0xf2c25e, { turn: [0, 0, UP * 2] });
      a.box([0.024, 0.012, 0.05], [x, -0.072, tall * 0.62], dark, 0.008);
      a.box([0.015, 0.014, 0.038], [x, -0.073, tall * 0.62], 0xffe08a, 0.006, { glow: true });
    }
    for (let i = 0; i < 5; i += 1) a.box([0.042, 0.19, 0.036], [-0.12 + i * 0.06, 0, 0.236], stone, 0.007);
    for (const [x, y, size] of [[-0.09, -0.1, 0.03], [0.11, -0.105, 0.024], [0.26, -0.02, 0.028], [-0.27, -0.03, 0.022]] as const) a.ball(size, [x, y, 0.004], any(a, LEAVES), 2, { stretch: [1.3, 1, 0.6], rough: 0.2 });
    return a;
  },
  bubble: () => {
    const a = new Carver(4308, 0);
    a.ball(0.014, [0, 0, 0], 0xe6ffff, 1, LIT);
    return a;
  },
  flake: () => {
    const a = new Carver(4309, 0);
    a.box([0.018, 0.014, 0.003], [0, 0, 0], 0xf0913c);
    return a;
  },
} satisfies Recipes;

const CENTRE = [RING.x, 0, RING.z] as const;
const spread = (count: number, from: number, step: number, asset: string): Piece[] => Array.from({ length: count }, (_, i) => ({ asset, at: CENTRE, turn: from + (i + 0.5) * step }));
const PLANTED = 17;

export function furnishTank(): Piece[] {
  return [
    ...spread(BASES, gap, BASE, "tank_base"),
    ...spread(LIDS, TOWER_ENDS, LID, "tank_lid"),
    ...spread(ARCHES, -TOWER_ENDS, ARCH, "tank_arch"),
    ...SIDES.flatMap((side) => [gap, TOWER_ENDS].map((angle): Piece => ({ asset: "tank_post", at: CENTRE, turn: side * angle }))),
    ...Array.from({ length: PLANTED }, (_, i): Piece => {
      const angle = TOWER_ENDS + ((i + 0.5) / PLANTED) * (FULL - TOWER_ENDS * 2);
      const at = onRing(angle, MIDDLE + (chanceOf(i, 71) - 0.5) * 0.44, floor + 0.01);
      if (i === 8) return { asset: "castle", at, turn: angle };
      return i % 3 === 1 ? { asset: "coral", at, turn: i, tint: [0xf08a7a, 0xf2c45a, 0xc88ad8][i % 5 % 3] } : { asset: "weed", at, turn: i * 2, scale: [1, 0.8 + chanceOf(i, 72) * 0.5, 1] };
    }),
  ];
}

function wall(radius: number, count: number, from: number, to: number, low: number, high: number): Pane[] {
  const step = (to - from) / count;
  return Array.from({ length: count }, (_, i) => {
    const angle = from + (i + 0.5) * step;
    return { at: onRing(angle, radius * Math.cos(step / 2), (low + high) / 2), size: [2 * radius * Math.sin(step / 2), high - low], turn: angle };
  });
}

const shut = (angle: number, low: number, high: number): Pane => ({ at: onRing(angle, MIDDLE, (low + high) / 2), size: [outer - inner, high - low], turn: angle + UP });

export function glazeTank(): Pane[] {
  return [
    ...[inner, outer].flatMap((radius) => [
      ...wall(radius, FACETS, TOWER_ENDS, FULL - TOWER_ENDS, floor, water + 0.04),
      ...wall(radius, 2, -gap, gap, arch.low, arch.high),
      ...SIDES.flatMap((side) => wall(radius, 1, Math.min(side * gap, side * TOWER_ENDS), Math.max(side * gap, side * TOWER_ENDS), floor, arch.high)),
    ]),
    ...SIDES.flatMap((side) => [shut(side * gap, floor, arch.low), shut(side * TOWER_ENDS, lid, arch.high)]),
    ...Array.from({ length: ARCHES }, (_, i): Pane => {
      const angle = ((i + 0.5) / ARCHES - 0.5) * gap * 2;
      return { at: onRing(angle, MIDDLE, arch.low), size: [(gap * 2 * MIDDLE) / ARCHES, outer - inner], turn: angle, pitch: UP };
    }),
  ];
}
