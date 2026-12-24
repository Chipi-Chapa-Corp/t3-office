import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { LIT, SIDES, UP } from "../../world/shopJoinery.ts";

const [WHITE, ORANGE, BRASS, METAL, GOLD, RED, TEAL, WOOD, INK] = [0xf4f1e8, 0xf08a2c, 0xd9a441, 0x9aa6b4, 0xf0c040, 0xd3222a, 0x3ef2e6, 0x6f553b, 0x1c1e24] as const;

function lump(radius: number, at: Vec, color: number, stretch: Vec = [1, 1, 1], isLit = false): () => Carver {
  return () => {
    const a = new Carver(1, 0);
    a.ball(radius, at, color, 2, { stretch, glow: isLit });
    return a;
  };
}

export const SKETCHES = {
  goose: lump(0.17, [0, 0.03, 0.35], WHITE, [0.9, 1.7, 0.95]),
  goose_neck: () => {
    const a = new Carver(1, 0);
    a.tube([[0, 0.02, -0.02], [0, -0.03, 0.1], [0, 0, 0.24], [0, -0.03, 0.34]], 0.04, WHITE, 8);
    a.ball(0.055, [0, -0.05, 0.37], WHITE, 2);
    a.ball(0.025, [0, -0.13, 0.36], ORANGE, 1, { stretch: [0.9, 2, 0.6] });
    return a;
  },
  goose_beak_low: lump(0.02, [0, -0.045, -0.006], ORANGE, [0.9, 2, 0.4]),
  goose_wing_left: lump(0.1, [0.02, 0.17, -0.02], WHITE, [0.25, 2.2, 0.9]),
  goose_wing_right: lump(0.1, [-0.02, 0.17, -0.02], WHITE, [0.25, 2.2, 0.9]),
  goose_leg: () => {
    const a = new Carver(1, 0);
    a.tube([[0, 0, 0], [0, 0.01, -0.1], [0, 0, -0.19]], 0.014, ORANGE, 6);
    a.box([0.09, 0.11, 0.012], [0, -0.04, -0.194], ORANGE, 0.004);
    return a;
  },
  goose_bell: lump(0.03, [0, 0, -0.08], BRASS),
  saucer: lump(1, [0, 0, 0], METAL, [2.3, 2.3, 0.4]),
  saucer_cow: lump(0.4, [0, 0, 0], WHITE, [0.8, 1.8, 0.9]),
  snitch: lump(0.075, [0, 0, 0], GOLD),
  snitch_wing_left: lump(0.11, [0.11, 0, 0], GOLD, [1, 0.3, 0.05]),
  snitch_wing_right: lump(0.11, [-0.11, 0, 0], GOLD, [1, 0.3, 0.05]),
  red_balloon: () => {
    const a = new Carver(1, 0);
    a.tube([[0, 0, 0], [0.02, 0, 0.5], [0, 0, 1.1]], 0.003, WHITE, 4);
    a.ball(0.15, [0, 0, 1.29], RED, 2, { stretch: [1, 1, 1.2] });
    return a;
  },
  soul_urn: lump(0.2, [0, 0, 0.25], GOLD, [1, 1, 1.25]),
  soul_orb: lump(0.12, [0, 0, 0], TEAL, [1, 1, 1], true),
  soul_ring: () => {
    const a = new Carver(1, 0);
    a.ring(1, 0.02, [0, 0, 0], TEAL, 32, 4, [UP, 0, 0]);
    return a;
  },
  roof_pizza: lump(0.7, [0, 0, 0], 0xe6ad5c, [1, 1, 0.06]),
  rune_gate: () => {
    const a = new Carver(1, 0);
    a.ring(0.8, 0.09, [0, 0, 1.05], WOOD, 24, 6, [UP, 0, 0]);
    for (const side of SIDES) a.box([0.2, 0.3, 0.3], [side * 0.6, 0, 0.15], WOOD);
    return a;
  },
  bullet: lump(0.015, [0, 0, 0], BRASS, [1, 2, 1]),
  blood_stain: () => {
    const a = new Carver(1, 0);
    a.plate([[-0.3, 0], [-0.1, -0.2], [0.25, -0.1], [0.3, 0.12], [0, 0.22]], 0.008, [0, 0, 0], 0xc8ffd0, 0, LIT);
    return a;
  },
  almanac: () => {
    const a = new Carver(1, 0);
    a.box([0.21, 0.02, 0.28], [0, 0, 0.14], 0xd9d8d2, 0.003);
    a.box([0.211, 0.021, 0.06], [0, 0, 0.21], RED);
    return a;
  },
  box_lamp: lump(0.13, [0, 0, 0], 0xdff6ff, [1, 1, 1.2], true),
  raven: lump(0.1, [0, 0, 0.18], INK, [0.8, 1.6, 1]),
} satisfies Recipes;
