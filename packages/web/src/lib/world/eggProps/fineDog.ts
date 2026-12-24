import { BodyForm } from "../bodyForm.ts";
import { Carver } from "../carver.ts";
import { LACQUER_CODE, type Vec } from "../sculptor.ts";
import { LIT, SIDES, TAU, turned } from "../shopJoinery.ts";
import { flame } from "./flames.ts";
import { legs } from "./stands.ts";

const [SEAT, TABLE] = [0.4, 0.55] as const;
const [COAT, EAR, HAT, BAND, INK, CHINA, COFFEE, PINE, WOOD, CHAR, EMBER] = [0xd98f35, 0x9a5f24, 0x4a3a33, 0x2a2224, 0x1b1a1e, 0xf5f2ea, 0x3a2012, 0xc79a63, 0x8a5b38, 0x1d1917, 0xff6a1c] as const;
const FUR = { color: COAT } as const;

function table(a: Carver): void {
  const sides = 28;
  const isBurnt = (angle: number) => Math.cos(angle - 3.6) > 0.55 || Math.cos(angle - 0.5) > 0.9;
  const edge = Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * TAU;
    return 0.205 - (isBurnt(angle) ? a.random() * 0.022 : 0);
  });
  const ring = (share: number, z: number): Vec[] => edge.map((radius, i) => [Math.cos((i / sides) * TAU) * radius * share, Math.sin((i / sides) * TAU) * radius * share, z]);
  const burnt = (reach: number) => (_: number, side: number) => isBurnt(((side + 0.5) / sides) * TAU) && reach > a.random() * 0.4;
  a.at([0, -0.13, 0], [0, 0, 0], () => {
    const rings = [[[0, 0, TABLE - 0.026] as Vec], ring(0.96, TABLE - 0.026), ring(1, TABLE - 0.02), ring(1, TABLE - 0.005), ring(0.975, TABLE), ring(0.84, TABLE), ring(0.7, TABLE), [[0, 0, TABLE] as Vec]];
    const shares = [0.4, 1, 1, 1, 0.8, 0.25, 0] as const;
    a.loft(rings, [0, 0, TABLE - 0.012], (row, side) => ({ color: burnt(shares[row]!)(row, side) ? (row === 5 ? 0x5b3a24 : CHAR) : PINE }), 30);
    turned(a, [[0.13, 0], [0.13, 0.014], [0.115, 0.026], [0.04, 0.045], [0.024, 0.09], [0.028, 0.28], [0.022, 0.42], [0.06, TABLE - 0.026]], [0, 0, 0], WOOD, 16, { smooth: 40 });
    for (const [angle, tall] of [[3.35, 0.05], [3.85, 0.066], [0.52, 0.042]] as const) flame(a, [Math.cos(angle) * 0.178, Math.sin(angle) * 0.178, TABLE - 0.004], tall * 0.28, tall, 1.6, EMBER, 6);
    for (let i = 0; i < 7; i += 1) {
      const [angle, reach] = [3.6 + (a.random() - 0.5) * 1.5, 0.13 + a.random() * 0.05];
      a.ball(0.003 + a.random() * 0.002, [Math.cos(angle) * reach, Math.sin(angle) * reach, TABLE + 0.001], EMBER, 1, LIT);
    }
  });
}

function mug(a: Carver): void {
  a.at([0.1, -0.185, TABLE], [0, 0, 0.5], () => {
    turned(a, [[0.028, 0], [0.031, 0.003], [0.032, 0.062], [0.0315, 0.0645], [0.0285, 0.0645], [0.028, 0.053]], [0, 0, 0], CHINA, 16, { smooth: 40, code: LACQUER_CODE });
    turned(a, [[0.0285, 0.0545], [0, 0.0545]], [0, 0, 0], COFFEE, 16, { code: LACQUER_CODE });
    a.tube([[0.0305, 0, 0.053], [0.05, 0, 0.05], [0.054, 0, 0.032], [0.045, 0, 0.0145], [0.03, 0, 0.0125]], 0.0052, CHINA, 7, { code: LACQUER_CODE });
  });
}

