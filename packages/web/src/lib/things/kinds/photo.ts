import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, CALM, type Grip, type ThingSpec } from "../thing.ts";
import { PAPER, PIN } from "../thingSounds.ts";

export const PHOTO = { width: 0.19, height: 0.226, thickness: 0.005 } as const;
const STANDING = Math.PI / 2;
const behind = (side: number): Grip => ({ at: [side * 0.05, 0, 0.07], palm: [0, 1, 0], fingers: null, fold: 0.08 });
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: 0, motion: AT_REST };

export const photo: ThingSpec = {
  name: "Photo",
  model: "photo",
  afloat: CALM,
  isSolid: false,
  isPaper: true,
  isPinned: true,
  pieces: () => [{ asset: "photo", matrix: STILL }],
  paints: [0xffffff],
  halfLength: PHOTO.height / 2,
  rests: { put: rest, fallen: [rest] },
  body: boxBody([0, PHOTO.thickness / 2, 0], [PHOTO.width, PHOTO.thickness, PHOTO.height], 0.05, 0.9),
  carry: { type: "held", at: [-0.18, 1.2, 0.36], turn: [STANDING - 0.85, Math.PI, 0], hands: [behind(1), null], gaze: 0.15, view: { at: [-0.13, -0.09, 0.42], turn: [STANDING - 0.12, Math.PI + 0.1, 0.04] } },
  use: {
    type: "raise",
    start: "Show it",
    again: null,
    stop: "Lower it",
    seconds: 1,
    burnsOut: false,
    hold: () => ({ at: [-0.14, 1.5, 0.5], turn: [STANDING, 0, 0], hands: [behind(-1), null], gaze: 0, view: { at: [0, -0.02, 0.33], turn: [STANDING, Math.PI, 0] } }),
  },
  sound: (sounds, moment, loudness) => (moment === "put" ? sounds.play(PIN, loudness) : sounds.play(PAPER, loudness * 0.7)),
};

export const carvePhoto = () => ({
  photo: () => {
    const a = new Carver(1111, 0);
    a.box([PHOTO.width, PHOTO.height, PHOTO.thickness], [0, 0, PHOTO.thickness / 2], 0xfffcf4, 0.001);
    return a;
  },
});
