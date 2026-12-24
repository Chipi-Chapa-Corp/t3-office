import { VINYL_TRACKS, type VinylTrackId } from "@t3-office/protocol";
import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

export const SLEEVE = 0.21;
const HALF = SLEEVE / 2;
const THICK = 0.008;
const INK = 0.0014;
const BLACK = 0x1b1c22;
const STEEL = 0xd5dade;
const PLATTER = 0.232;
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: 0, motion: AT_REST };

type Spot = readonly [across: number, up: number];
type Draw = (a: Carver) => void;

const disc = ([x, y]: Spot, radius: number, color: number, layer = 1): Draw => (a) => a.cylinder(radius, INK * layer, [x, y, 0], color, 0, 18);
const bar = ([x, y]: Spot, width: number, height: number, color: number, layer = 1, turn = 0): Draw => (a) => a.at([x, y, 0], [0, 0, turn], () => a.box([width, height, INK * layer * 2], [0, 0, 0], color));
const shape = (outline: readonly Spot[], color: number, layer = 1): Draw => (a) => a.plate(outline, INK * layer, [0, 0, 0], color);
const scatter = (spots: readonly Spot[], radius: number, color: number): Draw[] => spots.map((spot, i) => disc(spot, radius * (0.6 + (i % 3) * 0.3), color));
const keys = (white: number, black: number): Draw[] => [
  ...Array.from({ length: 8 }, (_, i) => bar([-0.084 + i * 0.024, -0.07], 0.022, 0.07, white)),
  ...[0, 1, 3, 4, 5].map((i) => bar([-0.072 + i * 0.024, -0.055], 0.012, 0.04, black, 2)),
];
const INVADER = ["..#...#..", "...###...", "..#####..", ".##.#.##.", ".#######.", ".#.#.#.#.", "...#.#..."];

const COVERS: Readonly<Record<VinylTrackId, { readonly back: number; readonly art: readonly Draw[] }>> = {
  new_year: { back: 0x233067, art: [shape([[-0.055, -0.04], [0.055, -0.04], [0.04, -0.02], [0.034, 0.03], [0.014, 0.056], [-0.014, 0.056], [-0.034, 0.03], [-0.04, -0.02]], 0xf3c14b), disc([0, -0.05], 0.013, 0xf3c14b), disc([0, 0.064], 0.01, 0xd9594c, 2), ...scatter([[-0.08, 0.07], [0.075, 0.05], [-0.075, 0], [0.08, -0.02], [-0.07, -0.08], [0.06, -0.085], [0.04, 0.085], [-0.03, 0.088]], 0.006, 0xfbeecb)] },
  lofi_chill: { back: 0xb9a5e0, art: [disc([0.03, 0.035], 0.042, 0xfdf0d0), shape([[-0.1, -0.1], [0.1, -0.1], [0.1, -0.03], [0.05, 0.005], [0.01, -0.04], [-0.045, 0.02], [-0.1, -0.05]], 0x5c4a8f, 2)] },
  november_snow: { back: 0xb7dcea, art: [shape([[-0.045, -0.075], [0.045, -0.075], [0.022, -0.03], [0.034, -0.03], [0.014, 0.015], [0.024, 0.015], [0, 0.07], [-0.024, 0.015], [-0.014, 0.015], [-0.034, -0.03], [-0.022, -0.03]], 0x2f6a5b), bar([0, -0.089], 0.2, 0.03, 0xffffff, 2), ...scatter([[-0.08, 0.075], [-0.06, 0.03], [0.07, 0.06], [0.08, 0], [-0.085, -0.03], [0.05, 0.09], [-0.03, 0.09]], 0.008, 0xffffff)] },
  bossa_cafe: { back: 0xf4d9a6, art: [disc([0, 0.02], 0.055, 0xe8703a), ...[0, 1, 2].map((i) => bar([0, -0.045 - i * 0.022], 0.2, 0.012, i % 2 ? 0x2f8f8a : 0x23616b, 2))] },
  jazz_blues: { back: 0x1f3a78, art: [disc([0.045, 0.045], 0.032, 0xf6d466), disc([0.058, 0.052], 0.028, 0x1f3a78, 2), ...keys(0xf7f2e6, BLACK)] },
  synth_drive: { back: 0x3b1d63, art: [disc([0, 0.025], 0.058, 0xff8a4c), ...[0, 1, 2].map((i) => bar([0, 0.012 - i * 0.016], 0.12, 0.004 + i * 0.002, 0x3b1d63, 2)), shape([[-0.095, -0.1], [0.095, -0.1], [0.012, -0.034], [-0.012, -0.034]], 0xff4fa0, 2), bar([0, -0.075], 0.006, 0.04, 0xfff0c2, 3)] },
  snowfall_piano: { back: 0x24505a, art: [...keys(0xf7f2e6, 0x24505a), ...scatter([[-0.07, 0.07], [-0.02, 0.04], [0.04, 0.075], [0.075, 0.03], [-0.08, 0.015], [0.015, 0.005], [0, 0.09]], 0.008, 0xffffff)] },
  funk_jam: { back: 0xc92f63, art: [disc([0, 0], 0.088, 0xf7a531), disc([0, 0], 0.066, 0xf25c54, 2), disc([0, 0], 0.044, 0xf9dc5c, 3), disc([0, 0], 0.022, 0xc92f63, 4)] },
  acoustic_cider: { back: 0xf3e4c4, art: [disc([-0.018, -0.012], 0.046, 0xc9402f), disc([0.018, -0.012], 0.046, 0xc9402f), bar([0, 0.045], 0.007, 0.03, 0x6b4426, 2, 0.2), shape([[0.006, 0.05], [0.03, 0.044], [0.05, 0.062], [0.026, 0.07]], 0x5f9a4b, 2)] },
  retro_arcade: { back: BLACK, art: [...INVADER.flatMap((line, row) => [...line].flatMap((cell, i) => (cell === "#" ? [bar([(i - 4) * 0.018, 0.054 - row * 0.018], 0.018, 0.018, 0x5fe08a)] : []))), bar([0, -0.088], 0.16, 0.006, 0xf25c54)] },
};

