import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp, gripped } from "../poses.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, CALM, type Hold, type ThingSpec } from "../thing.ts";
import { SLOSH } from "../thingSounds.ts";

const HOOP = { radius: 0.2, along: 0.42 } as const;
const END = -0.24;
const RIGHT: Vec = [0, 0, -0.16];
const [inTheRight, inTheLeft] = [clasp(RIGHT, 0.013, [0, 1, 0], [-1, 0, 0]), clasp([0, 0, -0.075], 0.013, [0, -1, 0], [-1, 0, 0])];
const SWEEP = { from: 0.3, until: 0.8, turn: 1.1 } as const;
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: 0.012, motion: AT_REST };

export const HOOP_MIDDLE: Vec = [0, 0, HOOP.along];
export const isSwept = (beat: number): boolean => beat > 0.52 && beat < 0.75;

function sweeping(beat: number): Hold {
  const dip = beat < SWEEP.from ? Math.sin((beat / SWEEP.from) * Math.PI) : 0;
  const share = THREE.MathUtils.smoothstep(beat, SWEEP.from, SWEEP.until);
  const back = THREE.MathUtils.smoothstep(beat, SWEEP.until, 1);
  const turn: Vec = [-0.55 + dip * 1.35, SWEEP.turn * (share * 2 - 1) * (1 - back) * Math.min(1, beat * 6), Math.PI / 2];
  return { ...gripped([-0.1, 1.22 - dip * 0.12, 0.33], turn, RIGHT), hands: [inTheRight, inTheLeft], gaze: dip * 0.25, view: gripped([-0.2, -0.3, 0.56], [turn[0] + 0.15, 0.9 + turn[1] * 0.5, turn[2]], RIGHT) };
}

export const bubbleHoop: ThingSpec = {
  name: "Giant bubble hoop",
  model: "bubble_hoop",
  afloat: CALM,
  isSolid: false,
  pieces: () => [{ asset: "bubble_hoop", matrix: STILL }],
  paints: [0x4fb3e8, 0xf07fa5, 0x8ed06b],
  halfLength: 0.4,
  rests: { put: rest, fallen: [rest] },
  body: boxBody([0, 0, 0.2], [0.36, 0.05, 0.84], 0.2, 0.6),
  carry: { type: "held", ...gripped([-0.27, 0.86, 0.2], [-0.5, 0, Math.PI / 2], RIGHT), hands: [inTheRight, null], gaze: 0, view: gripped([-0.3, -0.36, 0.46], [-0.4, 0.15, Math.PI / 2], RIGHT) },
  use: { type: "raise", start: "Blow a giant bubble", again: "One more", stop: "Lower it", seconds: 2.2, burnsOut: false, hold: sweeping },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.play(SLOSH, loudness) : sounds.cue("ballKnock", loudness * 0.1)),
};

export const carveBubbleHoop = () => ({
  bubble_hoop: () => {
    const a = new Carver(1131, 0);
    a.tube([[0, -END, 0], [0, -(HOOP.along - HOOP.radius), 0]], 0.011, 0xffffff, 7, { paint: true });
    a.tube([[0, -END, 0], [0, 0.06, 0]], 0.0125, 0xfffaf0, 8);
    a.ring(HOOP.radius, 0.009, [0, -HOOP.along, 0], 0xffffff, 28, 6);
    for (let i = 0; i < 14; i += 1) {
      const angle = (i / 14) * Math.PI * 2;
      a.ball(0.013, [Math.cos(angle) * HOOP.radius, -HOOP.along + Math.sin(angle) * HOOP.radius, 0], 0xf7b733, 1);
    }
    return a;
  },
});
