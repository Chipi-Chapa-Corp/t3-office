import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { PAINT_CODE, type Vec } from "../../world/sculptor.ts";
import { gripped } from "../poses.ts";
import { DECK_TOP } from "../skater3d.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, type ThingMotion, type ThingPiece, type ThingSpec } from "../thing.ts";

const HALF_LENGTH = 0.44;
const HALF_WIDTH = 0.112;
const THICK = 0.016;
const FLAT_PART = 0.28;
const NOSE_ROUND = 0.13;
const KICKED_UP = 0.36;
const CONCAVE = 0.007;
const WHEEL = 0.034;
const AXLES = 0.235;
const AXLE_HALF = 0.095;
const TRUCK_TURNS = 0.35;
const UNDER_DECK = DECK_TOP - THICK;
const WHITE = 0xffffff;
const GRIP_TAPE = 0x33343b;
const STEEL = 0xb9bfc6;
const RUBBER = 0x4a4b52;
const WHEELS = 0xf1e6d0;
const UP = Math.PI / 2;
const EDGE: Vec = [0, UNDER_DECK, 0];

const widthAt = (forward: number) => HALF_WIDTH * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (Math.abs(forward) - HALF_LENGTH + NOSE_ROUND) / NOSE_ROUND) ** 2));
const riseAt = (forward: number) => Math.max(0, Math.abs(forward) - FLAT_PART) * KICKED_UP;

function crossSection(forward: number): Vec[] {
  const [wide, rise] = [widthAt(forward), riseAt(forward)];
  const top = [-1, -0.5, 0, 0.5, 1].map((share): Vec => [share * wide, -forward, DECK_TOP + rise - CONCAVE * (1 - share * share)]);
  const under = top.toReversed().map(([side, back, height]): Vec => [side, back, height - THICK]);
  return [...top, ...under, top[0]!];
}

function drawDeck(a: Carver): void {
  const [grip, wood] = [{ color: GRIP_TAPE }, { color: WHITE, code: PAINT_CODE }];
  for (const [from, to, steps] of [[-HALF_LENGTH, -FLAT_PART, 6], [-FLAT_PART, FLAT_PART, 1], [FLAT_PART, HALF_LENGTH, 6]] as const) {
    const rows = Array.from({ length: steps + 1 }, (_, i) => crossSection(from + ((to - from) * i) / steps));
    const middle = (from + to) / 2;
    a.sheet(rows, [0, -middle, DECK_TOP + riseAt(middle) - THICK / 2], (_row, column) => (column < 4 ? grip : wood));
  }
  for (const end of [-1, 1]) a.box([0.07, 0.09, 0.014], [0, end * AXLES, UNDER_DECK - 0.01], RUBBER, 0.004);
}

function drawTruck(a: Carver): void {
  a.box([0.1, 0.034, 0.03], [0, 0, 0.004], STEEL, 0.008);
  a.lathe([[0.02, 0], [0.024, 0.01], [0.014, 0.026], [0.012, 0.034]], [0, 0, 0.008], RUBBER, 8, { smooth: 60 });
  a.tube([[-AXLE_HALF - 0.02, 0, 0], [AXLE_HALF + 0.02, 0, 0]], 0.0055, STEEL, 6);
}

function drawWheels(a: Carver): void {
  for (const side of [-1, 1]) {
    a.cylinder(WHEEL, 0.032, [side * AXLE_HALF + 0.016, 0, 0], WHEELS, 0.008, 12, { turn: [0, -UP, 0], smooth: 60 });
    a.cylinder(0.013, 0.036, [side * AXLE_HALF + 0.018, 0, 0], STEEL, 0.002, 6, { turn: [0, -UP, 0] });
  }
}

const carve = (draw: (a: Carver) => void, shade: number) => () => {
  const a = new Carver(977, shade);
  draw(a);
  return a;
};

const UNDER_THE_DECK = 0.16;
const STILL = new THREE.Matrix4();
const place = (forward: number) => new THREE.Matrix4().makeTranslation(0, WHEEL, forward);

function pieces({ travel, steer }: ThingMotion): ThingPiece[] {
  return [
    { asset: "skateboard#deck", matrix: STILL },
    ...[1, -1].flatMap((end) => {
      const truck = place(end * AXLES).multiply(new THREE.Matrix4().makeRotationY(end * steer * TRUCK_TURNS));
      return [
        { asset: "skateboard#truck", matrix: truck },
        { asset: "skateboard#wheels", matrix: truck.clone().multiply(new THREE.Matrix4().makeRotationX(travel / WHEEL)) },
      ];
    }),
  ];
}

const HEIGHT = DECK_TOP + riseAt(HALF_LENGTH);
const underArm = gripped([-0.27, 0.88, 0.06], [0.12, 0, -UP + 0.12], EDGE);

export const skateboard: ThingSpec = {
  name: "Skateboard",
  model: "skateboard",
  pieces,
  paints: [0xe0733a, 0x2f8f8a, 0xc9475a, 0x4a6fb0, 0xe0a63a],
  halfLength: HALF_LENGTH,
  isSolid: false,
  afloat: { seconds: 4, motion: (seconds, end) => ({ ...end, travel: 6 * (1 - Math.exp(-seconds / 1.4)) }) },
  rests: {
    put: { roll: 0, lift: 0, motion: AT_REST },
    fallen: [{ roll: 0, lift: 0, motion: AT_REST }, { roll: Math.PI, lift: HEIGHT, motion: AT_REST }],
  },
  body: { ...boxBody([0, HEIGHT / 2, 0], [HALF_WIDTH * 2, HEIGHT, HALF_LENGTH * 1.9], 0.22, 0.34), sparks: true },
  carry: { type: "held", ...underArm, hands: [{ at: [0, UNDER_DECK - 0.006, 0.02], palm: [0, 1, 0], fingers: [1, 0, 0], fold: 0.5 }, null], gaze: 0, view: { at: [-0.42, -0.42, 0.34], turn: [0.1, 0.15, -UP + 0.2] } },
  use: {
    type: "ride",
    start: "Ride",
    stop: "Pick up",
    seat: null,
    signals: { keys: { Space: 0 }, hint: ["Space", "Jump, once more for a trick"], sound: (sounds, signal, loudness) => (signal === 0 ? sounds.playSkateboardPop(loudness) : sounds.playWhoosh(loudness * 0.7)) },
  },
  sound: (sounds, moment, loudness) => {
    if (moment === "scrape") sounds.playMetalScrape(loudness * 0.6);
    else sounds.playSkateboardPop(loudness * (moment === "knock" ? 1 : 0.5));
  },
};

export const carveSkateboard = () => ({
  skateboard: carve((a) => {
    drawDeck(a);
    for (const end of [-1, 1]) a.at([0, end * AXLES, WHEEL], [0, 0, 0], () => { drawTruck(a); drawWheels(a); });
  }, UNDER_THE_DECK),
  "skateboard#deck": carve(drawDeck, UNDER_THE_DECK),
  "skateboard#truck": carve(drawTruck, 0),
  "skateboard#wheels": carve(drawWheels, 0),
});
