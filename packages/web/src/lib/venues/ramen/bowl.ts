import { Carver } from "../../world/carver.ts";
import { blend, LACQUER_CODE, PAINT_CODE, type Vec } from "../../world/sculptor.ts";
import { LIT } from "../../world/shopJoinery.ts";
import { bambooShoot, cornKernel, fishCake, GLOSSY, halfEgg, noodleStrand, porkSlice, scallionRing, scattered, seaweedSheet } from "../kitchen/ingredients.ts";

const TAU = Math.PI * 2;
export const SURFACE = 0.268;
export const BOWL_INSIDE = [[0, 0.075], [0.25, 0.1], [0.37, 0.18], [0.43, 0.268], [0.468, 0.356]] as const;
const BROTH_REACH = 0.424;
const GOLD = 0xd9ad5a;
const INSIDE = 0xf3e6cd;
const RINGS = [0, 0.13, 0.23, 0.31, 0.375, BROTH_REACH] as const;
const FLAT: Vec = [0, 0, 0];

const carve = (seed: number, reach: number, draw: (a: Carver) => void) => (): Carver => {
  const a = new Carver(seed, reach);
  draw(a);
  return a;
};

function goldBand(a: Carver): void {
  const at = (height: number) => 0.4745 + (height - 0.29) * 0.345;
  for (const height of [0.262, 0.322]) a.lathe([[at(height - 0.0045), height - 0.0045], [at(height + 0.0045), height + 0.0045]], FLAT, GOLD, 32, { ...GLOSSY, isOpen: true });
  for (let i = 0; i < 20; i += 1) {
    const turn = (i / 20) * TAU;
    a.quad(0.03, 0.03, [Math.cos(turn) * at(0.292), Math.sin(turn) * at(0.292), 0.292], GOLD, { ...GLOSSY, turn: [0, Math.PI / 4, turn + Math.PI / 2] });
  }
}

