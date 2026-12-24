import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, CALM, type Grip, type Hold, type ThingSpec } from "../thing.ts";

const WIDTH = 0.64;
const HEIGHT = 0.6;
const SPREAD = 0.32;
const TILT = Math.atan(SPREAD / 2 / HEIGHT);
const CARD = { width: 0.265, height: 0.4, apart: 0.146, up: 0.305, proud: 0.013 } as const;
const PAINTED = 0xffffff;
const PAPER = 0xfff6e2;
const INK = 0x2b3044;
const STEEL = 0xb9bfc6;
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const FACES = [0, Math.PI] as const;
const STILL = new THREE.Matrix4();
const UPSIDE = new THREE.Matrix4().makeRotationX(-TILT);
const rest = { roll: 0, lift: 0, motion: AT_REST };
const towards = (up: number) => (HEIGHT - up) * Math.tan(TILT) + CARD.proud;

const PLACES = FACES.map((turn) =>
  [-CARD.apart, CARD.apart].map((aside) => new THREE.Matrix4().makeRotationY(turn).multiply(new THREE.Matrix4().makeTranslation(aside, CARD.up, towards(CARD.up))).multiply(UPSIDE)),
);

const byTheEdges = (up: number, from: number, fingers: Vec): readonly [Grip, Grip] => {
  const grip = (side: -1 | 1): Grip => ({ at: [(side * WIDTH) / 2, up, from * (HEIGHT - up) * Math.tan(TILT)], palm: [-side, 0, 0], fingers, fold: 0.15 });
  return [grip(-1), grip(1)];
};

const shown: Hold = {
  at: [0, 1.5, 0.34],
  turn: [0.1, 0, 0],
  hands: byTheEdges(0.06, -1, [0, 1, 0]),
  gaze: 0,
  view: { at: [0, -0.36, 0.95], turn: [0, 0, 0] },
};

export const tally: ThingSpec = {
  name: "Scoreboard",
  model: "tally",
  afloat: CALM,
  isSolid: true,
  pieces: ({ step }) => {
    const digits = [Math.floor(step / 10) % 10, step % 10];
    return [{ asset: "tally#frame", matrix: STILL }, ...PLACES.flatMap((sides) => sides.map((matrix, i) => ({ asset: `tally#${digits[i]!}`, matrix })))];
  },
  paints: [0x2f8f8a, 0xc9475a, 0x4a6fb0],
  halfLength: SPREAD / 2,
  rests: { put: rest, fallen: [-1, 1].map((side) => ({ roll: (side * Math.PI) / 2, lift: WIDTH / 2, motion: AT_REST })) },
  body: boxBody([0, HEIGHT / 2, 0], [WIDTH, HEIGHT, SPREAD], 0.2, 0.6),
  carry: { type: "held", at: [0, 0.94, 0.42], turn: [0, 0, 0], hands: byTheEdges(0.34, -1, [0, 0, 1]), gaze: 0, view: { at: [0, -0.85, 0.72], turn: [0, 0, 0] } },
  use: { type: "raise", start: "Count one", again: "One more", stop: "Lower", seconds: 0.3, burnsOut: false, hold: () => shown },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.playBookFlip() : sounds.playBallKnock(loudness * 0.2)),
};

function drawFrame(a: Carver): void {
  for (const turn of FACES) {
    a.at([0, 0, 0], [0, 0, turn], () => {
      a.at([0, -SPREAD / 4, HEIGHT / 2], [-TILT, 0, 0], () => a.box([WIDTH, 0.018, HEIGHT / Math.cos(TILT)], [0, 0, 0], PAINTED, 0.004, { paint: true }));
      for (const aside of [-CARD.apart, CARD.apart]) for (const from of [-0.075, 0.075]) a.box([0.014, 0.014, 0.06], [aside + from, -towards(CARD.up + CARD.height / 2) - 0.006, CARD.up + CARD.height / 2], STEEL);
    });
  }
}

function drawDigit(a: Carver, digit: number): void {
  a.box([CARD.width, 0.006, CARD.height], [0, 0, 0], PAPER);
  a.write(String(digit), 0.27, [0, -0.004, 0], INK, [0, 0, 0], 0.021);
}

const carve = (draw: (a: Carver) => void) => () => {
  const a = new Carver(61, 0);
  draw(a);
  return a;
};

export const carveTally = () => ({
  tally: carve((a) => {
    drawFrame(a);
    for (const turn of FACES) {
      a.at([0, 0, 0], [0, 0, turn], () => {
        for (const aside of [-CARD.apart, CARD.apart]) a.at([aside, -towards(CARD.up), CARD.up], [-TILT, 0, 0], () => drawDigit(a, 0));
      });
    }
  }),
  "tally#frame": carve(drawFrame),
  ...Object.fromEntries(DIGITS.map((digit) => [`tally#${digit}`, carve((a) => drawDigit(a, digit))])),
});
