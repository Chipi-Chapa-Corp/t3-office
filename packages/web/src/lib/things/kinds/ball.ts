import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

const RADIUS = 0.14;
const PATCH = 0.038;
const PROUD = 0.012;
const CENTRE = new THREE.Matrix4();
const GOLDEN = (1 + Math.sqrt(5)) / 2;
const rest = { roll: 0, lift: RADIUS, motion: AT_REST };

export const ball: ThingSpec = {
  name: "Ball",
  model: "ball",
  isSolid: false,
  afloat: CALM,
  pieces: () => [{ asset: "ball", matrix: CENTRE }],
  paints: [0x2b3a67, 0xd8573f, 0x2f8f83],
  halfLength: RADIUS,
  rests: { put: rest, fallen: [rest] },
  body: { type: "round", radius: RADIUS, bounce: 0.62, drag: 1.5 },
  carry: {
    type: "held",
    at: [0, 1.06, 0.36],
    turn: [0, 0, 0],
    hands: [[-RADIUS - 0.01, -0.03, 0], [RADIUS + 0.01, -0.03, 0]],
    gaze: 0,
    view: { at: [0, -0.34, 0.52], turn: [0, 0, 0] },
  },
  use: { type: "throw", start: "Throw", speed: 9.5, loft: 1, aims: "people" },
  sound: (sounds, moment, loudness) => sounds.playBallKnock(moment === "knock" ? loudness : loudness * 0.25),
};

export const carveBall = () => ({
  ball: () => {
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
  },
});
