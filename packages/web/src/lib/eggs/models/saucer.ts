import type { Recipes } from "../../venues/venue.ts";
import { blade, BodyForm, oval, ribbon } from "../../world/bodyForm.ts";
import { Carver } from "../../world/carver.ts";
import { CHROME_CODE, LACQUER_CODE, unit, type Vec } from "../../world/sculptor.ts";
import { LIT, SIDES, TAU, UP } from "../../world/shopJoinery.ts";

const ROUND = 24;
const LAMPS = 12;
const [HULL, SEAM, TRIM, DOME, BEAM, WARM] = [[0x93a1b1, 0x8593a5, 0xa1adbb], 0x3d4855, 0xd9e2ea, 0x3fb9bd, 0x6fe39d, [0xf2a93a, 0xe5702a]] as const;
const PROFILE: readonly (readonly [radius: number, height: number, kind: "panel" | "groove" | "trim"])[] = [
  [0.84, 0.42, "trim"], [0.96, 0.396, "panel"], [1.42, 0.3, "groove"], [1.47, 0.286, "panel"], [2.18, 0.05, "trim"], [2.29, -0.008, "groove"], [2.29, -0.13, "trim"],
  [2.2, -0.19, "panel"], [1.0, -0.43, "trim"], [0.9, -0.51, "trim"], [0.62, -0.49, "trim"],
];
const SEAMS = [3, 7] as const;

const swung = (angle: number, radius: number, height: number): Vec => [Math.cos(angle) * radius, Math.sin(angle) * radius, height];

function saucer(): Carver {
  const a = new Carver(9211, 0.5);
  const tones = Array.from({ length: ROUND }, () => HULL[Math.floor(a.random() * HULL.length)]!);
  a.loft(PROFILE.map(([radius, height]) => Array.from({ length: ROUND }, (_, i) => swung((i / ROUND) * TAU, radius, height))), [0, 0, 0], (row, side) => {
    const kind = PROFILE[row]![2];
    if (kind === "trim") return { color: TRIM, code: CHROME_CODE };
    return kind === "groove" ? { color: SEAM } : { color: tones[(side - (side % 4) + row * 5) % ROUND]!, code: LACQUER_CODE };
  }, 34);
  for (let i = 0; i < ROUND; i += 2) {
    const angle = (i / ROUND) * TAU;
    for (const first of SEAMS) {
      const [inner, outer] = [PROFILE[first]!, PROFILE[first + 1]!];
      const lift = inner[1] > 0 ? 0.004 : -0.004;
      ribbon(a, [swung(angle, inner[0], inner[1] + lift), swung(angle, outer[0], outer[1] + lift)], () => [0, 0, 1], 0.016, { color: SEAM }, [0, 0, 0]);
    }
  }
  a.lathe([[0.83, 0.4], [0.81, 0.58], [0.68, 0.78], [0.42, 0.93], [0, 0.99]], [0, 0, 0], DOME, 15, { smooth: 180, isOpen: true, glow: true });
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * TAU;
    ribbon(a, [swung(angle, 0.842, 0.4), swung(angle, 0.822, 0.583), swung(angle, 0.69, 0.79), swung(angle, 0.425, 0.944), swung(angle, 0.2, 0.978)], () => unit([Math.cos(angle), Math.sin(angle), 0.6]), 0.026, { color: TRIM, code: CHROME_CODE }, [0, 0, 0.4]);
  }
  a.lathe([[0.24, 0.945], [0.2, 1.02], [0.03, 1.06], [0.016, 1.2]], [0, 0, 0], TRIM, 8, { smooth: 75, isOpen: true, code: CHROME_CODE });
  a.ball(0.055, [0, 0, 1.23], 0xe8402f, 1, LIT);
  for (let i = 0; i < LAMPS; i += 1) {
    a.at([0, 0, -0.07], [0, 0, ((i + 0.5) / LAMPS) * TAU], () => a.lathe([[0.075, -0.02], [0.056, 0.028], [0, 0.05]], [2.275, 0, 0], WARM[i % 2]!, 6, { turn: [0, UP, 0], isOpen: true, smooth: 180, glow: true }));
  }
  a.lathe([[0.62, -0.49], [0.5, -0.585], [0, -0.635]], [0, 0, 0], BEAM, 14, { smooth: 180, isOpen: true, glow: true });
  for (let i = 0; i < 3; i += 1) {
    const at = swung(((i + 0.25) / 3) * TAU, 1.72, -0.27);
    a.lathe([[0.3, 0.02], [0.27, -0.11], [0.12, -0.2]], at, HULL[1], 9, { smooth: 60, isOpen: true, code: LACQUER_CODE });
    a.lathe([[0.12, -0.2], [0, -0.225]], at, DOME, 9, { smooth: 180, isOpen: true, glow: true });
  }
  return a;
}

