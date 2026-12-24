import type { VoiceName } from "./voices.ts";

type Spot = readonly [along: number, aside: number];

export interface GuitarModel {
  readonly name: string;
  readonly voice: VoiceName;
  readonly scale: number;
  readonly bridge: number;
  readonly depth: number;
  readonly outline: readonly Spot[];
  readonly joint: number;
  readonly neck: readonly [atNut: number, atBody: number];
  readonly frets: number;
  readonly pegs: readonly [left: number, right: number];
  readonly head: readonly [length: number, width: number];
  readonly face: "spruce" | "cedar" | "koa" | "painted" | "burst";
  readonly side: number;
  readonly fretboard: number;
  readonly fittings: "flat top" | "solid" | "arch top" | "bass";
  readonly paints: readonly number[];
}

const mirrored = (half: readonly Spot[]): readonly Spot[] => [...half, ...half.toReversed().map(([along, aside]): Spot => [along, -aside])];

const DREADNOUGHT = mirrored([[-0.27, 0.05], [-0.262, 0.115], [-0.225, 0.168], [-0.16, 0.187], [-0.09, 0.182], [-0.02, 0.148], [0.045, 0.128], [0.11, 0.134], [0.165, 0.137], [0.198, 0.112], [0.21, 0.05]]);
const CLASSICAL = mirrored([[-0.255, 0.045], [-0.243, 0.11], [-0.205, 0.158], [-0.145, 0.176], [-0.085, 0.164], [-0.03, 0.126], [0.025, 0.11], [0.085, 0.12], [0.14, 0.131], [0.182, 0.115], [0.204, 0.074], [0.21, 0.03]]);
const UKULELE = mirrored([[-0.135, 0.025], [-0.128, 0.058], [-0.106, 0.084], [-0.07, 0.092], [-0.035, 0.083], [-0.008, 0.064], [0.022, 0.056], [0.052, 0.064], [0.08, 0.07], [0.102, 0.058], [0.112, 0.022]]);
const HOLLOW = mirrored([[-0.235, 0.04], [-0.226, 0.11], [-0.19, 0.17], [-0.125, 0.195], [-0.055, 0.178], [0.005, 0.14], [0.055, 0.134], [0.11, 0.15], [0.165, 0.158], [0.205, 0.136], [0.212, 0.098], [0.188, 0.062], [0.165, 0.032]]);
const SOLID: readonly Spot[] = [
  [-0.205, 0.05], [-0.196, 0.11], [-0.16, 0.152], [-0.105, 0.157], [-0.045, 0.128], [0.015, 0.108], [0.075, 0.121], [0.135, 0.148], [0.19, 0.15], [0.21, 0.125], [0.19, 0.088], [0.14, 0.058], [0.118, 0.03],
  [0.118, -0.03], [0.128, -0.062], [0.155, -0.09], [0.168, -0.12], [0.15, -0.142], [0.105, -0.137], [0.05, -0.115], [-0.01, -0.113], [-0.075, -0.138], [-0.135, -0.158], [-0.18, -0.145], [-0.204, -0.1], [-0.21, -0.04],
];
const BASS: readonly Spot[] = SOLID.map(([along, aside]) => [along > 0.1 && aside > 0.05 ? along * 1.24 : along * 1.08, aside * 1.02]);

const ROSEWOOD = 0x3a2620;
const MAPLE = 0xd8b27a;
const NATURAL = [0xffffff] as const;

export const GUITAR_MODELS = {
  dreadnought: { name: "Acoustic guitar", voice: "dreadnought", scale: 0.6, bridge: -0.115, depth: 0.1, outline: DREADNOUGHT, joint: 0.21, neck: [0.021, 0.027], frets: 18, pegs: [3, 3], head: [0.15, 0.036], face: "spruce", side: 0x6e3f28, fretboard: ROSEWOOD, fittings: "flat top", paints: NATURAL },
  classical_guitar: { name: "Classical guitar", voice: "classical", scale: 0.6, bridge: -0.12, depth: 0.085, outline: CLASSICAL, joint: 0.21, neck: [0.025, 0.03], frets: 17, pegs: [3, 3], head: [0.16, 0.036], face: "cedar", side: 0x55301f, fretboard: 0x2b1c18, fittings: "flat top", paints: NATURAL },
  electric_guitar: { name: "Electric guitar", voice: "solid", scale: 0.59, bridge: -0.105, depth: 0.042, outline: SOLID, joint: 0.13, neck: [0.02, 0.026], frets: 21, pegs: [6, 0], head: [0.155, 0.032], face: "painted", side: 0xffffff, fretboard: MAPLE, fittings: "solid", paints: [0xb8322d, 0x7fb6b0, 0x23262e, 0xe8dcc0, 0x2f5f8f] },
  hollow_guitar: { name: "Semi-hollow guitar", voice: "hollow", scale: 0.58, bridge: -0.1, depth: 0.052, outline: HOLLOW, joint: 0.165, neck: [0.02, 0.026], frets: 21, pegs: [3, 3], head: [0.16, 0.038], face: "burst", side: 0x7a2318, fretboard: ROSEWOOD, fittings: "arch top", paints: NATURAL },
  bass_guitar: { name: "Bass guitar", voice: "bass", scale: 0.76, bridge: -0.125, depth: 0.042, outline: BASS, joint: 0.15, neck: [0.019, 0.029], frets: 20, pegs: [4, 0], head: [0.18, 0.036], face: "burst", side: 0x2a1a14, fretboard: ROSEWOOD, fittings: "bass", paints: NATURAL },
  ukulele: { name: "Ukulele", voice: "ukulele", scale: 0.34, bridge: -0.062, depth: 0.056, outline: UKULELE, joint: 0.112, neck: [0.017, 0.021], frets: 12, pegs: [2, 2], head: [0.095, 0.03], face: "koa", side: 0x8a4e28, fretboard: ROSEWOOD, fittings: "flat top", paints: NATURAL },
} as const satisfies Readonly<Record<string, GuitarModel>>;

export type GuitarKind = keyof typeof GUITAR_MODELS;

export const NECK_RISE = 0.012;

export function nutOf({ bridge, scale }: GuitarModel): number {
  return bridge + scale;
}

export function fretAt(model: GuitarModel, fret: number): number {
  return nutOf(model) - model.scale * (1 - 2 ** (-fret / 12));
}

export function lengthOf(model: GuitarModel): readonly [tail: number, top: number] {
  return [Math.min(...model.outline.map(([along]) => along)), nutOf(model) + model.head[0]];
}
