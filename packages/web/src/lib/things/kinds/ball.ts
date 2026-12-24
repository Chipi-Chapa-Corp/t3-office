import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp } from "../poses.ts";
import { AT_REST, CALM, type Hold, type ThingSpec } from "../thing.ts";

const RADIUS = 0.14;
const CLEARANCE = 0.002;
const PATCH = 0.038;
const PROUD = 0.012;
const SEAM = 0.006;
const ASIDE = 0.085;
const LEATHER = 0xe07a33;
const RUBBER = 0x3a2a26;
const CENTRE = new THREE.Matrix4();
const GOLDEN = (1 + Math.sqrt(5)) / 2;
const QUARTER = Math.PI / 2;
const rest = { roll: 0, lift: RADIUS, motion: AT_REST };

const AT_THE_CHEST: Hold = {
  at: [0, 1.06, 0.375],
  turn: [0, 0, 0],
  hands: [clasp([0, 0, 0], RADIUS + CLEARANCE, [-1, -0.25, -0.15]), clasp([0, 0, 0], RADIUS + CLEARANCE, [1, -0.25, -0.15])],
  gaze: 0,
  view: { at: [0, -0.34, 0.52], turn: [0, 0, 0] },
};
const OVERHEAD: Hold = {
  at: [0, 1.72, 0.3],
  turn: [-0.6, 0, 0],
  hands: [clasp([0, 0, 0], RADIUS + CLEARANCE, [-0.75, -0.25, -0.6], [0.5, 1, 0]), clasp([0, 0, 0], RADIUS + CLEARANCE, [0.75, -0.25, -0.6], [-0.5, 1, 0])],
  gaze: -0.22,
  view: { at: [0, 0.16, 0.56], turn: [-0.6, 0, 0] },
};

const shared = {
  isSolid: false,
  afloat: CALM,
  halfLength: RADIUS,
  rests: { put: rest, fallen: [rest] },
  carry: { type: "held", ...AT_THE_CHEST },
} as const;

export const ball: ThingSpec = {
  ...shared,
  name: "Ball",
  model: "ball",
  pieces: () => [{ asset: "ball", matrix: CENTRE }],
  paints: [0x2b3a67, 0xd8573f, 0x2f8f83],
  body: { type: "round", radius: RADIUS, bounce: 0.62, drag: 1.5 },
  use: { type: "throw", start: "Throw", speed: 9.5, loft: 1, aims: "people", windUp: OVERHEAD },
  sound: (sounds, moment, loudness) => {
    if (moment !== "step") sounds.cue("ballKnock", moment === "knock" ? loudness : loudness * 0.25);
  },
};

export const basketball: ThingSpec = {
  ...shared,
  name: "Basketball",
  model: "basketball",
  pieces: () => [{ asset: "basketball", matrix: CENTRE }],
  paints: [LEATHER],
  body: { type: "round", radius: RADIUS, bounce: 0.76, drag: 1.2 },
  dribble: { beside: [-0.33, 0.4], seenBeside: [-0.42, 1.45], hand: 0.86, radius: RADIUS, seconds: 0.56 },
  use: { type: "throw", start: "Shoot", speed: 9.5, loft: 1, aims: "hoop", windUp: OVERHEAD },
  sound: ball.sound,
};

function carveFootball(): Carver {
  const a = new Carver(911, 0.1);
  a.ball(RADIUS, [0, 0, 0], 0xf6f1e6, 3);
  for (const long of [-1, 1]) {
    for (const short of [-1, 1]) {
      for (const [x, y, z] of [[0, short, long * GOLDEN], [short, long * GOLDEN, 0], [long * GOLDEN, 0, short]] as const) {
        const [tilt, around] = [Math.acos(z / Math.hypot(1, GOLDEN)), Math.atan2(y, x)];
        const out = (RADIUS - PROUD) / Math.hypot(1, GOLDEN);
        a.cylinder(PATCH, PROUD, [x * out, y * out, z * out], 0xffffff, 0.004, 5, { turn: [0, tilt, around], paint: true });
      }
    }
  }
  return a;
}

function carveBasketball(): Carver {
  const a = new Carver(912, 0.1);
  const seam = (at: Vec, turn: Vec) => a.ring(Math.sqrt(RADIUS ** 2 - at[0] ** 2), SEAM, at, RUBBER, 24, 4, turn);
  a.ball(RADIUS, [0, 0, 0], LEATHER, 3);
  seam([0, 0, 0], [0, 0, 0]);
  for (const x of [-ASIDE, 0, ASIDE]) seam([x, 0, 0], [0, QUARTER, 0]);
  return a;
}

export const carveBall = () => ({ ball: carveFootball, basketball: carveBasketball });
