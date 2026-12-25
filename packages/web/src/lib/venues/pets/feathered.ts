import { surfaceOf } from "../../cat/melt.ts";
import { Carver } from "../../world/carver.ts";
import { along, LACQUER_CODE, mix, type Vec } from "../../world/sculptor.ts";
import { SIDES } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { fade } from "./coat.ts";
import { eyes, limb, lobe, pelt } from "./pelt.ts";
import { beak, blade, grip, type Plume, plumes, wingOf } from "./plumage.ts";

const INK = 0x23222a;
const LEMON = 0xf6e27a;
const HORN = 0xe9b04a;
const SCARLET = 0xdb3a2c;
const COBALT = 0x2458a8;

const BUDGIE = [lobe([0, -0.01, 0.018], [0.031, 0.032, 0.037]), lobe([0, 0.012, -0.018], [0.024, 0.026, 0.036], 0.03), limb([0, 0.026, -0.04], [0, 0.05, -0.085], 0.015, 0.006, 0.02), lobe([0, -0.012, 0.05], [0.0205, 0.022, 0.022], 0.03)];
const BUDGIE_WING = [...SIDES.flatMap((side) => [lobe([side * 0.022, 0, 0.034], [0.5, 1, 1], 0.01, [side * 0.0245, 0.0085, 0], [0.013, 0.0205]), lobe([side * 0.0245, 0.0085, 0], [0.5, 1, 1], 0.01, [side * 0.0095, 0.046, -0.086], [0.0205, 0.005])])];

const ring = (count: number, spread: number, middle: Vec, reach: number, plume: Pick<Plume, "long" | "wide" | "heart" | "rim">, shift = 0): Plume[] =>
  Array.from({ length: count }, (_, i): Plume => {
    const turn = ((i + 0.5 + shift) / count - 0.5) * spread;
    return { near: [middle[0] + Math.sin(turn) * reach, middle[1] - Math.cos(turn) * reach, middle[2]], flow: [0, 0, -1], ...plume };
  });

function budgie(): Carver {
  const a = new Carver(4201, 0.04);
  pelt(a, BUDGIE, { from: [0, -0.018, 0.074], to: [0, 0.056, -0.094], girth: 0.036, rows: 16, columns: 14, coat: "tinted" }, ([, y, z]) => fade(0xffffff, 0xc4ccc0, Math.max(y * 20, -z * 14), 0.1, 1));
  plumes(a, BUDGIE, [0.036, 0.02, 0.004].flatMap((up, row) => ring(5, 2.6, [0, -0.008, up], 0.04, { long: 0.019, wide: 0.0085, heart: 0xe2e6dc, rim: 0xffffff }, (row % 2) * 0.5)), true);
  plumes(a, BUDGIE, [-0.018, -0.034, -0.05].flatMap((up, row) => ring(4, 1.7, [0, 0.012, up], -0.04, { long: 0.021, wide: 0.0082, heart: 0xdfe5d8, rim: 0xffffff }, (row % 2) * 0.5)), true);
  plumes(a, BUDGIE, [0.044, 0.034, 0.024, 0.014, 0.004, -0.006].flatMap((up, row) => ring(5, 2, [0, 0.006, up], -0.04, { long: 0.0165, wide: 0.0068, heart: INK, rim: LEMON }, (row % 2) * 0.5)));
  for (const [x, long] of [[0.0032, 0.112], [0.0075, 0.082], [0.0105, 0.06]] as const) for (const side of SIDES) blade(a, [side * x * 0.7, 0.05, -0.076], [side * x * 1.2, 0.05 + long * 0.4, -0.076 - long * 0.92], [0, 0.92, 0.4], 0.0052, x < 0.005 ? 0x24407c : 0xd8dccf, x < 0.005 ? 0x4a78c0 : 0xffffff, x > 0.005);
  grip(a, { hip: [0.011, 0.002, -0.036], perch: [0.0125, 0, -0.075], radius: 0.013, thick: 0.0026, color: 0xd99a8c });
  return a;
}

