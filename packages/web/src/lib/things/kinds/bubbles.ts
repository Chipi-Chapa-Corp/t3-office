import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { boxBody, onItsSide } from "../spots.ts";
import { clasp } from "../poses.ts";
import { AT_REST, CALM, type Hold, type ThingSpec } from "../thing.ts";
import { BLOW } from "../thingSounds.ts";

const UP = Math.PI / 2;
const HEIGHT = 0.12;
const NECK = 0.02;
const AT_MOUTH: Vec = [-0.2, 0.6, 0];
const HANDLE: Vec = [-0.05, -0.11, 0.015];
const DIPS_FROM = 0.55;
const BLOWING_UNTIL = 0.45;
const palm = clasp([0, 0.05, 0], 0.038, [0.8, 0, -0.6], [0.6, 0, 0.8]);
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: 0, motion: AT_REST };

function wandAt(beat: number): Vec {
  const dip = beat <= DIPS_FROM ? 0 : Math.sin((Math.PI * (beat - DIPS_FROM)) / (1 - DIPS_FROM)) ** 2;
  return [AT_MOUTH[0] * (1 - dip), THREE.MathUtils.lerp(AT_MOUTH[1], HEIGHT + 0.09, dip), AT_MOUTH[2]];
}

export const isBlowing = (beat: number): boolean => beat < BLOWING_UNTIL;
export const WAND_TIP: Vec = AT_MOUTH;

function blowing(beat: number): Hold {
  const [x, y, z] = wandAt(beat);
  return {
    at: [0.2, 1.05, 0.29],
    turn: [0, 0, 0],
    hands: [clasp([x + HANDLE[0], y + HANDLE[1], z + HANDLE[2]], 0.004, [-0.8, 0.5, 0]), palm],
    gaze: 0.05,
    view: { at: [0.19, -0.71, 0.44], turn: [0, 0, 0] },
  };
}

export const bubbles: ThingSpec = {
  name: "Soap bubbles",
  model: "bubbles",
  afloat: CALM,
  isSolid: false,
  pieces: ({ used, beat }) => {
    const isOpen = used > 0.05;
    return [
      { asset: "bubbles", matrix: isOpen ? null : STILL },
      { asset: "bubbles#bottle", matrix: isOpen ? STILL : null },
      { asset: "bubbles#wand", matrix: isOpen ? new THREE.Matrix4().makeTranslation(...wandAt(beat)) : null },
    ];
  },
  paints: [0x4fb3e8, 0xf07fa5, 0x8ed06b, 0xf7b733],
  halfLength: 0.045,
  rests: { put: rest, fallen: onItsSide(0.038) },
  body: boxBody([0, HEIGHT / 2, 0], [0.076, HEIGHT, 0.076], 0.3, 0.5),
  carry: { type: "held", at: [0.2, 1.02, 0.33], turn: [0, 0, 0], hands: [null, palm], gaze: 0, view: { at: [0.19, -0.25, 0.44], turn: [0, 0, 0] } },
  use: { type: "raise", start: "Blow bubbles", again: "Blow again", stop: "Close", seconds: 1.7, burnsOut: false, hold: blowing },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.play(BLOW, loudness) : sounds.cue("ballKnock", loudness * 0.12)),
};

function drawBottle(a: Carver): void {
  a.lathe([[0.034, 0], [0.038, 0.005], [0.038, HEIGHT * 0.7], [0.034, HEIGHT * 0.8], [NECK, HEIGHT * 0.9], [NECK, HEIGHT]], [0, 0, 0], 0xffffff, 14, { smooth: 50, paint: true });
  a.lathe([[0.0385, 0.022], [0.0392, 0.022], [0.0392, 0.066], [0.0385, 0.066]], [0, 0, 0], 0xfffaf0, 14, { smooth: 50 });
  for (const [x, z, r] of [[-0.012, 0.036, 0.009], [0.009, 0.05, 0.007], [0.012, 0.033, 0.005]] as const) a.ball(r, [x, -0.0375, z], 0x7cc7ee, 1, { stretch: [1, 0.35, 1] });
}

export const carveBubbles = () => ({
  bubbles: () => {
    const a = new Carver(985, 0.06);
    drawBottle(a);
    a.cylinder(0.025, 0.026, [0, 0, HEIGHT - 0.006], 0xfffaf0, 0.004, 12);
    a.ring(0.012, 0.003, [0, 0, HEIGHT + 0.03], 0xf2603c, 10, 4, [UP, 0, 0]);
    return a;
  },
  "bubbles#bottle": () => {
    const a = new Carver(985, 0.06);
    drawBottle(a);
    return a;
  },
  "bubbles#wand": () => {
    const a = new Carver(986, 0.05);
    a.ring(0.03, 0.0045, [0, 0, 0], 0xf2603c, 16, 5, [UP, 0, 0]);
    a.tube([[-0.013, 0, -0.027], [HANDLE[0] - 0.008, -HANDLE[2], HANDLE[1] - 0.03]], 0.0045, 0xf2603c, 5);
    return a;
  },
});
