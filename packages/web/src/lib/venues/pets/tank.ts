import { Carver } from "../../world/carver.ts";
import { blend } from "../../world/sculptor.ts";
import { any, BRASS, LEAVES, LIT, OAK, SIDES, UP } from "../../world/shopJoinery.ts";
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
    for (let i = 0; i < 7; i += 1) {
      const [turn, lean, tall] = [(i / 7) * FULL, 0.05 + a.random() * 0.1, 0.16 + a.random() * 0.24];
      const tip = [Math.sin(turn) * (lean + 0.06), Math.cos(turn) * (lean + 0.06), tall] as const;
      a.tube([[0, 0, 0], [Math.sin(turn) * lean, Math.cos(turn) * lean, tall * 0.5], tip], 0.017, 0xffffff, 6, { smooth: 80, paint: true });
      a.ball(0.026, tip, 0xffffff, 1, { paint: true });
    }
    return a;
  },
  castle: () => {
    const a = new Carver(4307, 0.3);
    const stone = 0xc9b7d8;
    a.box([0.34, 0.2, 0.2], [0, 0, 0.1], stone, 0.01);
    a.box([0.1, 0.03, 0.13], [0, -0.095, 0.065], 0x3a3550, 0.02);
    for (const [x, tall] of [[-0.19, 0.42], [0.19, 0.34]] as const) {
      a.cylinder(0.075, tall, [x, 0, 0], stone, 0.006, 12);
      a.cylinder(0.09, 0.04, [x, 0, tall - 0.03], blend(stone, 0xffffff, 0.3), 0.005, 12);
      a.lathe([[0.095, 0], [0.05, 0.09], [0, 0.19]], [x, 0, tall + 0.01], 0xd9784e, 12);
      a.cylinder(0.02, 0.02, [x, -0.07, tall * 0.62], 0xffe08a, 0, 8, { turn: [UP, 0, 0], glow: true });
    }
    for (let i = 0; i < 5; i += 1) a.box([0.04, 0.2, 0.04], [-0.12 + i * 0.06, 0, 0.22], stone);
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