function budgieFolded(): Carver {
  const a = new Carver(4204, 0.02);
  for (const side of SIDES) pelt(a, BUDGIE_WING.slice(side < 0 ? 0 : 2, side < 0 ? 2 : 4), { from: [side * 0.022, -0.004, 0.05], to: [side * 0.009, 0.048, -0.094], girth: 0.025, rows: 9, columns: 7, coat: "soft" }, ([, , z]) => fade(INK, 0x5a5638, z, 0.026, 0.044));
  plumes(a, BUDGIE_WING, wingOf({ from: [0.0215, 0, 0.044], to: [0.0135, 0.034, -0.052], reach: 0.03, rows: 8, abreast: [4, 3], long: 0.0225, wide: [0.0062, 0.0056], tonesAt: () => [INK, LEMON] }));
  for (const side of SIDES) for (let i = 0; i < 4; i += 1) blade(a, [side * (0.02 - i * 0.0022), 0.024 + i * 0.006, -0.04], [side * (0.0105 - i * 0.002), 0.048 + i * 0.004, -0.098 - i * 0.007], [side * 0.8, 0.55, 0.2], 0.0046, INK, 0x8a9a5c);
  return a;
}

const BUDGIE_HEAD = [lobe([0, 0, 0.013], [0.0245, 0.0255, 0.025]), lobe([0, -0.013, 0.003], [0.016, 0.014, 0.014], 0.012), lobe([0, 0.006, -0.008], [0.023, 0.022, 0.018], 0.02)];

function budgieHead(): Carver {
  const a = new Carver(4202, 0.02);
  pelt(a, BUDGIE_HEAD, { from: [0, -0.02, 0.03], to: [0, 0.018, -0.024], girth: 0.03, rows: 30, columns: 14, coat: "soft" }, ([, y, z]) => fade(LEMON, INK, Math.sin(z * 560) - Math.max(0, 0.9 - (y - 0.002) * 80), 0.05, 0.4));
  plumes(a, BUDGIE_HEAD, ring(9, Math.PI * 2, [0, 0, -0.012], 0.03, { long: 0.017, wide: 0.0085, heart: 0xeed768, rim: 0xfff0a0 }));
  pelt(a, [limb([0, -0.0215, 0.0145], [0, -0.0285, 0.0105], 0.0066, 0.0052, 0.004), limb([0, -0.0285, 0.0105], [0, -0.0285, 0.0005], 0.0052, 0.0012, 0.004)], { from: [0, -0.018, 0.02], to: [0, -0.029, -0.002], girth: 0.008, rows: 8, columns: 7, coat: "soft" }, ([, , z]) => fade(0xb8762e, HORN, z, 0, 0.01));
  a.ball(0.0052, [0, -0.0255, 0.018], 0x4a72d0, 1, { stretch: [1.45, 0.7, 0.75] });
  for (const side of SIDES) {
    a.ball(0.0026, [side * 0.0095, -0.021, -0.004], INK, 1, { stretch: [1, 0.5, 1.2] });
    a.ball(0.0052, [side * 0.0195, -0.0165, 0.0005], 0x5a72d8, 1, { stretch: [0.45, 0.6, 1] });
  }
  return a;
}

const [QUILLS, COVERTS_OUT] = [8, 6];
const FOREARM: readonly [Vec, Vec] = [[0.002, -0.008, 0], [0.044, -0.013, 0.002]];

