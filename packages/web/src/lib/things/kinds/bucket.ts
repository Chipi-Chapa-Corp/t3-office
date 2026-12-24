import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp } from "../poses.ts";
import { boxBody, onItsSide } from "../spots.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";
import { SLOSH } from "../thingSounds.ts";

const WHITE = 0xffffff;
const STEEL = 0xc9cfd6;
const WATER = 0x8fd3ea;
const CLOTH = 0xf6e3b4;
const RIM = 0.13;
const HEIGHT = 0.23;
const GRIP: Vec = [0, HEIGHT + 0.125, 0];
const FOLDS = 5;
const STILL = new THREE.Matrix4();

export const bucket: ThingSpec = {
  name: "Bucket and rag",
  model: "bucket",
  isSolid: false,
  afloat: CALM,
  pieces: () => [{ asset: "bucket", matrix: STILL }],
  paints: [0x3f8fc4, 0xd9594c, 0x3f9d7a],
  halfLength: RIM,
  rests: { put: { roll: 0, lift: 0, motion: AT_REST }, fallen: onItsSide(RIM) },
  body: boxBody([0, HEIGHT / 2, 0], [RIM * 2, HEIGHT, RIM * 2], 0.25, 0.5),
  carry: { type: "held", at: [-0.385, 0.44, 0.06], turn: [0, -Math.PI / 2, 0], hands: [clasp(GRIP, 0.012, [0, 0.3, 1]), null], gaze: 0, view: { at: [-0.26, -0.68, 0.52], turn: [0, 0.2 - Math.PI / 2, 0] } },
  use: { type: "wipe", start: "Wash all graffiti off" },
  sound: (sounds, moment, loudness) => (moment === "take" ? sounds.play(SLOSH, loudness) : sounds.cue("ballKnock", loudness * 0.4)),
};

function fold(height: number, away: number): Vec[] {
  return Array.from({ length: FOLDS + 1 }, (_, i): Vec => [(i / FOLDS - 0.5) * 0.15, -away - Math.cos(i * 2.2) * 0.006, height]);
}

export const carveBucket = () => ({
  bucket: () => {
    const a = new Carver(1421, 0);
    a.lathe([[0, 0], [0.09, 0], [0.095, 0.006], [RIM - 0.006, HEIGHT - 0.012], [RIM, HEIGHT - 0.006], [RIM, HEIGHT], [RIM - 0.008, HEIGHT], [RIM - 0.016, HEIGHT - 0.03]], [0, 0, 0], WHITE, 20, { smooth: 50, paint: true });
    a.lathe([[RIM - 0.016, 0], [0, 0.002]], [0, 0, HEIGHT - 0.032], WATER, 20);
    a.tube(Array.from({ length: 11 }, (_, i): Vec => [Math.cos((i / 10) * Math.PI) * RIM, 0, HEIGHT - 0.012 + Math.sin((i / 10) * Math.PI) * 0.137]), 0.005, STEEL, 6);
    a.tube([[-0.035, 0, GRIP[1]], [0.035, 0, GRIP[1]]], 0.012, WHITE, 8, { paint: true });
    a.sheet([fold(HEIGHT - 0.025, 0.105), fold(HEIGHT + 0.006, 0.112), fold(HEIGHT + 0.006, 0.136), fold(HEIGHT - 0.06, 0.133), fold(HEIGHT - 0.115, 0.128)], [0, -0.1, HEIGHT - 0.08], () => ({ color: CLOTH }), 60);
    return a;
  },
});