const [HIDE, BLACK, PINK, ROSE, HORN, HOOF] = [{ color: 0xf4f0e6 }, { color: 0x26262b }, { color: 0xe9a9a0 }, { color: 0xc9786f }, 0xe2d3ae, { color: 0x3a3230 }] as const;

function limb(a: Carver, side: number, [hip, knee, ankle, toe]: readonly [Vec, Vec, Vec, Vec], thigh: number): void {
  const put = ([x, y, z]: Vec): Vec => [side * x, y, z];
  const middle = (from: Vec, to: Vec, share: number): Vec => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, from[2] + (to[2] - from[2]) * share];
  const [ax, ay, az] = middle(ankle, toe, 0.42);
  new BodyForm([
    [put([hip[0] - 0.02, hip[1], hip[2] + 0.09]), 0, 0],
    [put(hip), thigh * 0.62, thigh],
    [put(knee), 0.046, 0.05],
    [put(middle(knee, ankle, 0.6)), 0.034, 0.037],
    [put(middle(ankle, toe, 0.44)), 0.03, 0.034],
    [put([ax, ay - 0.012, az - 0.04]), 0, 0],
  ]).draw(a, 6, 1, HIDE);
  new BodyForm([[put([ax, ay, az + 0.002]), 0, 0], [put([ax, ay, az]), 0.037, 0.042], [put([ax, ay - 0.012, az - 0.066]), 0.041, 0.052, 0.036], [put([ax, ay - 0.013, az - 0.069]), 0, 0]]).draw(a, 6, 1, HOOF, 65);
}

