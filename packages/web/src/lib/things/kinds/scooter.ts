import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { PAINT_CODE, type Vec } from "../../world/sculptor.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, type ThingMotion, type ThingPiece, type ThingSpec } from "../thing.ts";

const UP = Math.PI / 2;
const SIDES = [-1, 1] as const;
const WHITE = 0xffffff;
const STEEL = 0xb9bfc6;
const RUBBER = 0x2c2d33;
const GRIP_TAPE = 0x33343b;
const CREAM = 0xf1e6d0;
const PAINTED = { paint: true, smooth: 70 } as const;

export const WHEEL = 0.1;
export const REAR = -0.35;
export const FRONT = 0.39;
export const SCOOTER_DECK = 0.092;
const HEAD_LOW = [0.335, 0.2] as const;
const HEAD_HIGH = [0.305, 0.31] as const;
const BAR = [0.215, 0.96] as const;
const BAR_HALF = 0.25;
const FALLEN = 1.36;

type Point = readonly [forward: number, height: number, side?: number];
const p = ([forward, height, side = 0]: Point): Vec => [side, -forward, height];

function drawDeck(a: Carver): void {
  const outline = [[0.062, -0.18], [0.066, -0.05], [0.066, 0.24], [0.05, 0.31], [-0.05, 0.31], [-0.066, 0.24], [-0.066, -0.05], [-0.062, -0.18]] as const;
  a.plate(outline, 0.026, [0, 0, SCOOTER_DECK - 0.03], WHITE, 0.006, { code: PAINT_CODE });
  a.plate(outline.map(([side, back]) => [side * 0.86, back * 0.94] as const), 0.004, [0, 0, SCOOTER_DECK - 0.004], GRIP_TAPE);
  a.tube([p([0.15, 0.076]), p([0.23, 0.092]), p([0.29, 0.16]), p([0.322, 0.246])], 0.021, WHITE, 9, PAINTED);
  a.tube([p([0.2, 0.082]), p([0.27, 0.14])], 0.026, WHITE, 8, PAINTED);
  a.tube([p(HEAD_LOW), p(HEAD_HIGH)], 0.027, WHITE, 10, PAINTED);
  for (const side of SIDES) a.box([0.012, 0.13, 0.024], p([-0.32, SCOOTER_DECK - 0.012, side * 0.036]), STEEL, 0.004);
  const edge = (side: number) => Array.from({ length: 9 }, (_, i): Vec => {
    const angle = 1.05 + (i / 8) * 1.55;
    return p([REAR + Math.cos(angle) * 0.118, WHEEL + Math.sin(angle) * 0.118, side]);
  });
  a.skin(edge(-0.026), edge(0.026), p([REAR, WHEEL]), CREAM);
}

function drawFork(a: Carver): void {
  a.tube([p([0.342, 0.176]), p(HEAD_LOW)], 0.03, STEEL, 9);
  for (const side of SIDES) a.tube([p([0.342, 0.18, side * 0.03]), p([0.372, 0.142, side * 0.033]), p([FRONT, WHEEL, side * 0.033])], 0.0105, WHITE, 7, PAINTED);
  a.tube([p(HEAD_HIGH), p([0.268, 0.55])], 0.021, STEEL, 10);
  a.tube([p([0.272, 0.52]), p([0.264, 0.585])], 0.027, RUBBER, 9);
  a.tube([p([0.268, 0.55]), p(BAR)], 0.0165, STEEL, 10);
  a.tube([p([...BAR, -BAR_HALF]), p([...BAR, BAR_HALF])], 0.0125, STEEL, 8);
  a.tube([p([BAR[0], BAR[1], -0.03]), p([BAR[0], BAR[1], 0.03])], 0.022, WHITE, 9, PAINTED);
  for (const side of SIDES) {
    a.tube([p([...BAR, side * 0.13]), p([...BAR, side * BAR_HALF])], 0.0185, RUBBER, 9);
    a.ball(0.021, p([...BAR, side * (BAR_HALF + 0.004)]), RUBBER, 1);
  }
}

