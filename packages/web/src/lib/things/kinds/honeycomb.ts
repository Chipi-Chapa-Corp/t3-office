import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { clasp } from "../poses.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

const LENGTH = 0.13;
const WIDTH = 0.09;
const THICK = 0.026;
const WAX = 0xffd87a;
const HONEY = [0xc9760f, 0xb5620a, 0xdb8c1c] as const;
const CELL = { radius: 0.0083, apart: 0.0168, proud: 0.0006 } as const;
const LEFT_AFTER = [1, 0.74, 0.48, 0.22] as const;
const BITES = LEFT_AFTER.length;
const TAKEN_AT = 0.4;
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: 0, motion: AT_REST };
const assetAfter = (bites: number) => (bites === 0 ? "honeycomb" : `honeycomb#${bites}`);
const palm = clasp([0, THICK / 2, LENGTH / 2 - 0.02], 0.03, [-0.5, -0.75, 0.3]);

export const honeycomb: ThingSpec = {
  name: "Honeycomb",
  model: "honeycomb",
  isSolid: false,
  afloat: CALM,
  pieces: ({ step, beat }) => {
    const shown = Math.max(0, beat < TAKEN_AT ? step - 1 : step);
    return LEFT_AFTER.map((_, bites) => ({ asset: assetAfter(bites), matrix: bites === shown ? STILL : null }));
  },
  paints: [WAX],
  halfLength: LENGTH / 2,
  rests: { put: rest, fallen: [rest] },
  body: boxBody([0, THICK / 2, 0], [WIDTH, THICK, LENGTH], 0.05, 0.95),
  carry: { type: "held", at: [-0.2, 1.08, 0.34], turn: [-0.35, 0, 0], hands: [palm, null], gaze: 0, view: { at: [-0.17, -0.17, 0.44], turn: [-0.85, 0, 0] } },
  use: {
    type: "consume",
    start: "Bite",
    portions: BITES,
    isMeal: true,
    leftover: null,
    seconds: 0.9,
    hold: { at: [0, 1.53, 0.26], turn: [0.35, 0, 0], hands: [palm, null], gaze: 0.12, view: { at: [-0.02, -0.12, 0.22], turn: [0.5, 0, 0] } },
  },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.cue("bite", loudness * 0.6) : sounds.cue("ballKnock", loudness * 0.06)),
};

function carveAfter(bites: number): Carver {
  const a = new Carver(1031, 0.05);
  const length = LENGTH * LEFT_AFTER[bites]!;
  const front = -LENGTH / 2;
  a.box([WIDTH, length, THICK], [0, front + length / 2, THICK / 2], WAX, 0.005);
  for (let row = 0; row * CELL.apart * 0.87 < length - 0.02; row += 1) {
    for (let k = -2; k <= 2; k += 1) {
      const x = (k + (row % 2) / 2 - 0.25) * CELL.apart;
      const honey = HONEY[(row * 2 + k + 4) % 3]!;
      a.cylinder(CELL.radius, THICK + CELL.proud * 2, [x, front + 0.012 + row * CELL.apart * 0.87, -CELL.proud], honey, 0, 6);
    }
  }
  return a;
}

export const carveHoneycomb = () => Object.fromEntries(LEFT_AFTER.map((_, bites) => [assetAfter(bites), () => carveAfter(bites)]));