const FIXED = {
  isSolid: false,
  afloat: CALM,
  paints: [0xffffff],
  rests: { put: rest, fallen: [rest] },
  carry: { type: "held", at: [0, 1, 0.3], turn: [0, 0, 0], hands: [null, null], gaze: 0, view: { at: [0, 0, 0.5], turn: [0, 0, 0] } },
  use: { type: "fixed" },
  sound: (sounds, _moment, loudness) => sounds.playBookFlip(loudness),
} as const satisfies Partial<ThingSpec>;

const sleeveOf = (id: VinylTrackId, title: string): ThingSpec => ({
  ...FIXED,
  name: title,
  model: `sleeve_${id}`,
  pieces: () => [{ asset: `sleeve_${id}`, matrix: STILL }],
  halfLength: HALF,
  body: boxBody([0, HALF, 0], [SLEEVE, SLEEVE, 0.03], 0, 1),
});

export const records: Readonly<Record<string, ThingSpec>> = {
  turntable: {
    ...FIXED,
    name: "Turntable",
    model: "turntable",
    pieces: () => [{ asset: "turntable", matrix: STILL }],
    halfLength: PLATTER,
    body: boxBody([0.05, 0.03, 0], [0.56, 0.1, 0.48], 0, 1),
  },
  ...Object.fromEntries(VINYL_TRACKS.map(({ id, title }) => [`sleeve_${id}`, sleeveOf(id, title)])),
};

const carve = (draw: Draw) => () => {
  const a = new Carver(1431, 0);
  draw(a);
  return a;
};

const front: Vec = [0, -THICK / 2, HALF];

export const carveRecords = () => ({
  turntable: carve((a) => {
    a.ring(PLATTER, 0.007, [0, 0, 0], STEEL, 40, 6);
    a.cylinder(0.052, 0.004, [0, 0, 0], 0xf3e4c4, 0.001, 24);
  }),
  ...Object.fromEntries(
    Object.entries(COVERS).map(([id, { back, art }]) => [
      `sleeve_${id}`,
      carve((a) => {
        a.box([SLEEVE, THICK, SLEEVE], [0, 0, HALF], back, 0.001);
        a.at(front, [Math.PI / 2, 0, 0], () => art.forEach((draw) => draw(a)));
        a.at([0.022, 0.002, HALF], [Math.PI / 2, 0, 0], () => a.cylinder(HALF * 0.94, 0.002, [0, 0, 0], BLACK, 0, 28));
      }),
    ]),
  ),
});
