import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { clasp } from "../poses.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

const RADIUS = 0.046;
const LEFT_AFTER = [1, 0.8, 0.55, 0] as const;
const BITES = LEFT_AFTER.length - 1;
const TAKEN_AT = 0.4;
const rest = { roll: 0, lift: RADIUS * 0.9, motion: AT_REST };
const palm = clasp([0, 0, 0], RADIUS, [-0.5, -0.75, -0.45]);
const shrunk = LEFT_AFTER.map((share) => (share === 0 ? null : new THREE.Matrix4().makeScale(share, share, share)));

export const tomato: ThingSpec = {
  name: "Tomato",
  model: "tomato",
  isSolid: false,
  afloat: CALM,
  pieces: ({ step, beat }) => [{ asset: "tomato", matrix: shrunk[Math.max(0, beat < TAKEN_AT ? step - 1 : step)]! }],
  paints: [0xd6382c, 0xe04a2f, 0xe8842c],
  halfLength: RADIUS,
  rests: { put: rest, fallen: [rest] },
  body: { type: "round", radius: RADIUS * 0.9, bounce: 0.15, drag: 3.4 },
  carry: { type: "held", at: [-0.2, 1.08, 0.34], turn: [0, 0, 0], hands: [palm, null], gaze: 0, view: { at: [-0.17, -0.17, 0.44], turn: [0, 0, 0] } },
  use: {
    type: "consume",
    start: "Bite",
    portions: BITES,
    seconds: 0.75,
    isMeal: true,
    leftover: null,
    hold: { at: [0, 1.555, 0.24], turn: [0.3, 0, 0], hands: [palm, null], gaze: 0.12, view: { at: [-0.02, -0.1, 0.2], turn: [0.3, 0, 0] } },
  },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.cue("bite", loudness) : sounds.cue("ballKnock", loudness * 0.08)),
};

export const carveTomato = () => ({
  tomato: () => {
    const a = new Carver(961, 0.05);
    a.ball(RADIUS, [0, 0, 0], 0xffffff, 3, { stretch: [1, 1, 0.88], paint: true });
    a.cylinder(0.004, 0.018, [0, 0, RADIUS * 0.8], 0x5c7a35, 0, 5);
    for (let i = 0; i < 5; i += 1) a.leaf(0.036, 0.012, [0, 0, RADIUS * 0.86], [-0.15, 0, (i / 5) * Math.PI * 2], 0x6d9a40, 0x4f7f36, 0);
    return a;
  },
});