function cow(): Carver {
  const a = new Carver(9212, 0.35);
  const barrel = new BodyForm([
    [[0, 0.565, 0.12], 0, 0], [[0, 0.54, 0.11], 0.11, 0.09, 0.12], [[0, 0.42, 0.08], 0.195, 0.165, 0.18], [[0, 0.2, 0.05], 0.225, 0.175, 0.225],
    [[0, -0.05, 0.05], 0.232, 0.17, 0.24], [[0, -0.28, 0.07], 0.198, 0.17, 0.215], [[0, -0.4, 0.09], 0.125, 0.12, 0.15], [[0, -0.455, 0.09], 0, 0],
  ]);
  const head = new BodyForm([
    [[0, -0.485, 0.435], 0, 0], [[0, -0.51, 0.43], 0.078, 0.062, 0.07], [[0, -0.585, 0.405], 0.1, 0.078, 0.095], [[0, -0.665, 0.366], 0.084, 0.066, 0.088],
    [[0, -0.725, 0.343], 0.078, 0.058, 0.074], [[0, -0.78, 0.324], 0.092, 0.062, 0.073], [[0, -0.835, 0.314], 0.077, 0.05, 0.06], [[0, -0.858, 0.31], 0, 0],
  ]);
  a.at([0, 0.13, 0.05], [0, 0, 0], () => {
    a.mirrored(() => {
      barrel.draw(a, 12, 1, HIDE);
      new BodyForm([[[0, -0.18, 0.06], 0, 0], [[0, -0.22, 0.09], 0.17, 0.15, 0.2], [[0, -0.38, 0.2], 0.115, 0.125, 0.16], [[0, -0.48, 0.32], 0.086, 0.07, 0.115], [[0, -0.55, 0.375], 0, 0]]).draw(a, 8, 1, HIDE);
      head.draw(a, 12, 1, (row, side) => (row > 3 ? PINK : side > 3 && side < 8 ? HIDE : BLACK));
      a.ball(0.12, [0, 0.27, -0.165], PINK.color, 1, { stretch: [1.05, 1.1, 0.66] });
    });
    const patch = (y: number, around: number, along: number, wide: number, seed: number) =>
      barrel.pad(a, barrel.whereY(y), around, oval(10, along, wide, (turn) => 1 + 0.17 * Math.sin(turn * 2 + seed) + 0.13 * Math.sin(turn * 3 + seed * 3)), 0.01, BLACK, 0.004, [0.7]);
    patch(0.33, 0.37, 0.72, 0.14, 0.4);
    patch(-0.08, 0.29, 0.62, 0.1, 2.1);
    patch(0.07, 0.7, 0.85, 0.12, 1.2);
    patch(0.44, 0.72, 0.4, 0.09, 5.3);
    for (const [i, side] of ([1, -1] as const).entries()) {
      limb(a, side, [[0.11, -0.25, -0.02], [0.135, -0.36 + i * 0.07, -0.24], [0.14, -0.24 + i * 0.05, -0.41], [0.142, -0.16 + i * 0.07, -0.51]], 0.105);
      limb(a, side, [[0.1, 0.34, 0], [0.145, 0.42 - i * 0.07, -0.23], [0.15, 0.47 - i * 0.05, -0.43], [0.15, 0.53 - i * 0.03, -0.53]], 0.155);
      a.ball(0.0325, [side * 0.083, -0.592, 0.438], 0xfdfcf6, 2, { stretch: [0.72, 1, 1.12] });
      a.ball(0.0175, [side * 0.1015, -0.6, 0.438], 0x17181c, 1, { stretch: [0.55, 1.1, 1.25] });
      a.tube([[side * 0.066, -0.565, 0.488], [side * 0.09, -0.59, 0.492], [side * 0.1, -0.622, 0.478]], 0.0085, BLACK.color, 4);
      blade(a, [[[side * 0.07, -0.525, 0.45], 0.02], [[side * 0.13, -0.53, 0.45], 0.042], [[side * 0.19, -0.545, 0.43], 0.034], [[side * 0.225, -0.55, 0.412], 0]], [0, 0.35, 0.94], [0, -0.94, 0.35], 0.012, BLACK);
      blade(a, [[[side * 0.085, -0.54, 0.452], 0.01], [[side * 0.13, -0.545, 0.4495], 0.026], [[side * 0.18, -0.556, 0.432], 0.02], [[side * 0.205, -0.558, 0.42], 0]], [0, 0.35, 0.94], [0, -0.94, 0.35], 0.006, PINK);
      new BodyForm([[[side * 0.04, -0.51, 0.475], 0, 0], [[side * 0.046, -0.51, 0.485], 0.018, 0.018], [[side * 0.075, -0.515, 0.525], 0.012, 0.012], [[side * 0.082, -0.53, 0.56], 0, 0]], [0, 1, 0]).draw(a, 6, 1, { color: HORN });
      a.ball(0.0125, [side * 0.04, -0.838, 0.336], ROSE.color, 1, { stretch: [0.9, 0.5, 0.75] });
      for (const y of [0.225, 0.315]) a.lathe([[0.015, 0], [0.011, -0.036], [0, -0.043]], [side * 0.045, y, -0.225], ROSE.color, 5, { smooth: 80, isOpen: true });
    }
    a.ball(0.026, [0, -0.829, 0.274], 0x5b2a2c, 1, { stretch: [1, 0.72, 0.8] });
    for (const [x, turn] of [[-0.02, -0.5], [0.024, 0.4], [0, 0]] as const) blade(a, [[[x, -0.505, 0.49], 0.018], [[x * 1.4, -0.55, 0.507], 0.02], [[x * 1.7, -0.595, 0.489], 0]], [Math.cos(turn), Math.sin(turn), 0], [0, 0, 1], 0.012, HIDE);
    a.tube([[0, 0.535, 0.2], [0.004, 0.6, 0.215], [0.02, 0.645, 0.15], [0.045, 0.655, 0.03], [0.06, 0.64, -0.08]], 0.0135, HIDE.color, 5);
    new BodyForm([[[0.058, 0.642, -0.06], 0, 0], [[0.06, 0.64, -0.08], 0.018, 0.018], [[0.066, 0.632, -0.15], 0.032, 0.032], [[0.06, 0.616, -0.225], 0, 0]]).draw(a, 5, 1, BLACK);
  });
  return a;
}

export const SAUCER_PIECES = { saucer, saucer_cow: cow } satisfies Recipes;
