import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { clasp } from "../poses.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";
import { BOULES_CLACK } from "../thingSounds.ts";

const CURL = 0.0085;
const CENTRE = new THREE.Matrix4();

function bowl(name: string, model: string, radius: number, paints: readonly number[]): ThingSpec {
  const rest = { roll: 0, lift: radius, motion: AT_REST };
  return {
    name,
    model,
    isSolid: false,
    afloat: CALM,
    pieces: () => [{ asset: model, matrix: CENTRE }],
    paints,
    halfLength: radius,
    rests: { put: rest, fallen: [rest] },
    body: { type: "round", radius, bounce: 0.12, drag: 3.2 },
    carry: { type: "held", at: [-0.24, 0.92, 0.24], turn: [0, 0, 0], hands: [{ ...clasp([0, 0, 0], radius, [-0.3, -0.85, -0.4]), fold: CURL / radius }, null], gaze: 0, view: { at: [-0.18, -0.24, 0.46], turn: [0, 0, 0] } },
    use: { type: "throw", start: "Bowl", speed: 4.7, loft: 1, aims: null, windUp: null },
    sound: (sounds, moment, loudness) => sounds.play(BOULES_CLACK, moment === "knock" ? loudness : loudness * 0.3),
  };
}

export const boule = bowl("Boule", "boule", 0.052, [0x9aa3ad, 0xb08a5a, 0x7d8894]);
export const jack = bowl("Jack", "jack", 0.026, [0xd8473a]);

function carve(radius: number, grooves: number): Carver {
  const a = new Carver(951, 0.05);
  a.ball(radius, [0, 0, 0], 0xffffff, 3, { paint: true });
  for (let i = 0; i < grooves; i += 1) a.ring(radius * 0.985, radius * 0.045, [0, 0, 0], 0x4b525c, 20, 4, [(i * Math.PI) / grooves, 0.4, 0]);
  return a;
}

export const carveBoule = () => ({ boule: () => carve(0.052, 2), jack: () => carve(0.026, 0) });