export const DISHES = {
  bowl: carve(1201, 0.5, (a) => {
    a.lathe([[0.19, 0], [0.196, 0.032], [0.178, 0.04], [0.27, 0.066], [0.362, 0.126], [0.425, 0.204], [0.468, 0.29], [0.488, 0.348]], FLAT, 0xffffff, 32, { smooth: 60, paint: true, isOpen: true });
    a.lathe([[0.488, 0.348], [0.489, 0.357], [0.48, 0.362], [0.468, 0.356]], FLAT, GOLD, 32, { ...GLOSSY, isOpen: true });
    a.lathe(BOWL_INSIDE.toReversed(), FLAT, INSIDE, 32, { ...GLOSSY, isOpen: true });
    goldBand(a);
  }),
  broth: carve(1202, 0.5, (a) => {
    const sides = 32;
    const rows = RINGS.map((r) => Array.from({ length: sides + 1 }, (_, i): Vec => {
      const angle = (i / sides) * TAU;
      return [Math.cos(angle) * r, Math.sin(angle) * r, SURFACE + (r === BROTH_REACH ? 0.007 : 0.002 * Math.sin(angle * 3 + r * 20))];
    }));
    a.sheet(rows, FLAT, (row) => ({ color: blend(0xffffff, 0x9a7a66, (row / (RINGS.length - 2)) ** 1.6), code: PAINT_CODE }), 80);
    scattered(a, 20, BROTH_REACH * 0.96, (x, y) => {
      const r = 0.008 + a.random() ** 2 * 0.026;
      a.lathe([[r, 0], [r * 0.75, 0.004], [0, 0.004]], [x, y, SURFACE + 0.003], blend(0xf6b43a, 0xfff0c0, a.random() * 0.7), 7, { ...GLOSSY, isOpen: true });
    });
  }),
  noodles: carve(1205, 0.5, (a) => {
    a.at(FLAT, [0, 0, 0.5], () => {
      const lanes = 17;
      for (let lane = 0; lane < lanes; lane += 1) {
        const y = (lane / (lanes - 1) - 0.5) * 0.6;
        const reach = Math.sqrt(0.355 ** 2 - y * y);
        const [phase, bow] = [lane * 0.55 + a.random() * 0.7, 0.03 + a.random() * 0.05];
        noodleStrand(a, Array.from({ length: 8 }, (_, k): Vec => {
          const t = k / 7;
          return [(t * 2 - 1) * reach, y * (1 - 0.18 * Math.cos(t * TAU)) + 0.018 * Math.sin(t * 8 + phase), SURFACE - 0.02 + bow * Math.sin(t * Math.PI) ** 0.6 + 0.012 * Math.sin(t * 8 + phase + 1.4)];
        }));
      }
      for (let loop = 0; loop < 8; loop += 1) {
        const [turn, r, lift] = [-0.5 + loop * 0.17, 0.12 + (loop % 4) * 0.028, SURFACE + 0.022 + (loop % 3) * 0.014];
        noodleStrand(a, Array.from({ length: 9 }, (_, k): Vec => {
          const angle = turn + (k / 8) * 3.6;
          return [0.05 + Math.cos(angle) * r * 1.3, -0.04 + Math.sin(angle) * r * 0.85, lift + 0.02 * Math.sin(k * 1.1) - (k === 0 || k === 8 ? 0.03 : 0)];
        }));
      }
    });
  }),
  pork_slice: carve(1206, 0.3, (a) => porkSlice(a, FLAT, FLAT)),
  egg_half: carve(1207, 0, (a) => halfEgg(a, FLAT, FLAT)),
  seaweed_sheet: carve(1208, 0, (a) => seaweedSheet(a, FLAT, FLAT, [0.27, 0.42])),
  fish_cake: carve(1209, 0, (a) => fishCake(a, FLAT, FLAT)),
  bamboo_shoot: carve(1210, 0, (a) => bambooShoot(a, FLAT, FLAT)),
  scallion_pinch: carve(1211, 0.15, (a) => scattered(a, 18, 0.105, (x, y) => scallionRing(a, [x, y, 0.045 - Math.hypot(x, y) * 0.35 + a.random() * 0.02]))),
  corn_pinch: carve(1212, 0.15, (a) => scattered(a, 17, 0.095, (x, y) => cornKernel(a, [x, y, 0.045 - Math.hypot(x, y) * 0.35 + a.random() * 0.012]))),
  butter: carve(1213, 0, (a) => {
    a.lathe([[0.13, 0], [0.1, 0.012], [0, 0.014]], FLAT, 0xf2ae1e, 16, { ...GLOSSY, isOpen: true, stretch: [1.2, 0.9, 1] });
    a.box([0.15, 0.14, 0.07], [-0.01, 0, 0.044], 0xffc93a, 0.016, { ...GLOSSY, turn: [0.12, 0.08, 0.5] });
  }),
  chili_threads: carve(1214, 0, (a) => {
    for (let i = 0; i < 16; i += 1) {
      const [x, y, turn] = [(a.random() - 0.5) * 0.1, (a.random() - 0.5) * 0.1, a.random() * TAU];
      a.tube([-1, -0.2, 0.5, 1].map((t): Vec => [x + Math.cos(turn) * t * 0.09, y + Math.sin(turn) * t * 0.09 + 0.02 * Math.sin(t * 5 + i), 0.05 * (1 - t * t) + a.random() * 0.02]), 0.0042, blend(0x9c1c14, 0xe23c1c, a.random()), 3, GLOSSY);
    }
  }),
  moon: carve(1216, 0, (a) => {
    a.ball(0.1, FLAT, 0xf6efcf, 2, LIT);
    for (const [turn, up, r] of [[0.4, 0.3, 0.03], [1.5, -0.2, 0.022], [2.6, 0.5, 0.018], [3.7, 0.1, 0.034], [5.1, -0.4, 0.024], [5.4, 0.45, 0.016]] as const) {
      const flat = Math.sqrt(1 - up * up);
      a.ball(r, [Math.cos(turn) * flat * 0.096, Math.sin(turn) * flat * 0.096, up * 0.096], 0xd8cfae, 1, { ...LIT, stretch: [1 - 0.6 * Math.abs(Math.cos(turn) * flat), 1 - 0.6 * Math.abs(Math.sin(turn) * flat), 1 - 0.6 * Math.abs(up)] });
    }
  }),
  tray: carve(1215, 0.4, (a) => {
    const [w, d, h, tin] = [0.86, 0.72, 0.36, 0xd5dadb];
    a.box([w - 0.05, d - 0.05, 0.02], [0, 0, 0.16], 0xaeb5b8);
    for (const s of [-1, 1]) {
      a.box([0.034, d, h], [(s * (w - 0.034)) / 2, 0, h / 2], tin, 0.012, { code: LACQUER_CODE });
      a.box([w, 0.034, h], [0, (s * (d - 0.034)) / 2, h / 2], tin, 0.012, { code: LACQUER_CODE });
    }
  }),
} as const;
