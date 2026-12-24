import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, CALM, type Grip, type ThingSpec } from "../thing.ts";
import { SHUTTER } from "../thingSounds.ts";
import { PHOTO } from "./photo.ts";

const WIDTH = 0.21;
const HEIGHT = 0.16;
const DEPTH = 0.1;
const FRONT = -DEPTH / 2;
const LENS = { up: 0.075, radius: 0.043, out: 0.05 } as const;
const BULB = { aside: 0.062, up: 0.132 } as const;
const beside = (side: number, ahead = 1): Grip => ({ at: [(side * WIDTH) / 2, 0.06, 0], palm: [-side, 0, 0], fingers: [0, 0.2, ahead], fold: 0.2 });
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: 0, motion: AT_REST };

export const LENS_AT: Vec = [0, LENS.up, DEPTH / 2 + LENS.out + 0.01];
export const BULB_AT: Vec = [BULB.aside, BULB.up, DEPTH / 2 + 0.03];
export const SLOT_AT: Vec = [0, 0.012, DEPTH / 2 + 0.06];

export const instantCamera: ThingSpec = {
  name: "Instant camera",
  model: "instant_camera",
  afloat: CALM,
  isSolid: false,
  pieces: () => [{ asset: "instant_camera", matrix: STILL }],
  paints: [0xf2a93b, 0x58b6a6, 0xef7f8f],
  halfLength: WIDTH / 2,
  rests: { put: rest, fallen: [rest] },
  body: boxBody([0, HEIGHT / 2, 0], [WIDTH, HEIGHT, DEPTH], 0.15, 0.7),
  carry: { type: "held", at: [0, 1.25, 0.34], turn: [0, 0, 0], hands: [beside(-1), beside(1)], gaze: 0.05, view: { at: [0, -0.34, 0.46], turn: [0, 0, 0] } },
  use: {
    type: "snap",
    start: "Take a photo",
    turn: "Selfie",
    stop: "Turn it back",
    seconds: 2.2,
    hold: { at: [-0.12, 1.4, 0.58], turn: [0.08, Math.PI - 0.12, 0], hands: [beside(1, -1), null], gaze: -0.05, view: { at: [-0.05, -0.08, 0.7], turn: [0.1, Math.PI, 0] } },
  },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.play(SHUTTER, loudness) : sounds.cue("ballKnock", loudness * 0.18)),
};

export const carveInstantCamera = () => ({
  instant_camera: () => {
    const a = new Carver(1101, 0.1);
    const [ink, cream, silver] = [0x2b2f3a, 0xfff4de, 0xd9dde2];
    const forwards: Vec = [Math.PI / 2, 0, 0];
    a.box([WIDTH, DEPTH, HEIGHT * 0.62], [0, 0, HEIGHT * 0.31], cream, 0.014);
    a.box([WIDTH - 0.012, DEPTH - 0.016, HEIGHT * 0.42], [0, 0.004, HEIGHT * 0.79], 0xffffff, 0.02, { paint: true });
    a.box([PHOTO.width * 0.92, 0.006, 0.01], [0, FRONT - 0.001, SLOT_AT[1]], ink, 0.002);
    for (const [i, tone] of [0xe2483d, 0xf7b733, 0x3aa7a0, 0x4a7fd0].entries()) a.box([0.008, 0.003, HEIGHT * 0.62 - 0.03], [-0.077 + i * 0.008, FRONT - 0.001, HEIGHT * 0.31 + 0.012], tone);
    a.at([0, FRONT, LENS.up], forwards, () => {
      a.cylinder(LENS.radius + 0.006, 0.02, [0, 0, 0], silver, 0.004, 20);
      a.cylinder(LENS.radius, LENS.out, [0, 0, 0], ink, 0.006, 20);
      a.lathe([[LENS.radius * 0.72, LENS.out], [LENS.radius * 0.5, LENS.out + 0.007], [0, LENS.out + 0.01]], [0, 0, 0], 0x35507a, 20, { smooth: 60 });
      a.ball(0.007, [-0.013, 0.013, LENS.out + 0.006], 0xffffff, 1, { stretch: [1, 1, 0.4] });
    });
    a.box([0.062, 0.012, 0.034], [BULB.aside, FRONT + 0.002, BULB.up], silver, 0.004);
    a.box([0.05, 0.006, 0.024], [BULB.aside, FRONT - 0.005, BULB.up], 0xfffdf0, 0.003, { glow: true });
    a.box([0.036, 0.012, 0.024], [-0.058, FRONT + 0.002, BULB.up], ink, 0.004);
    a.cylinder(0.011, 0.012, [-0.072, -0.01, HEIGHT - 0.004], 0xe2483d, 0.003, 12);
    a.tube([[-WIDTH / 2, 0, 0.12], [-WIDTH / 2 - 0.03, 0.01, 0.06], [-WIDTH / 2 - 0.028, 0.02, 0.012], [-WIDTH / 2 - 0.004, 0.02, 0.02]], 0.004, 0x9c5b34, 5, { smooth: 60 });
    return a;
  },
});
