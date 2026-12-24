import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp } from "../poses.ts";
import { AT_REST, CALM, THROW_AWAY, type ThingSpec } from "../thing.ts";

const RADIUS = 0.058;
const HEART = 0.022;
const FLESH = RADIUS - HEART;
const CREAM = 0xf6ecc4;
const LEFT_AFTER = [1, 0.76, 0.52, 0.28, 0] as const;
const BITES = LEFT_AFTER.length - 1;
const TAKEN_AT = 0.4;
const CENTRE = new THREE.Matrix4();
const rest = { roll: 0, lift: FLESH, motion: AT_REST };
const assetAfter = (bites: number) => (bites === 0 ? "apple" : `apple#${bites}`);
const palm = clasp([0, 0, 0], RADIUS * 0.95, [-0.5, -0.75, -0.45]);

export const apple: ThingSpec = {
  name: "Apple",
  model: "apple",
  isSolid: false,
  afloat: CALM,
  pieces: ({ step, beat }) => {
    const shown = Math.max(0, beat < TAKEN_AT ? step - 1 : step);
    return LEFT_AFTER.map((_, bites) => ({ asset: assetAfter(bites), matrix: bites === shown ? CENTRE : null }));
  },
  paints: [0xc9362f, 0xd94f38, 0xa9bf45, 0xb92f3a],
  halfLength: RADIUS,
  rests: { put: rest, fallen: [rest] },
  body: { type: "round", radius: FLESH, bounce: 0.3, drag: 3 },
  carry: { type: "held", at: [-0.2, 1.08, 0.34], turn: [0, 0, 0], hands: [palm, null], gaze: 0, view: { at: [-0.17, -0.17, 0.44], turn: [0, 0, 0] } },
  use: {
    type: "consume",
    start: "Bite",
    portions: BITES,
    isMeal: true,
    leftover: THROW_AWAY,
    seconds: 0.75,
    hold: { at: [0, 1.555, 0.24], turn: [0.3, 0, 0], hands: [palm, null], gaze: 0.12, view: { at: [-0.02, -0.1, 0.2], turn: [0.3, 0, 0] } },
  },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.cue("bite", loudness) : sounds.cue("ballKnock", loudness * 0.12)),
};

function carveAfter(bites: number): Carver {
  const a = new Carver(921, 0.06);
  const share = LEFT_AFTER[bites]!;
  a.lathe([[0, -0.034], [0.02, -0.032], [0.013, -0.01], [0.013, 0.012], [0.02, 0.03], [0, 0.031]], [0, 0, 0], CREAM, 9, { smooth: 80 });
  a.tube([[0, 0, 0.026], [0.004, 0, 0.046], [0.013, 0, 0.062]], 0.0035, 0x6a4a2c, 5);
  a.leaf(0.045, 0.024, [0.005, 0, 0.046], [0.5, 0.4, 0.6], 0x7fae4b, 0x4f7f36, 0);
  if (share === 0) return a;
  const arc = share * Math.PI * 2;
  const segments = Math.ceil(20 * share);
  const around = Array.from({ length: segments + (bites === 0 ? 0 : 1) }, (_, i): Vec => {
    const angle = (i / segments) * arc;
    return [Math.cos(angle) * HEART, Math.sin(angle) * HEART, 0];
  });
  a.tube(around, FLESH, 0xffffff, 14, { isClosed: bites === 0, paint: true, smooth: 80 });
  if (share < 1) {
    for (const angle of [0, arc]) a.ball(FLESH * 0.97, [Math.cos(angle) * HEART, Math.sin(angle) * HEART, 0], CREAM, 2, { stretch: [0.9, 0.9, 0.97] });
  }
  return a;
}

export const carveApple = () => Object.fromEntries(LEFT_AFTER.map((_, bites) => [assetAfter(bites), () => carveAfter(bites)]));
