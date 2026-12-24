import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp, gripped } from "../poses.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

const UP = Math.PI / 2;
const COAT = { from: -0.02, to: 0.2, radius: 0.0085 } as const;
const END = -0.2;
const GRIP: Vec = [0, 0, -0.16];
const fist = clasp(GRIP, 0.0055, [-1, 0, 0], [0, -1, 0]);
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: COAT.radius, motion: AT_REST };

const FLICKERS = [1, 2] as const;
const FLICKERS_PER_BURN = 24 * 26;
const NEEDLES = 15;
const GOLDEN = 2.399963;
const spun = new THREE.Euler();

function flare(beat: number, tip: number, flicker: number): THREE.Matrix4 {
  const moment = Math.floor(beat * FLICKERS_PER_BURN) * 7.31 + flicker * 2.9;
  const size = 0.7 + 0.5 * Math.abs(Math.sin(moment * 3.7));
  return new THREE.Matrix4().makeRotationFromEuler(spun.set(moment, moment * 1.7, moment * 0.6)).scale(new THREE.Vector3(size, size, size)).setPosition(0, 0, tip);
}

export const burningAt = (beat: number): number => THREE.MathUtils.lerp(COAT.to, COAT.from, beat);

export const sparkler: ThingSpec = {
  name: "Sparkler",
  model: "sparkler",
  afloat: CALM,
  isSolid: false,
  pieces: ({ used, step, beat }) => {
    const isLit = step > 0 && used > 0;
    const tip = burningAt(beat);
    return [
      { asset: "sparkler", matrix: isLit ? null : STILL },
      { asset: "sparkler#wire", matrix: isLit ? STILL : null },
      { asset: "sparkler#coat", matrix: isLit ? new THREE.Matrix4().makeScale(1, 1, Math.max(0.01, tip - COAT.from)).setPosition(0, 0, COAT.from) : null },
      ...FLICKERS.map((flicker) => ({ asset: "sparkler#star", matrix: isLit && beat < 1 ? flare(beat, tip, flicker) : null })),
    ];
  },
  paints: [0x9aa0a8],
  halfLength: 0.2,
  rests: { put: rest, fallen: [rest] },
  body: boxBody([0, 0, 0], [0.05, 0.05, 0.4], 0.2, 0.6),
  carry: { type: "held", ...gripped([-0.24, 1.03, 0.3], [-0.55, 0, 0], GRIP), hands: [fist, null], gaze: 0, view: gripped([-0.2, -0.24, 0.42], [-0.7, 0.2, 0], GRIP) },
  use: {
    type: "raise",
    start: "Light",
    again: null,
    stop: "Put out",
    seconds: 24,
    burnsOut: true,
    hold: (beat) => {
      const turn: Vec = [-0.95 + Math.sin(beat * 47) * 0.12, Math.sin(beat * 31) * 0.3, 0];
      return { ...gripped([-0.24, 1.3, 0.42], turn, GRIP), hands: [fist, null], gaze: 0, view: gripped([-0.2, -0.2, 0.46], [turn[0] + 0.2, turn[1] * 0.6 + 0.12, 0], GRIP) };
    },
  },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.playSparklerLight(loudness) : sounds.playBallKnock(loudness * 0.05)),
};

const carve = (draw: (a: Carver) => void) => () => {
  const a = new Carver(997, 0.04);
  a.at([0, 0, 0], [UP, 0, 0], () => draw(a));
  return a;
};
const drawWire = (a: Carver) => {
  a.tube([[0, 0, END], [0, 0, COAT.to]], 0.0032, 0x6e747c, 5);
  a.tube([[0, 0, END], [0, 0, END + 0.03]], 0.0055, 0xe2483d, 6);
};

export const carveSparkler = () => ({
  sparkler: carve((a) => {
    drawWire(a);
    a.tube([[0, 0, COAT.from], [0, 0, COAT.to]], COAT.radius, 0xffffff, 7, { paint: true });
  }),
  "sparkler#wire": carve(drawWire),
  "sparkler#coat": carve((a) => a.tube([[0, 0, 0], [0, 0, 1]], COAT.radius, 0xffffff, 7, { paint: true })),
  "sparkler#star": carve((a) => {
    a.ball(0.011, [0, 0, 0], 0xfff3cf, 1, { glow: true });
    for (let i = 0; i < NEEDLES; i += 1) {
      const height = 1 - (2 * (i + 0.5)) / NEEDLES;
      const flat = Math.sqrt(1 - height * height);
      const reach = 0.05 + ((i * 7) % 5) * 0.019;
      const along = (share: number): Vec => [Math.cos(i * GOLDEN) * flat * reach * share, Math.sin(i * GOLDEN) * flat * reach * share, height * reach * share];
      a.tube([along(0.15), along(1)], 0.0016, i % 3 ? 0xffd584 : 0xfff6dc, 3, { glow: true });
    }
  }),
});
