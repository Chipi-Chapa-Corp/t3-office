import { clothe, GREENS, type Mass, type Random, shadeAt, type Shades } from "./foliage.ts";
import { type Detail, Plant, sizeStep } from "./plant.ts";
import { seeded } from "./random.ts";
import { blend, mix, type Vec } from "./sculptor.ts";

const GATE = { height: 2.7 } as const;
const POSTS = { half: 1.14, deep: 0.42, thick: 0.13 } as const;
const TIMBER = 0x8a6748;
const STEM = 0x7d6a58;
const BLOSSOM: Shades = [0x6a55a8, 0xa78fdb, 0xeee4fb];
const RACEMES = { count: 42, blossoms: 7, hem: 2 } as const;
const VINE = { half: 1.9, height: 3.3, canes: 7, leaves: 46 } as const;
const WINE: Shades = [0x5a2230, 0xa8443a, 0xe08a4f];
const DETAILS: readonly Detail[] = [0, 2, 1, 2];

function hangRaceme(plant: Plant, x: number, z: number, nth: number, rnd: Random): void {
  const top = GATE.height + mix(0.08, 0.24, rnd());
  const length = (top - RACEMES.hem) * mix(0.62, 1, rnd());
  const turn = rnd() * 6.283;
  for (let i = 0; i < RACEMES.blossoms; i += 1) {
    const t = (i / (RACEMES.blossoms - 1)) ** 1.25;
    const [east, south] = [Math.cos(turn + i * 2.4), Math.sin(turn + i * 2.4)];
    const out = mix(0.075, 0.01, t);
    const tone = shadeAt(BLOSSOM, 0.78 - 0.56 * t + (rnd() - 0.5) * 0.14);
    plant.leaf(DETAILS[(nth + i) % 4]!, "petal", sizeStep(mix(0.115, 0.05, t)), x + east * out, top - length * t, z + south * out, east * 90, 40, south * 90, tone, mix(0.3, 0.9, t));
  }
}

function wisteriaGate(): Plant {
  const plant = new Plant();
  const rnd = seeded(83);
  for (const side of [-1, 1]) {
    for (const deep of [-POSTS.deep, POSTS.deep]) plant.core.box(side * POSTS.half, -0.05, deep, POSTS.thick, GATE.height + 0.05, POSTS.thick, TIMBER);
    plant.core.box(side * POSTS.half, GATE.height, 0, 0.1, 0.12, POSTS.deep * 2 + 0.5, TIMBER);
  }
  for (const deep of [-POSTS.deep, 0, POSTS.deep]) plant.core.box(0, GATE.height + 0.12, deep, POSTS.half * 2 + 0.6, 0.1, 0.09, blend(TIMBER, 0xffffff, 0.08));
  plant.wear("smooth");
  for (const twist of [0, 2.6]) {
    const climb = Array.from({ length: 9 }, (_, i): Vec => {
      const [t, a] = [i / 8, twist + i * 0.95];
      const away = mix(0.17, 0.1, t);
      return [-POSTS.half + Math.cos(a) * away, mix(-0.05, GATE.height + 0.2, t), POSTS.deep + Math.sin(a) * away];
    });
    plant.core.tube(climb, climb.map((_, i) => mix(0.062, 0.03, i / 8)), 6, (_, side) => blend(STEM, 0x3a3028, (side % 2) * 0.25));
  }
  plant.wear(null);
  const masses = Array.from({ length: 7 }, (_, i): Mass => {
    const share = i / 6;
    return { center: [mix(-1.35, 1.3, share), GATE.height + mix(0.42, 0.3, share) + (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.3], radius: [0.42, mix(0.34, 0.24, share), mix(0.66, 0.52, share)] };
  });
  clothe(plant, masses, { shades: GREENS.linden, kind: "feather", size: 0.2, cover: 1.25, flex: 0.6 }, rnd);
  for (let i = 0; i < RACEMES.count; i += 1) {
    const x = mix(-1.55, 1.5, (i + rnd() * 0.8) / RACEMES.count);
    const z = [-0.58, 0.6, 0.16][i % 3]! + (rnd() - 0.5) * 0.12;
    hangRaceme(plant, x, z, i, rnd);
  }
  return plant;
}

function wildGrape(): Plant {
  const plant = new Plant();
  const rnd = seeded(59);
  const step = sizeStep(0.17);
  for (let cane = 0; cane < VINE.canes; cane += 1) {
    const share = cane / (VINE.canes - 1);
    const lean = mix(-VINE.half, VINE.half, share) * mix(0.8, 1, rnd());
    const top = VINE.height * (1 - 0.32 * (share * 2 - 1) ** 2) * mix(0.86, 1, rnd());
    const at = (t: number): Vec => [lean * t ** 0.62 + Math.sin(t * 5 + cane) * 0.1, top * t - 0.05, 0.035];
    plant.wear("smooth");
    plant.core.tube([0, 0.2, 0.45, 0.72, 1].map(at), [0.04, 0.032, 0.024, 0.016, 0.008], 5, (_, side) => blend(STEM, 0x3a3028, (side % 2) * 0.3));
    plant.wear("leafy");
    for (let i = 0; i < VINE.leaves; i += 1) {
      const t = mix(0.1, 1.02, (i + rnd()) / VINE.leaves);
      const [x, y] = at(t);
      const spread = mix(0.12, 0.4, Math.min(1, t * 1.6)) * mix(1, 0.55, Math.max(0, t - 0.7) / 0.3);
      const [east, up] = [(rnd() - 0.5) * 2, (rnd() - 0.5) * 2];
      const out = mix(0.06, 0.2, rnd());
      const light = 0.2 + 0.32 * t + (out - 0.06) * 2.2 + (rnd() - 0.5) * 0.16;
      const isTurning = t + rnd() * 0.5 > 1.14;
      plant.leaf(DETAILS[i % 4]!, "star", step - (rnd() < 0.35 ? 1 : 0), x + east * spread, Math.max(0.12, y + up * spread), out, east * 38, 34 + up * 14, 112, shadeAt(isTurning ? WINE : GREENS.plane, light), 0.35);
    }
  }
  return plant;
}

export const CLIMBER_RECIPES = {
  wisteria_gate: wisteriaGate,
  wild_grape: wildGrape,
} as const;
