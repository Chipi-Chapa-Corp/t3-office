import { Carver } from "../../world/carver.ts";
import { blend, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { bambooShoot, cornKernel, fishCake, GLOSSY, halfEgg, noodleStrand, porkSlice, scallionRing, scattered, seaweedSheet } from "../kitchen/ingredients.ts";

const TAU = Math.PI * 2;
const SURFACE = 0.268;
const BROTH_REACH = 0.424;
const AO_REACH = 0.5;
const GOLD = 0xd9ad5a;
const INSIDE = 0xf3e6cd;
const RINGS = [0, 0.12, 0.2, 0.28, 0.34, 0.385, BROTH_REACH] as const;

export const BROTHS = {
  shoyu: { middle: 0xb4611f, edge: 0x7a3512, oil: 0xf0a63c },
  miso: { middle: 0xd98a35, edge: 0xb35c1c, oil: 0xf6b43a },
  tonkotsu: { middle: 0xf0d9ae, edge: 0xd9b278, oil: 0xf7c964 },
} as const;
export type Broth = keyof typeof BROTHS;

function carve(seed: number, draw: (a: Carver) => void): () => Carver {
  return () => {
    const a = new Carver(seed, AO_REACH);
    draw(a);
    return a;
  };
}

function greekKey(a: Carver): void {
  const [step, count] = [0.026, 16];
  const key = [[-2, -1], [-2, 1], [1, 1], [1, -0.4], [-0.8, -0.4], [-0.8, 0.3], [0.1, 0.3]] as const;
  for (let i = 0; i < count; i += 1) {
    const path = key.map(([x, z]): Vec => {
      const height = 0.285 + z * step * 0.8;
      const angle = (i / count) * TAU + (x * step) / 0.47;
      const r = 0.462 + (height - 0.265) * 0.32;
      return [Math.cos(angle) * r, Math.sin(angle) * r, height];
    });
    a.tube(path, 0.0055, GOLD, 4, GLOSSY);
  }
}

const bowl = carve(1201, (a) => {
  a.lathe([[0.19, 0], [0.196, 0.032], [0.178, 0.04], [0.27, 0.066], [0.362, 0.126], [0.425, 0.204], [0.468, 0.29], [0.488, 0.348]], [0, 0, 0], 0xffffff, 40, { smooth: 60, paint: true, isOpen: true });
  a.lathe([[0.488, 0.348], [0.489, 0.357], [0.48, 0.362], [0.468, 0.356]], [0, 0, 0], GOLD, 40, { ...GLOSSY, isOpen: true });
  a.lathe([[0.468, 0.356], [0.43, 0.268], [0.37, 0.18], [0.25, 0.1], [0, 0.075]], [0, 0, 0], INSIDE, 40, { ...GLOSSY, isOpen: true });
  greekKey(a);
});

const broth = (kind: Broth, seed: number) => carve(seed, (a) => {
  const { middle, edge, oil } = BROTHS[kind];
  const sides = 36;
  const rows = RINGS.map((r) => Array.from({ length: sides + 1 }, (_, i): Vec => {
    const angle = (i / sides) * TAU;
    return [Math.cos(angle) * r, Math.sin(angle) * r, SURFACE + (r === BROTH_REACH ? 0.007 : 0.002 * Math.sin(angle * 3 + r * 20))];
  }));
  a.sheet(rows, [0, 0, 0], (row) => ({ color: blend(middle, edge, (row / (RINGS.length - 2)) ** 1.6), code: LACQUER_CODE }), 80);
  scattered(a, 46, BROTH_REACH * 0.94, (x, y, i) => {
    const r = 0.007 + a.random() ** 2 * 0.024;
    a.lathe([[r, 0], [r * 0.8, 0.003], [0, 0.004]], [x, y, SURFACE + 0.003], blend(oil, 0xffffff, (i % 4) * 0.07), 9, { ...GLOSSY, isOpen: true });
  });
});

const noodles = carve(1205, (a) => {
  a.at([0, 0, 0], [0, 0, 0.5], () => {
    const lanes = 24;
    for (let lane = 0; lane < lanes; lane += 1) {
      const y = (lane / (lanes - 1) - 0.5) * 0.66;
      const reach = Math.sqrt(0.4 ** 2 - y * y);
      const [phase, bow] = [lane * 0.55 + a.random() * 0.7, 0.03 + a.random() * 0.05];
      const path = Array.from({ length: 13 }, (_, k): Vec => {
        const t = k / 12;
        const x = (t * 2 - 1) * reach;
        return [x, y * (1 - 0.18 * Math.cos(t * TAU)) + 0.018 * Math.sin(t * 13 + phase), SURFACE - 0.02 + bow * Math.sin(t * Math.PI) ** 0.6 + 0.012 * Math.sin(t * 13 + phase + 1.4)];
      });
      noodleStrand(a, path);
    }
    for (let loop = 0; loop < 11; loop += 1) {
      const [turn, r, lift] = [-0.5 + loop * 0.16, 0.12 + (loop % 4) * 0.028, SURFACE + 0.022 + (loop % 3) * 0.014];
      const path = Array.from({ length: 12 }, (_, k): Vec => {
        const angle = turn + (k / 11) * 3.6;
        return [0.05 + Math.cos(angle) * r * 1.5, -0.04 + Math.sin(angle) * r * 0.85, lift + 0.02 * Math.sin(k * 0.9) - (k === 0 || k === 11 ? 0.03 : 0)];
      });
      noodleStrand(a, path);
    }
  });
});

const pork = carve(1206, (a) => {
  porkSlice(a, [-0.24, 0.08, SURFACE + 0.045], [0.2, -0.34, 0.5]);
  porkSlice(a, [-0.13, 0.19, SURFACE + 0.062], [0.34, -0.2, 1.9]);
  porkSlice(a, [0.03, 0.235, SURFACE + 0.07], [0.42, -0.02, 3.1]);
});

const egg = carve(1207, (a) => {
  halfEgg(a, [-0.23, -0.17, SURFACE + 0.075], [0.18, -0.2, 0.7]);
  halfEgg(a, [-0.07, -0.265, SURFACE + 0.07], [0.3, 0.02, -0.25]);
});

const seaweed = carve(1208, (a) => {
  seaweedSheet(a, [0.17, 0.31, SURFACE - 0.06], [-0.3, 0.06, -0.42], [0.27, 0.42]);
  seaweedSheet(a, [0.27, 0.23, SURFACE - 0.06], [-0.36, 0.14, -0.72], [0.27, 0.4]);
  seaweedSheet(a, [0.345, 0.13, SURFACE - 0.06], [-0.42, 0.18, -1.02], [0.27, 0.37]);
});

const naruto = carve(1209, (a) => {
  fishCake(a, [0.27, -0.03, SURFACE + 0.045], [0.12, 0.42, 0.3]);
  fishCake(a, [0.24, -0.16, SURFACE + 0.05], [0.42, 0.3, 1.1]);
});

const bamboo = carve(1210, (a) => {
  for (let i = 0; i < 6; i += 1) bambooShoot(a, [0.12 + i * 0.012, 0.03 + i * 0.022, SURFACE + 0.046 + i * 0.013], [0.1 * (i % 2), 0.1 - i * 0.03, 0.75 + (a.random() - 0.5) * 0.4]);
});

const scallions = carve(1211, (a) => {
  scattered(a, 40, 0.115, (x, y) => scallionRing(a, [x - 0.01, y - 0.01, SURFACE + 0.125 - Math.hypot(x, y) * 0.5 + a.random() * 0.022]));
  scattered(a, 12, 0.36, (x, y) => scallionRing(a, [x, y, SURFACE + 0.05]));
});

const corn = carve(1212, (a) => {
  scattered(a, 44, 0.13, (x, y) => cornKernel(a, [0.09 + x * 1.25, -0.27 + y * 0.72, SURFACE + 0.075 - Math.hypot(x, y) * 0.3 + a.random() * 0.022]));
});

const butter = carve(1213, (a) => {
  a.lathe([[0.13, 0], [0.1, 0.012], [0, 0.014]], [0.02, 0.015, SURFACE + 0.075], 0xffd964, 18, { ...GLOSSY, isOpen: true, stretch: [1.2, 0.9, 1] });
  a.box([0.13, 0.13, 0.062], [0.01, 0.01, SURFACE + 0.115], 0xffe795, 0.016, { ...GLOSSY, turn: [0.12, 0.08, 0.5] });
});

const chili = carve(1214, (a) => {
  for (let i = 0; i < 26; i += 1) {
    const [x, y, turn] = [(a.random() - 0.5) * 0.1, (a.random() - 0.5) * 0.1, a.random() * TAU];
    const path = [-1, -0.4, 0.2, 0.7, 1].map((t): Vec => [x + Math.cos(turn) * t * 0.09, y + Math.sin(turn) * t * 0.09 + 0.02 * Math.sin(t * 5 + i), SURFACE + 0.14 + 0.05 * (1 - t * t) + a.random() * 0.02]);
    a.tube(path, 0.0036, blend(0x9c1c14, 0xe23c1c, a.random()), 4, GLOSSY);
  }
});

export const BOWL = {
  bowl,
  broth_shoyu: broth("shoyu", 1202),
  broth_miso: broth("miso", 1203),
  broth_tonkotsu: broth("tonkotsu", 1204),
  in_bowl_noodles: noodles,
  in_bowl_pork: pork,
  in_bowl_egg: egg,
  in_bowl_seaweed: seaweed,
  in_bowl_naruto: naruto,
  in_bowl_bamboo: bamboo,
  in_bowl_scallions: scallions,
  in_bowl_corn: corn,
  in_bowl_butter: butter,
  in_bowl_chili: chili,
} as const;
export type BowlPart = keyof typeof BOWL;

const filled = (tint: number, parts: readonly BowlPart[]) => ({ tint, parts: ["bowl", ...parts] as const });
export const HOUSE_BOWLS = {
  evening: filled(0x23365c, ["broth_shoyu", "in_bowl_noodles", "in_bowl_pork", "in_bowl_egg", "in_bowl_seaweed", "in_bowl_naruto", "in_bowl_bamboo", "in_bowl_scallions"]),
  harvest: filled(0xb23a2a, ["broth_miso", "in_bowl_noodles", "in_bowl_pork", "in_bowl_corn", "in_bowl_butter", "in_bowl_seaweed", "in_bowl_scallions"]),
  ember: filled(0x26262a, ["broth_tonkotsu", "in_bowl_noodles", "in_bowl_egg", "in_bowl_pork", "in_bowl_seaweed", "in_bowl_chili"]),
} as const;