function budgieWing(side: -1 | 1): Carver {
  const a = new Carver(4203, 0);
  const [shoulder, wrist] = FOREARM.map(([x, y, z]): Vec => [side * x, y, z]) as [Vec, Vec];
  const fan = (count: number, lift: number, sizeOf: (share: number) => readonly [long: number, wide: number], heart: number, rim: number) => {
    for (let i = 0; i < count; i += 1) {
      const share = i / (count - 1);
      const [turn, [long, wide]] = [mix(0.06, 1.22, share ** 1.25), sizeOf(share)];
      const root = along(along([0, 0, lift + i * 0.0005], shoulder, 1 - share), wrist, share);
      blade(a, root, along(root, [side * Math.sin(turn), Math.cos(turn), -0.09], long), [0, 0, 1], wide, heart, rim);
    }
  };
  fan(QUILLS, 0, (share) => [0.046 + 0.034 * Math.sin(share * 2.2), 0.0098], 0x2e3a52, 0xa9b86a);
  fan(COVERTS_OUT, 0.0036, (share) => [0.026 + share * 0.008, 0.0092], INK, LEMON);
  fan(COVERTS_OUT, 0.0066, () => [0.0145, 0.0078], INK, LEMON);
  pelt(a, [limb(shoulder, wrist, 0.0068, 0.0036)], { from: [shoulder[0] - side * 0.007, shoulder[1], shoulder[2]], to: [wrist[0] + side * 0.0036, wrist[1], wrist[2]], girth: 0.007, rows: 6, columns: 7, coat: "soft" }, () => LEMON);
  return a;
}

const PARROT_WING = { from: [0.056, 0.004, 0.066], to: [0.034, 0.062, -0.13] } as const;
const PARROT = [
  lobe([0, -0.016, 0.05], [0.068, 0.068, 0.078]),
  lobe([0, 0.012, -0.04], [0.052, 0.052, 0.07], 0.05),
  lobe([0, -0.024, 0.112], [0.05, 0.05, 0.045], 0.05),
  ...SIDES.map((side) => limb([side * PARROT_WING.from[0], PARROT_WING.from[1], PARROT_WING.from[2]], [side * PARROT_WING.to[0], PARROT_WING.to[1], PARROT_WING.to[2]], 0.034, 0.012, 0.012)),
  ...SIDES.map((side) => lobe([side * 0.03, -0.02, -0.078], [0.022, 0.026, 0.036], 0.02)),
];
const PARROT_HEAD = [lobe([0, 0.002, 0.026], [0.05, 0.058, 0.052]), lobe([0, 0.01, -0.022], [0.052, 0.05, 0.036], 0.04)];
const COVERTS = [[0xb32c25, 0xec5644], [0xb32c25, 0xec5644], [0xb32c25, 0xf08a3c], [0xdb9a22, 0xfbdc62], [0xd9a32a, 0xfbe27a], [0x3c8a50, 0xb8cf5a], [0x1c4a92, 0x4f94d4], [0x1a4488, 0x4488cc], [0x1a4488, 0x4488cc]] as const;

function parrot(): Carver {
  const a = new Carver(4221, 0.08);
  pelt(a, PARROT, { from: [0, -0.036, 0.158], to: [0, 0.064, -0.152], girth: 0.075, rows: 20, columns: 18, coat: "soft" }, ([, y, z]) => fade(COBALT, fade(0xe8452f, 0xb42a22, y, -0.06, 0.04), z + Math.max(0, 0.02 - y) * 4, -0.09, -0.04));
  plumes(a, PARROT, wingOf({ ...PARROT_WING, reach: 0.06, rows: COVERTS.length, abreast: [5, 3], long: 0.046, wide: [0.0125, 0.0095], tonesAt: (share) => COVERTS[Math.round(share * (COVERTS.length - 1))]! }));
  plumes(a, PARROT, [0.1, 0.076, 0.052, 0.028].flatMap((up, row) => ring(6, 2.5, [0, -0.01, up], 0.1, { long: 0.036, wide: 0.0145, heart: 0xcf3527, rim: 0xf2604c }, (row % 2) * 0.5)));
  plumes(a, PARROT, [0.108, 0.082].flatMap((up, row) => ring(4 + row, 1.5, [0, 0.01, up], -0.1, { long: 0.04, wide: 0.0155, heart: 0xb32c25, rim: 0xe4503e })));
  for (const side of SIDES) {
    for (const [x, long, heart, rim] of [[0.004, 0.37, 0xb82c22, 0xe85240], [0.013, 0.29, 0xb82c22, 0xe85240], [0.021, 0.21, 0x1c4a92, 0x56a0dc], [0.028, 0.15, 0x1c4a92, 0x56a0dc]] as const) blade(a, [side * x * 0.8, 0.062, -0.122], [side * x * 1.25, 0.062 + long * 0.295, -0.122 - long * 0.955], [0, 0.955, 0.295], 0.0125, heart, rim);
    for (let i = 0; i < 4; i += 1) blade(a, [side * (0.05 - i * 0.007), 0.054 + i * 0.008, -0.092], [side * (0.026 - i * 0.006), 0.094 + i * 0.005, -0.21 - i * 0.016], [side * 0.75, 0.6, 0.25], 0.0095, 0x173c78, 0x3f7fc4);
  }
  grip(a, { hip: [0.03, -0.018, -0.1], perch: [0.032, 0, -0.171], radius: 0.021, thick: 0.0072, color: 0x4a4650 });
  return a;
}