function dog(a: Carver): void {
  a.mirrored(() => {
    new BodyForm([
      [[0, 0.13, SEAT - 0.004], 0, 0], [[0, 0.13, SEAT + 0.006], 0.082, 0.072, 0.08], [[0, 0.128, SEAT + 0.07], 0.094, 0.082, 0.09], [[0, 0.12, SEAT + 0.17], 0.08, 0.066, 0.074],
      [[0, 0.108, SEAT + 0.26], 0.062, 0.052, 0.056], [[0, 0.1, SEAT + 0.32], 0.048, 0.044, 0.046], [[0, 0.1, SEAT + 0.35], 0, 0],
    ]).draw(a, 16, 2, FUR);
    new BodyForm([
      [[0, 0.21, 0.82], 0, 0], [[0, 0.198, 0.82], 0.06, 0.058, 0.056], [[0, 0.14, 0.825], 0.108, 0.1, 0.092], [[0, 0.075, 0.822], 0.108, 0.1, 0.09],
      [[0, 0.02, 0.812], 0.083, 0.076, 0.074], [[0, -0.022, 0.795], 0.06, 0.042, 0.052], [[0, -0.062, 0.786], 0.05, 0.032, 0.043], [[0, -0.09, 0.783], 0.03, 0.02, 0.028], [[0, -0.099, 0.783], 0, 0],
    ]).draw(a, 18, 2, FUR);
    a.ball(0.0195, [0, -0.087, 0.808], INK, 2, { stretch: [1.2, 0.8, 0.85], code: LACQUER_CODE });
  });
  for (const side of SIDES) {
    a.ball(0.0335, [side * 0.045, 0.0055, 0.858], 0xffffff, 3, { stretch: [0.92, 0.55, 1.08], turn: [-0.32, 0, side * 0.34] });
    a.ball(0.0092, [side * 0.043, -0.0158, 0.858], INK, 2, { stretch: [1, 0.55, 1] });
    a.tube([[side * 0.002, -0.0985, 0.774], [side * 0.022, -0.0925, 0.7665], [side * 0.044, -0.0665, 0.7705], [side * 0.057, -0.037, 0.785], [side * 0.063, -0.02, 0.8]], 0.0032, INK, 5);
    new BodyForm([[[side * 0.075, 0.1, 0.9], 0, 0], [[side * 0.1, 0.098, 0.885], 0.036, 0.016], [[side * 0.128, 0.096, 0.83], 0.043, 0.014], [[side * 0.13, 0.09, 0.77], 0.038, 0.014], [[side * 0.126, 0.086, 0.735], 0.02, 0.01], [[side * 0.125, 0.085, 0.727], 0, 0]], [0, 1, 0]).draw(a, 10, 2, { color: EAR });
    const paw: Vec = side > 0 ? [0.064, -0.165, TABLE + 0.034] : [-0.07, -0.12, TABLE + 0.018];
    const elbow: Vec = side > 0 ? [0.108, 0.01, 0.612] : [-0.105, 0, 0.607];
    new BodyForm([[[side * 0.05, 0.11, 0.69], 0, 0], [[side * 0.066, 0.095, 0.68], 0.03, 0.03], [elbow, 0.0245, 0.0245], [[(elbow[0] + paw[0]) / 2, (elbow[1] + paw[1]) / 2, (elbow[2] + paw[2]) / 2 - 0.004], 0.021, 0.021], [paw, 0.0245, 0.022], [[paw[0] - side * 0.004, paw[1] - 0.024, paw[2] - 0.004], 0, 0]]).draw(a, 10, 2, FUR);
    new BodyForm([[[side * 0.045, 0.1, SEAT + 0.04], 0, 0], [[side * 0.05, 0.075, SEAT + 0.036], 0.036, 0.034], [[side * 0.056, 0.01, SEAT + 0.026], 0.03, 0.028], [[side * 0.056, -0.018, SEAT - 0.03], 0.024, 0.024], [[side * 0.056, -0.018, SEAT - 0.1], 0.021, 0.023], [[side * 0.057, -0.034, SEAT - 0.135], 0.0265, 0.034, 0.024], [[side * 0.057, -0.036, SEAT - 0.157], 0, 0]]).draw(a, 10, 2, FUR);
  }
  a.at([0, 0.112, 0.914], [0.09, 0, 0], () => {
    turned(a, [[0.088, 0.002], [0.094, 0], [0.097, 0.005], [0.09, 0.0115], [0.066, 0.0105], [0.0655, 0.034], [0.0625, 0.056], [0.05, 0.075], [0.028, 0.083], [0, 0.085]], [0, 0, 0], HAT, 22, { smooth: 50 });
    turned(a, [[0.0668, 0.0105], [0.0676, 0.026], [0.065, 0.0275]], [0, 0, 0], BAND, 22, { smooth: 30 });
  });
  new BodyForm([[[0, 0.2, SEAT + 0.03], 0, 0], [[0, 0.215, SEAT + 0.04], 0.021, 0.021], [[0.02, 0.262, SEAT + 0.085], 0.018, 0.018], [[0.03, 0.265, SEAT + 0.145], 0.013, 0.013], [[0.026, 0.25, SEAT + 0.175], 0, 0]]).draw(a, 8, 2, FUR);
}

function thisIsFine(): Carver {
  const a = new Carver(894, 0.18);
  table(a);
  mug(a);
  legs(a, [[-0.095, 0.035], [0.095, 0.035], [-0.095, 0.225], [0.095, 0.225]], SEAT - 0.024, 0.017, WOOD);
  a.box([0.24, 0.24, 0.026], [0, 0.13, SEAT - 0.013], WOOD, 0.008);
  for (const side of SIDES) {
    a.box([0.018, 0.018, 0.36], [side * 0.105, 0.258, SEAT + 0.16], WOOD, 0.005, { turn: [-0.07, 0, 0] });
    a.box([0.012, 0.17, 0.014], [side * 0.095, 0.13, 0.14], WOOD, 0.004);
  }
  for (const z of [0.2, 0.305]) a.box([0.21, 0.014, 0.05], [0, 0.262 + (z - 0.16) * 0.07, SEAT + z], PINE, 0.005, { turn: [-0.07, 0, 0] });
  dog(a);
  return a;
}

export const FINE_DOG = { this_is_fine_dog: thisIsFine } as const;
