import { oval, print, ribbon } from "../../world/bodyForm.ts";
import { Carver } from "../../world/carver.ts";
import { CHROME_CODE, GLOW_CODE, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { SIDES, TAU, UP } from "../../world/shopJoinery.ts";
import { RUNE_GATE } from "../joints.ts";

const STRING = 1.1;

export function balloon(): Carver {
  const a = new Carver(9261, 0);
  const wave = Array.from({ length: 8 }, (_, i): Vec => {
    const share = i / 7;
    const ease = Math.sin(share * Math.PI);
    return [Math.sin(share * 7.5) * 0.02 * ease, Math.cos(share * 5.2) * 0.014 * ease, share * STRING];
  });
  a.tube(wave, 0.0024, 0xf4efe4, 3, { smooth: 130 });
  a.tube([[0, 0, STRING - 0.002], [0.011, 0.004, STRING + 0.001], [0.002, -0.0095, STRING + 0.004], [-0.0095, 0.004, STRING + 0.002]], 0.0024, 0xf4efe4, 3, { isClosed: true });
  const skin = { smooth: 80, isOpen: true, code: LACQUER_CODE } as const;
  a.lathe([[0.004, -0.004], [0.021, -0.0245], [0.0065, -0.001]], [0, 0, STRING], 0xb5141c, 10, skin);
  a.lathe([[0.0062, -0.002], [0.0125, 0.007], [0.012, 0.02], [0.062, 0.08], [0.117, 0.156], [0.147, 0.236], [0.146, 0.304], [0.113, 0.363], [0.06, 0.395], [0, 0.404]], [0, 0, STRING], 0xd8202a, 18, skin);
  return a;
}

export function bullet(): Carver {
  const a = new Carver(9262, 0);
  a.at([0, 0, 0], [UP, 0, 0], () => {
    a.lathe([[0.0125, -0.036], [0.015, -0.032], [0.0136, -0.026], [0.015, -0.021], [0.015, 0.002], [0.0124, 0.021], [0.006, 0.0345], [0, 0.038]], [0, 0, 0], 0xe39a55, 9, { smooth: 60, code: CHROME_CODE });
    for (const [back, radius, thick] of [[0.13, 0.026, 0.0032], [0.29, 0.038, 0.0026], [0.5, 0.05, 0.002]] as const) a.tube(Array.from({ length: 12 }, (_, i): Vec => [Math.cos((i / 12) * TAU) * radius, Math.sin((i / 12) * TAU) * radius, -back]), thick, 0xcfe6ee, 3, { smooth: 130, isClosed: true });
  });
  for (let i = 0; i < 3; i += 1) {
    const [angle, from] = [(i / 3) * TAU + 0.4, 0.055 + i * 0.012];
    a.tube([[Math.cos(angle) * 0.011, from, Math.sin(angle) * 0.011], [Math.cos(angle) * 0.018, from + 0.2, Math.sin(angle) * 0.018], [Math.cos(angle) * 0.026, from + 0.36, Math.sin(angle) * 0.026]], 0.0011, 0xcfe6ee, 3, { smooth: 130 });
  }
  return a;
}

export function stain(): Carver {
  const a = new Carver(9263, 0);
  const splat = (at: readonly [number, number], reach: number, points: number, seed: number, layers: readonly (readonly [share: number, height: number, color: number])[]) => {
    const outline = oval(points, reach, reach * 0.82, (turn) => 0.76 + 0.14 * Math.sin(turn * 3 + seed) + 0.1 * Math.sin(turn * 5 + seed * 2));
    a.loft([...layers.map(([share, height]) => outline.map(([x, y]): Vec => [at[0] + x * share, at[1] + y * share, height])), [[at[0], at[1], layers.at(-1)![1]]]], [at[0], at[1], -1], (row) => ({ color: layers[row]![2], code: GLOW_CODE }), 180);
  };
  splat([0, 0], 0.31, 22, 0.7, [[1, 0.001, 0x176b40], [0.93, 0.005, 0x2ba463], [0.66, 0.007, 0x5fd592], [0.36, 0.008, 0xbff5cf]]);
  for (const [x, y, reach, seed] of [[0.27, 0.17, 0.045, 1], [-0.28, -0.14, 0.036, 2.2], [0.2, -0.24, 0.028, 3], [-0.18, 0.25, 0.04, 4.4], [-0.31, 0.08, 0.02, 5], [0.33, -0.05, 0.019, 6]] as const) splat([x, y], reach, 7, seed, [[1, 0.001, 0x1f8a52], [0.75, 0.005, 0x5fd592]]);
  return a;
}

const [TIMBER, PALE, ROOT, ROPE, EMBER, IRON] = [0x7a5736, 0x99734a, 0x5d4129, 0xb59a68, 0xff7a24, 0x33363c] as const;

export function gate(): Carver {
  const a = new Carver(9264, 0.25);
  const { middle: [, height], radius } = RUNE_GATE;
  const around = (angle: number, reach: number, y: number): Vec => [Math.cos(angle) * reach, y, height + Math.sin(angle) * reach];
  const segments = 21;
  for (let strand = 0; strand < 3; strand += 1) {
    const knots = Array.from({ length: segments }, () => 1 + (a.random() - 0.5) * 0.16);
    const rows = Array.from({ length: segments + 1 }, (_, i): Vec[] => {
      const angle = (i / segments) * TAU;
      const twist = angle * 3 + (strand / 3) * TAU;
      const [reach, y, thick] = [radius + 0.105 + Math.cos(twist) * 0.043, Math.sin(twist) * 0.043, 0.052 * knots[i % segments]!];
      return Array.from({ length: 5 }, (__, k) => around(angle, reach + Math.cos((k / 5) * TAU) * thick, y + Math.sin((k / 5) * TAU) * thick));
    });
    const tones = [TIMBER, PALE, ROOT] as const;
    a.loft(rows, [0, 0, height], () => ({ color: tones[strand]! }), 85);
  }
  for (const turn of [0.32, 0.93, 2.21, 2.82, 3.7, 5.72]) {
    a.tube(Array.from({ length: 8 }, (_, k) => around(turn, radius + 0.105 + Math.cos((k / 8) * TAU) * 0.1, Math.sin((k / 8) * TAU) * 0.1)), 0.022, ROPE, 4, { smooth: 130, isClosed: true });
  }
  for (let i = 0; i < 5; i += 1) {
    const turn = [0.62, 1.57, 2.52, 0, 3.14][i]!;
    a.at(around(turn, radius + 0.105, -0.098), [0, UP - turn, 0], () => {
      a.box([0.1, 0.04, 0.12], [0, 0.005, 0], IRON, 0, { taper: 0.92 });
      const strokes = [[[-0.02, -0.035], [-0.02, 0.035], [0.022, 0.008]], [[0, -0.035], [0, 0.035]], [[-0.024, -0.03], [0, 0.034], [0.024, -0.03]], [[-0.02, 0.034], [0.02, 0], [-0.02, -0.034]], [[0.02, 0.034], [-0.018, 0.005], [0.018, -0.034]]][i]!;
      ribbon(a, strokes.map(([x, z]): Vec => [x!, -0.0165, z!]), () => [0, -1, 0], 0.0065, { color: EMBER, code: GLOW_CODE }, [0, 1, 0]);
      if (i % 3 === 1) ribbon(a, [[-0.024, -0.017, 0.012], [0.024, -0.017, -0.012]], () => [0, -1, 0], 0.0065, { color: EMBER, code: GLOW_CODE }, [0, 1, 0]);
    });
  }
  for (const side of SIDES) {
    for (const [foot, depth, top, thick] of [[0.62, -0.2, 0.62, 0.078], [0.68, 0.18, 0.68, 0.075]] as const) {
      const rise: readonly Vec[] = [[side * foot, depth, 0], [side * foot * 0.99, depth * 0.8, 0.1], [side * (foot + 0.02), depth * 0.55, top * 0.5], [side * Math.sqrt(Math.max(0.02, (radius + 0.13) ** 2 - (height - top) ** 2)), depth * 0.5, top]];
      const girth = [1.35, 1, 0.82, 0.5];
      a.loft([...rise.map(([x, y, z], row) => Array.from({ length: 6 }, (_, k): Vec => {
        const reach = thick * girth[row]! * (k % 2 ? 1.1 : 0.94);
        return [x + Math.cos((k / 6) * TAU) * reach, y + Math.sin((k / 6) * TAU) * reach, z];
      })), [[rise[3]![0], rise[3]![1], top + 0.05]]], rise[1]!, () => ({ color: ROOT }), 80);
    }
  }
  for (let i = 0; i < 4; i += 1) {
    const side = i % 2 ? 1 : -1;
    a.ball(0.055 + a.random() * 0.045, [side * (0.34 + (i / 4) * 0.5), (a.random() - 0.5) * 0.5, 0.018], i % 3 ? 0x6b6a64 : 0x7f7d74, 1, { stretch: [1.2, 1, 0.62], rough: 0.14, turn: [0, 0, i] });
  }
  return a;
}

const [COVER, FADED, RED, INK, PAPER] = [0xd9d8d0, 0xc4c3bc, 0xc02a2c, 0x25282f, 0xe9ddbd] as const;

export function almanac(): Carver {
  const a = new Carver(9265, 0.05);
  const [wide, tall, deep] = [0.21, 0.28, 0.02];
  a.box([wide - 0.007, deep - 0.0045, tall - 0.008], [0.0015, 0, tall / 2], PAPER);
  const dog = 0.024;
  const cover = (corner: number): Vec[] => [[-wide / 2, 0, 0.001], [wide / 2 - 0.001, 0, 0.0], [wide / 2, 0, tall - corner], [wide / 2 - corner, 0, tall], [-wide / 2, 0, tall - 0.001]];
  for (const [y, corner] of [[-deep / 2, dog], [deep / 2, 0.004]] as const) {
    const out = Math.sign(y);
    const at = (depth: number): Vec[] => cover(corner).map(([x, , z]) => [x, y + depth * out, z]);
    a.loft([[[0, y - 0.0025 * out, tall / 2]], at(-0.0025), at(0), [[0, y, tall / 2]]], [0, y - 0.001 * out, tall / 2], () => ({ color: COVER, code: LACQUER_CODE }), 30);
  }
  a.box([0.0032, deep, tall - 0.002], [-wide / 2 + 0.0006, 0, tall / 2], FADED, 0.0014);
  a.loft([[[wide / 2 - dog, -deep / 2 + 0.0004, tall]], [[wide / 2 - dog + 0.0005, -deep / 2 - 0.0002, tall], [wide / 2 - 0.0005, -deep / 2 - 0.0002, tall - dog], [wide / 2 - dog + 0.001, -deep / 2 - 0.0036, tall - dog + 0.001]], [[wide / 2 - dog + 0.004, -deep / 2 - 0.001, tall - dog + 0.004]]], [wide / 2 - dog, 0, tall - dog], () => ({ color: PAPER }), 30);
  const face = -deep / 2 - 0.0002;
  const band = (y: number, low: number, high: number) => a.box([wide - 0.002, 0.0014, high - low], [0, y, (low + high) / 2], RED, 0, { code: LACQUER_CODE });
  band(face, 0.172, 0.243);
  print(a, "SPORTS", 0.027, [0, face - 0.0014, 0.2245], COVER, 0.0024);
  print(a, "ALMANAC", 0.0215, [0, face - 0.0014, 0.1885], COVER, 0.0021);
  print(a, "GRAYS", 0.0135, [-0.045, face - 0.0006, 0.256], INK, 0.0014);
  print(a, "1950 / 2000", 0.0145, [0, face - 0.0006, 0.157], INK, 0.0015);
  const disc = (x: number, z: number, radius: number, squash: number, color: number) => a.lathe([[radius, 0], [0, 0.0012]], [x, face + 0.0004, z], color, 14, { turn: [UP, 0, 0], stretch: [1, squash, 1], isOpen: true, smooth: 80 });
  disc(-0.052, 0.09, 0.033, 1, 0xdcc48e);
  disc(0.052, 0.09, 0.037, 0.62, 0x9a5426);
  const mark = (path: readonly (readonly [number, number])[], color: number) => ribbon(a, path.map(([x, z]): Vec => [x, face - 0.0014, z]), () => [0, -1, 0], 0.0012, { color }, [0, 1, 0]);
  for (const side of SIDES) mark([-1, 0, 1].map((t) => [-0.052 + side * (0.012 + t * t * 0.011), 0.09 + t * 0.022] as const), RED);
  mark([[0.034, 0.09], [0.07, 0.09]], COVER);
  for (const x of [0.043, 0.052, 0.061]) mark([[x, 0.084], [x, 0.096]], COVER);
  band(-face, 0.221, 0.251);
  return a;
}