const IVORY = 0xf6ecd6;
const TIP = 0x2c272b;
const BEAK = [[-0.03, 0.034, 0.0245, 0.0285, IVORY], [-0.052, 0.037, 0.024, 0.0275, IVORY], [-0.071, 0.032, 0.0215, 0.0245, IVORY], [-0.0865, 0.019, 0.018, 0.0205, IVORY], [-0.0955, 0.002, 0.013, 0.0155, 0xb9a994], [-0.097, -0.0145, 0.0078, 0.01, TIP], [-0.0935, -0.0275, 0.0036, 0.005, TIP], [-0.089, -0.035, 0.0003, 0.0004, TIP]] as const;

function parrotHead(): Carver {
  const a = new Carver(4222, 0.05);
  pelt(a, PARROT_HEAD, { from: [0, -0.054, 0.024], to: [0, 0.066, 0.006], girth: 0.058, rows: 18, columns: 20, coat: "soft" }, ([x, y, z]) => fade(0xfdf5ea, fade(0xe8452f, SCARLET, z, 0, 0.06), Math.max(Math.hypot((y + 0.026) / 0.031, (z - 0.018) / 0.034), 1.2 - Math.abs(x) * 12), 0.92, 1.06));
  plumes(a, PARROT_HEAD, [...ring(11, Math.PI * 2, [0, 0.008, -0.026], 0.06, { long: 0.034, wide: 0.0165, heart: 0xc23024, rim: 0xf0584a }), ...ring(4, 1.8, [0, 0.02, 0.016], -0.07, { long: 0.036, wide: 0.0155, heart: 0xc23024, rim: 0xea5040 })]);
  const cheek = surfaceOf(PARROT_HEAD);
  for (const side of SIDES) for (const [i, ahead] of [-0.036, -0.028, -0.02, -0.012].entries()) {
    a.tube([0.013 - i * 0.002, 0.003, -0.008].map((high, step) => cheek([side * 0.06, ahead + step * 0.004, high], 0.0002).point), 0.0008, SCARLET, 3);
  }
  pelt(a, [limb([0, -0.044, 0.0], [0, -0.069, -0.008], 0.0165, 0.0095, 0.012)], { from: [0, -0.03, 0.002], to: [0, -0.079, -0.01], girth: 0.017, rows: 6, columns: 8, coat: "soft" }, () => 0x2f2b30);
  beak(a, BEAK);
  for (const side of SIDES) a.ball(0.0028, [side * 0.0125, -0.0535, 0.0605], 0x8a7a68, 1, { code: LACQUER_CODE });
  return a;
}

export const FEATHERED = {
  budgie,
  budgie_head: budgieHead,
  budgie_eyes: () => {
    const a = new Carver(4205, 0);
    eyes(a, 0.0056, [0.0198, 0, 0], { iris: 0x2b2226, rim: 0xfaf6ea, pupil: 0.8 });
    return a;
  },
  budgie_folded: budgieFolded,
  budgie_left: () => budgieWing(-1),
  budgie_right: () => budgieWing(1),
  parrot,
  parrot_head: parrotHead,
  parrot_eyes: () => {
    const a = new Carver(4223, 0);
    eyes(a, 0.0098, [0.0462, 0, 0], { iris: 0xf4dc8a, rim: 0xb9a68c, pupil: 0.52, lean: -0.2 });
    return a;
  },
} satisfies Recipes;
