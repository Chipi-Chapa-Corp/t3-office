import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { clasp } from "../poses.ts";
import { boxBody, onItsSide } from "../spots.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

const HEIGHT = 0.17;
const GIRTH = 0.06;
const INK = 0x1b1a26;
const BLUSH = 0xf0a0a8;
const SIDES = [-1, 1] as const;
const BELLY = 0.046;
const palm = clasp([0, BELLY, 0], BELLY, [-0.4, -0.8, -0.5]);
const rest = { roll: 0, lift: 0, motion: AT_REST };

type Animal = "cat" | "bear" | "duck" | "rabbit";

const NAMES: Readonly<Record<Animal, string>> = { cat: "Plush Moon Cat", bear: "Plush bear", duck: "Plush duck", rabbit: "Plush rabbit" };
const FURS: Readonly<Record<Animal, readonly number[]>> = {
  cat: [0x2b2c45, 0x4a3f63],
  bear: [0xb9794a, 0xe0b98a, 0x8f5a3c],
  duck: [0xf6cf4e, 0xfbe59a],
  rabbit: [0xf3e6df, 0xe7b3bd, 0xa9b8dc],
};

function plushOf(animal: Animal): ThingSpec {
  const model = `plush_${animal}`;
  return {
    name: NAMES[animal],
    model,
    afloat: CALM,
    isSolid: false,
    pieces: ({ swing: [side, ahead] }) => [{ asset: model, matrix: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(ahead * 0.3, 0, side * 0.3)) }],
    paints: FURS[animal],
    halfLength: GIRTH,
    rests: { put: rest, fallen: onItsSide(GIRTH, 0.05) },
    body: boxBody([0, HEIGHT / 2, 0], [GIRTH * 2, HEIGHT, GIRTH * 2], 0.42, 0.7),
    carry: { type: "held", at: [-0.12, 1.06, 0.27], turn: [-0.1, 0.15, 0], hands: [palm, null], gaze: 0, view: { at: [-0.17, -0.37, 0.42], turn: [0, 0.35, 0] } },
    use: { type: "throw", start: "Toss", speed: 7, loft: 0.9, aims: "people", windUp: null },
    sound: (sounds, moment, loudness) => sounds.cue("ballKnock", loudness * (moment === "take" ? 0.05 : 0.12)),
  };
}

export const plushes: Readonly<Record<string, ThingSpec>> = { plush_cat: plushOf("cat"), plush_bear: plushOf("bear"), plush_duck: plushOf("duck"), plush_rabbit: plushOf("rabbit") };

const FUR = { paint: true } as const;
const WHITE = 0xffffff;

function body(a: Carver): void {
  a.ball(0.05, [0, 0, 0.046], WHITE, 2, { ...FUR, stretch: [1, 0.86, 0.98] });
  a.ball(0.047, [0, -0.004, 0.118], WHITE, 2, { ...FUR, stretch: [1.08, 0.95, 0.95] });
  a.ball(0.031, [0, -0.026, 0.046], 0xfff4e2, 1, { stretch: [1, 0.72, 1.1] });
}

function face(a: Carver, muzzle: number): void {
  for (const side of SIDES) {
    a.ball(0.0062, [side * 0.02, -0.045, 0.125], INK, 1);
    a.ball(0.008, [side * 0.032, -0.036, 0.108], BLUSH, 1, { stretch: [1, 0.4, 0.7] });
  }
  a.ball(0.013, [0, -0.043, 0.108], muzzle, 1, { stretch: [1.25, 0.7, 0.85] });
  a.ball(0.0045, [0, -0.054, 0.113], INK, 1, { stretch: [1.3, 0.7, 0.8] });
}

function limbs(a: Carver): void {
  for (const side of SIDES) {
    a.ball(0.019, [side * 0.05, -0.012, 0.062], WHITE, 1, { ...FUR, stretch: [0.85, 0.9, 1.45] });
    a.ball(0.021, [side * 0.03, -0.04, 0.018], WHITE, 1, { ...FUR, stretch: [0.95, 1.35, 0.85] });
  }
}

const ANIMALS: Readonly<Record<Animal, (a: Carver) => void>> = {
  cat: (a) => {
    limbs(a);
    face(a, 0xfff4e2);
    for (const side of SIDES) a.box([0.03, 0.014, 0.036], [side * 0.03, 0, 0.162], WHITE, 0.003, { ...FUR, turn: [0, side * 0.35, 0], taper: 0.2 });
    a.tube([[0.015, 0.04, 0.02], [0.038, 0.062, 0.03], [0.049, 0.058, 0.07], [0.038, 0.052, 0.095]], 0.0095, WHITE, 7, FUR);
    a.ball(0.013, [0, -0.047, 0.078], 0xf3bf52, 1, { stretch: [1, 0.5, 1] });
  },
  bear: (a) => {
    limbs(a);
    face(a, 0xfff4e2);
    for (const side of SIDES) a.ball(0.018, [side * 0.037, 0, 0.157], WHITE, 1, { ...FUR, stretch: [1, 0.6, 1] });
    for (const side of SIDES) a.ball(0.012, [side * 0.013, -0.045, 0.08], 0xd4544a, 1, { stretch: [1.2, 0.5, 0.8] });
  },
  duck: (a) => {
    for (const side of SIDES) {
      a.ball(0.024, [side * 0.05, 0.004, 0.05], WHITE, 1, { ...FUR, stretch: [0.5, 1.25, 0.9] });
      a.ball(0.019, [side * 0.024, -0.036, 0.008], 0xf08a34, 1, { stretch: [1, 1.4, 0.45] });
      a.ball(0.0065, [side * 0.022, -0.043, 0.129], INK, 1);
    }
    a.ball(0.018, [0, -0.05, 0.111], 0xf08a34, 1, { stretch: [1.35, 1.1, 0.42] });
    a.ball(0.012, [0, 0.004, 0.165], WHITE, 1, { ...FUR, stretch: [0.6, 0.6, 1.2] });
  },
  rabbit: (a) => {
    limbs(a);
    face(a, 0xfff4e2);
    for (const side of SIDES) {
      a.ball(0.017, [side * 0.024, 0.004, 0.19], WHITE, 1, { ...FUR, stretch: [0.8, 0.5, 2.1] });
      a.ball(0.01, [side * 0.024, -0.004, 0.19], BLUSH, 1, { stretch: [0.7, 0.4, 2.3] });
    }
    a.ball(0.018, [0, 0.046, 0.03], WHITE, 1, FUR);
  },
};

export const carvePlushes = () =>
  Object.fromEntries(
    Object.entries(ANIMALS).map(([animal, draw], i) => [
      `plush_${animal}`,
      () => {
        const a = new Carver(1060 + i, 0.05);
        body(a);
        draw(a);
        return a;
      },
    ]),
  );
