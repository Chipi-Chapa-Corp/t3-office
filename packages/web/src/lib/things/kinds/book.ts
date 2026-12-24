import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

const WIDTH = 0.17;
const HEIGHT = 0.25;
const THICK = 0.02;
const COVER = 0.005;
const RIM = 0.007;
const PAPER = 0xfff1d2;
const INK = 0x6f675c;
const PRINT = 0.004;
const LINES = 9;
const PAGES = 40;
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: THICK, motion: AT_REST };
const swing = (angle: number) => new THREE.Matrix4().makeRotationZ(angle);
const ease = (share: number) => share * share * (3 - 2 * share);

export const book: ThingSpec = {
  name: "Book",
  model: "book",
  isSolid: false,
  afloat: CALM,
  pieces: ({ used, beat }) => [
    { asset: "book#right", matrix: STILL },
    { asset: "book#left", matrix: swing(Math.PI * (1 - ease(used))) },
    { asset: "book#leaf", matrix: used > 0.95 && beat < 1 ? swing(-Math.PI * ease(beat)) : null },
  ],
  paints: [0x8c3b3b, 0x2f5d62, 0xc58b3a, 0x46507a, 0x5f7a4a],
  halfLength: HEIGHT / 2,
  rests: { put: rest, fallen: [rest, { ...rest, roll: Math.PI }] },
  body: boxBody([-WIDTH / 2, 0, 0], [WIDTH, THICK * 2, HEIGHT], 0.2, 0.6),
  carry: {
    type: "held",
    at: [-0.24, 1, 0.26],
    turn: [0.25, 0.15, 1.35],
    hands: [{ at: [0, -0.01, -0.02], palm: [1, 0, 0], fingers: null, fold: 0.15 }, null],
    gaze: 0,
    view: { at: [-0.12, -0.3, 0.5], turn: [-0.5, 0.2, 0.2] },
  },
  use: {
    type: "read",
    start: "Read",
    next: "Turn page",
    stop: "Close",
    pages: PAGES,
    hold: {
      at: [0, 1.16, 0.38],
      turn: [-0.8, 0, 0],
      hands: [{ at: [-0.14, -0.02, -0.06], palm: [0.3, 1, 0], fingers: null, fold: 0.05 }, { at: [0.14, -0.02, -0.06], palm: [-0.3, 1, 0], fingers: null, fold: 0.05 }],
      gaze: 0.42,
      view: { at: [0, -0.17, 0.43], turn: [-1.02, 0, 0] },
    },
  },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.cue("page") : sounds.cue("ballKnock", loudness * 0.2)),
};

function drawPage(a: Carver, side: -1 | 1, hasPicture: boolean): void {
  const middle = (side * WIDTH) / 2;
  for (let i = hasPicture ? 5 : 0; i < LINES; i += 1) {
    const isLast = i === LINES - 1;
    a.box([WIDTH * (isLast ? 0.4 : 0.72), 0.006, PRINT], [middle - (isLast ? 0.025 : 0), -(HEIGHT * 0.36 - i * HEIGHT * 0.09), 0], INK);
  }
  if (hasPicture) a.box([WIDTH * 0.72, HEIGHT * 0.36, PRINT], [middle, -HEIGHT * 0.2, 0], 0x7fb0b8);
}

function drawHalf(a: Carver, side: -1 | 1): void {
  const middle = (side * WIDTH) / 2;
  a.box([WIDTH, HEIGHT, COVER], [middle, 0, COVER / 2 - THICK], 0xffffff, 0.0015, { paint: true });
  a.box([WIDTH - RIM, HEIGHT - RIM * 2, THICK - COVER], [middle - (side * RIM) / 2, 0, (COVER - THICK) / 2], PAPER);
}

const carve = (draw: (a: Carver) => void) => () => {
  const a = new Carver(931, 0.05);
  draw(a);
  return a;
};
const drawRight = (a: Carver) => {
  drawHalf(a, -1);
  drawPage(a, -1, false);
};
const drawLeft = (a: Carver) => {
  drawHalf(a, 1);
  drawPage(a, 1, true);
  a.box([WIDTH * 0.62, HEIGHT * 0.12, 0.002], [WIDTH / 2, -HEIGHT * 0.22, -THICK], 0xe7cf95);
  a.cylinder(0.026, 0.0015, [WIDTH / 2, HEIGHT * 0.12, -THICK - 0.0015], 0xe7cf95, 0, 12);
};

export const carveBook = () => ({
  book: carve((a) => {
    drawRight(a);
    a.at([0, 0, 0], [0, Math.PI, 0], () => drawLeft(a));
    a.box([0.006, HEIGHT, THICK * 2], [0.002, 0, 0], 0xffffff, 0.002, { paint: true });
  }),
  "book#right": carve(drawRight),
  "book#left": carve(drawLeft),
  "book#leaf": carve((a) => {
    a.box([WIDTH * 0.94, HEIGHT * 0.94, 0.0015], [-WIDTH * 0.48, 0, 0.002], PAPER);
  }),
});