function drawWheel(a: Carver): void {
  a.ring(WHEEL - 0.015, 0.015, [0, 0, 0], CREAM, 24, 7, [0, UP, 0]);
  a.ring(WHEEL - 0.032, 0.007, [0, 0, 0], STEEL, 20, 5, [0, UP, 0]);
  a.cylinder(0.018, 0.05, [0.025, 0, 0], STEEL, 0.004, 9, { turn: [0, -UP, 0] });
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2;
    a.tube([[0, 0, 0], [0, Math.cos(angle) * 0.066, Math.sin(angle) * 0.066]], 0.0065, STEEL, 5);
  }
}

const STILL = new THREE.Matrix4();
const place = (forward: number, height: number) => new THREE.Matrix4().makeTranslation(0, height, forward);
const STEERING = new THREE.Vector3(0, HEAD_HIGH[1] - HEAD_LOW[1], HEAD_HIGH[0] - HEAD_LOW[0]).normalize();

const turnedBy = (steer: number) => place(...HEAD_LOW).multiply(new THREE.Matrix4().makeRotationAxis(STEERING, steer)).multiply(place(-HEAD_LOW[0], -HEAD_LOW[1]));

export const barAt = (side: number, steer: number, to: THREE.Vector3): THREE.Vector3 => to.set(side, BAR[1], BAR[0]).applyMatrix4(turnedBy(steer));

function pieces({ travel, steer }: ThingMotion): ThingPiece[] {
  const turned = turnedBy(steer);
  const rolled = new THREE.Matrix4().makeRotationX(travel / WHEEL);
  return [
    { asset: "scooter#deck", matrix: STILL },
    { asset: "scooter#fork", matrix: turned },
    { asset: "scooter#wheel", matrix: turned.clone().multiply(place(FRONT, WHEEL)).multiply(rolled) },
    { asset: "scooter#wheel", matrix: place(REAR, WHEEL).multiply(rolled) },
  ];
}

export const scooter: ThingSpec = {
  name: "Scooter",
  model: "scooter",
  pieces,
  paints: [0x2f8f8a, 0xe0733a, 0x4a6fb0, 0xc9475a],
  halfLength: 0.5,
  isSolid: false,
  afloat: { seconds: 4, motion: (seconds, end) => ({ ...end, travel: 9 * (1 - Math.exp(-seconds / 1.4)) }) },
  rests: { put: { roll: -0.14, lift: 0, motion: AT_REST }, fallen: SIDES.map((side) => ({ roll: side * FALLEN, lift: 0.062, motion: AT_REST })) },
  body: { ...boxBody([0, 0.4, 0], [0.3, 0.8, 0.9], 0.2, 0.42), sparks: true },
  carry: { type: "beside", offset: [0.36, 0.1], grip: [-0.16, BAR[1], BAR[0]] },
  use: { type: "ride", start: "Ride", stop: "Get off", on: { type: "scooter" }, signals: { keys: { Space: 0 }, hint: ["Space", "Jump"], sound: (sounds, _signal, loudness) => sounds.playSkateboardPop(loudness) } },
  sound: (sounds, moment, loudness) => {
    if (moment === "knock") sounds.playBicycleClatter(loudness * 0.7);
    else if (moment === "scrape") sounds.playMetalScrape(loudness * 0.7);
    else sounds.playSkateboardPop(loudness * 0.4);
  },
};

const carve = (draw: (a: Carver) => void) => () => {
  const a = new Carver(1201, 0);
  draw(a);
  return a;
};

export const carveScooter = () => ({
  scooter: carve((a) => {
    drawDeck(a);
    drawFork(a);
    for (const forward of [FRONT, REAR]) a.at(p([forward, WHEEL]), [0, 0, 0], () => drawWheel(a));
  }),
  "scooter#deck": carve(drawDeck),
  "scooter#fork": carve(drawFork),
  "scooter#wheel": carve(drawWheel),
});
