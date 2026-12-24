import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp } from "../poses.ts";
import { AT_REST, type ThingMotion, type ThingPiece, type ThingSpec } from "../thing.ts";

const UP = Math.PI / 2;
const SIDES = [-1, 1] as const;
const WHITE = 0xffffff;
const CREAM = 0xf1e6d0;
const RUBBER = 0x2c2d33;
const STEEL = 0xb9bfc6;
const LEATHER = 0x8a5434;
const WICKER = 0xc99a5e;
const BRASS = 0xd6aa52;
const PAINTED = { paint: true, smooth: 70 } as const;

const WHEEL = 0.34;
const REAR = [-0.53, WHEEL] as const;
const FRONT = [0.56, WHEEL] as const;
const CRANK = [-0.08, 0.28] as const;
const CRANK_LENGTH = 0.165;
const HEAD_LOW = [0.43, 0.62] as const;
const HEAD_HIGH = [0.37, 0.8] as const;
const CLUSTER = [-0.235, 0.76] as const;
const PEDAL_SPREAD = 0.125;
const FEET_SPREAD = 0.137;
const FALLEN_STEER = 0.3;
const SPUN = 26;
const SPINS_DOWN = 1.7;

type Point = readonly [forward: number, height: number, side?: number];

const p = ([forward, height, side = 0]: Point): Vec => [side, -forward, height];

function mudguard(a: Carver, [forward, height]: Point, from: number, to: number): void {
  const edge = (side: number) =>
    Array.from({ length: 13 }, (_, i): Vec => {
      const angle = from + ((to - from) * i) / 12;
      return p([forward + Math.cos(angle) * 0.37, height + Math.sin(angle) * 0.37, side]);
    });
  a.skin(edge(-0.032), edge(0.032), p([forward, height]), CREAM);
}

function drawFrame(a: Carver): void {
  a.tube([p(CRANK), p(CLUSTER)], 0.017, WHITE, 8, PAINTED);
  a.tube([p([-0.225, 0.725]), p([0.385, 0.765])], 0.016, WHITE, 8, PAINTED);
  a.tube([p(CRANK), p([0.42, 0.655])], 0.019, WHITE, 8, PAINTED);
  a.tube([p(HEAD_LOW), p(HEAD_HIGH)], 0.023, WHITE, 9, PAINTED);
  a.cylinder(0.026, 0.07, p([CRANK[0], CRANK[1], 0.035]), WHITE, 0, 10, { ...PAINTED, turn: [0, -UP, 0] });
  for (const side of SIDES) {
    a.tube([p([CRANK[0], CRANK[1], side * 0.028]), p([-0.2, 0.3, side * 0.045]), p([...REAR, side * 0.06])], 0.0105, WHITE, 6, PAINTED);
    a.tube([p([CLUSTER[0], 0.73, side * 0.018]), p([-0.32, 0.6, side * 0.045]), p([...REAR, side * 0.06])], 0.0095, WHITE, 6, PAINTED);
    a.tube([p([...REAR, side * 0.066]), p([-0.6, 0.742, side * 0.062])], 0.006, STEEL, 5);
    a.tube([p([-0.33, 0.745, side * 0.062]), p([-0.82, 0.745, side * 0.062])], 0.007, STEEL, 5);
  }
  for (const forward of [-0.36, -0.47, -0.58, -0.69, -0.8]) a.tube([p([forward, 0.745, -0.062]), p([forward, 0.745, 0.062])], 0.006, STEEL, 5);
  mudguard(a, REAR, 0.55, 3.5);
  a.box([0.05, 0.02, 0.05], p([-0.885, 0.6]), 0xd0453c, 0.006, { glow: true });
  a.tube([p(CLUSTER), p([-0.257, 0.82])], 0.0125, STEEL, 8);
  a.ball(0.1, p([-0.31, 0.838]), LEATHER, 3, { stretch: [1.05, 1.1, 0.36] });
  a.ball(0.05, p([-0.185, 0.838]), LEATHER, 3, { stretch: [0.78, 2.3, 0.56] });
  for (const side of SIDES) a.tube([p([-0.35, 0.81, side * 0.05]), p([-0.31, 0.795, side * 0.05])], 0.016, STEEL, 6);
  a.at(p([-0.29, 0.31, -0.062]), [-Math.atan2(REAR[1] - CRANK[1], CRANK[0] - REAR[0]), 0, 0], () => {
    a.box([0.014, 0.44, 0.1], [0, 0, 0.012], CREAM, 0.006);
  });
  a.cylinder(0.098, 0.016, p([CRANK[0], CRANK[1], -0.054]), CREAM, 0.005, 20, { turn: [0, -UP, 0] });
}

function drawFork(a: Carver): void {
  a.tube([p([0.434, 0.608]), p([0.428, 0.626])], 0.03, STEEL, 9);
  for (const side of SIDES) a.tube([p([0.436, 0.6, side * 0.03]), p([0.462, 0.55, side * 0.05]), p([0.52, 0.4, side * 0.055]), p([...FRONT, side * 0.058])], 0.0115, WHITE, 7, PAINTED);
  mudguard(a, FRONT, 0.35, 2.55);
  a.tube([p(HEAD_HIGH), p([0.335, 0.93]), p([0.35, 0.985])], 0.0125, STEEL, 8);
  const bar: Point[] = [[0.17, 1.02, 0.275], [0.27, 1.03, 0.262], [0.335, 1.018, 0.19], [0.352, 0.99, 0.07], [0.352, 0.988, 0]];
  const mirrored = bar.slice(0, -1).toReversed().map(([forward, height, side]): Point => [forward, height, -side!]);
  a.tube([...bar, ...mirrored].map(p), 0.011, STEEL, 8);
  for (const side of SIDES) {
    a.tube([p([0.155, 1.0185, side * 0.277]), p([0.262, 1.0295, side * 0.264])], 0.0175, LEATHER, 9);
    a.tube([p([0.29, 1.018, side * 0.245]), p([0.2, 0.995, side * 0.262])], 0.005, STEEL, 5);
  }
  a.lathe([[0.03, 0], [0.032, 0.008], [0.024, 0.024], [0.008, 0.032], [0, 0.033]], p([0.33, 1.03, 0.155]), BRASS, 14, { smooth: 60 });
  a.tube([p([0.4, 0.74]), p([0.47, 0.735])], 0.007, STEEL, 5);
  const [low, high] = [0.745, 0.95];
  for (const [width, length, height] of [[0.27, 0.2, low], [0.3, 0.225, 0.8], [0.32, 0.245, 0.855], [0.335, 0.26, 0.905], [0.35, 0.275, high]] as const) {
    const rim: Vec[] = [];
    for (const [x, y] of [[1, 0.6], [0.7, 1], [-0.7, 1], [-1, 0.6], [-1, -0.6], [-0.7, -1], [0.7, -1], [1, -0.6]] as const) rim.push(p([0.595 + (y * length) / 2, height, (x * width) / 2]));
    a.tube(rim, height === high ? 0.012 : 0.008, WICKER, 6, { isClosed: true, smooth: 95 });
  }
  for (let i = 0; i < 22; i += 1) {
    const angle = (i / 22) * Math.PI * 2;
    const [x, y] = [Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** 0.6, Math.sign(Math.sin(angle)) * Math.abs(Math.sin(angle)) ** 0.6];
    a.tube([p([0.595 + y * 0.095, low, x * 0.13]), p([0.595 + y * 0.131, high, x * 0.169])], 0.006, WICKER, 4);
  }
  a.box([0.26, 0.19, 0.012], p([0.595, low]), WICKER, 0.004);
  a.lathe([[0.012, 0], [0.034, 0.02], [0.04, 0.05], [0.036, 0.056]], p([0.49, 0.7]), STEEL, 12, { turn: [UP, 0, 0], smooth: 60 });
  a.cylinder(0.034, 0.006, p([0.545, 0.7]), 0xfff0c4, 0, 12, { turn: [UP, 0, 0], glow: true });
}

function drawWheel(a: Carver): void {
  a.ring(WHEEL - 0.021, 0.021, [0, 0, 0], RUBBER, 30, 7, [0, UP, 0]);
  a.ring(WHEEL - 0.046, 0.011, [0, 0, 0], STEEL, 26, 5, [0, UP, 0]);
  a.cylinder(0.02, 0.09, [0.045, 0, 0], STEEL, 0.004, 9, { turn: [0, -UP, 0] });
  for (let i = 0; i < 18; i += 1) {
    const angle = (i / 18) * Math.PI * 2;
    const cross = angle + (i % 2 ? 0.7 : -0.7);
    const side = i % 4 < 2 ? 0.026 : -0.026;
    a.tube([[side, Math.cos(cross) * 0.02, Math.sin(cross) * 0.02], [0, Math.cos(angle) * 0.292, Math.sin(angle) * 0.292]], 0.0022, STEEL, 3);
  }
}

function drawCrank(a: Carver): void {
  for (const side of SIDES) {
    a.box([0.016, 0.028, CRANK_LENGTH + 0.02], [side * 0.078, 0, (side * CRANK_LENGTH) / 2], STEEL, 0.005);
    a.cylinder(0.008, 0.06, [side * 0.075, 0, side * CRANK_LENGTH], STEEL, 0, 6, { turn: [0, side * UP, 0] });
  }
}

function drawPedal(a: Carver): void {
  a.box([0.085, 0.095, 0.022], [0, 0, 0], RUBBER, 0.006);
}

const drawStand = (foot: Point) => (a: Carver) => {
  a.tube([p([-0.14, 0.27, 0.045]), p(foot)], 0.0085, STEEL, 6);
  a.ball(0.014, p(foot), RUBBER, 1);
};
const STAND_FOOT: Point = [-0.11, 0.04, 0.24];
const drawLoweredStand = drawStand(STAND_FOOT);
const drawFoldedStand = drawStand([-0.42, 0.235, 0.085]);

const carve = (...parts: readonly ((a: Carver) => void)[]) => () => {
  const a = new Carver(901, 0.16);
  for (const draw of parts) draw(a);
  return a;
};
const move = (at: Point, draw: (a: Carver) => void) => (a: Carver) => a.at(p(at), [0, 0, 0], () => draw(a));

const place = (forward: number, height: number, side = 0) => new THREE.Matrix4().makeTranslation(side, height, forward);
const pitch = (angle: number) => new THREE.Matrix4().makeRotationX(angle);
const STEERING = new THREE.Vector3(0, HEAD_HIGH[1] - HEAD_LOW[1], HEAD_HIGH[0] - HEAD_LOW[0]).normalize();
const STILL = new THREE.Matrix4();

function pieces({ travel, pedalling, steer, stands }: ThingMotion): ThingPiece[] {
  const turned = place(HEAD_LOW[0], HEAD_LOW[1]).multiply(new THREE.Matrix4().makeRotationAxis(STEERING, steer)).multiply(place(-HEAD_LOW[0], -HEAD_LOW[1]));
  const pedalAt = (side: number) => place(CRANK[0] + side * Math.sin(pedalling) * CRANK_LENGTH, CRANK[1] + side * Math.cos(pedalling) * CRANK_LENGTH, side * PEDAL_SPREAD);
  return [
    { asset: "bicycle#frame", matrix: STILL },
    { asset: "bicycle#fork", matrix: turned },
    { asset: "bicycle#wheel", matrix: turned.clone().multiply(place(...FRONT)).multiply(pitch(travel / WHEEL)) },
    { asset: "bicycle#wheel", matrix: place(...REAR).multiply(pitch(travel / WHEEL)) },
    { asset: "bicycle#crank", matrix: place(...CRANK).multiply(pitch(pedalling)) },
    { asset: "bicycle#pedal", matrix: pedalAt(1) },
    { asset: "bicycle#pedal", matrix: pedalAt(-1) },
    { asset: stands ? "bicycle#stand" : "bicycle#folded_stand", matrix: STILL },
  ];
}

const EDGES: readonly Vec[] = [
  ...[REAR, FRONT].flatMap(([forward, height]) => Array.from({ length: 6 }, (_, i): Vec => [0, height + Math.sin((i / 6) * Math.PI * 2 - UP) * WHEEL, forward + Math.cos((i / 6) * Math.PI * 2 - UP) * WHEEL])),
  ...SIDES.flatMap((side): Vec[] => [[side * 0.28, 1.02, 0.17], [side * 0.18, 0.95, 0.7], [side * 0.06, 0.9, -0.3], [side * 0.17, 0.28, -0.08], [side * 0.06, 0.75, -0.82]]),
];

const LEANS = 0.2;

export const bicycle: ThingSpec = {
  name: "Bicycle",
  model: "bicycle",
  pieces,
  paints: [0x2f6f73, 0xc8553d, 0x3d5a80, 0xe0a63a, 0x6b8f5e, 0xb8443f],
  halfLength: 0.9,
  rests: {
    put: { roll: -0.12, lift: 0, motion: { ...AT_REST, stands: true } },
    fallen: SIDES.map((side) => ({ roll: side * 1.21, lift: 0.03, motion: { ...AT_REST, steer: -side * FALLEN_STEER, pedalling: side === 1 ? Math.PI : 0 } })),
  },
  leaning: SIDES.map((side) => ({
    toward: side * UP,
    rest: { roll: -side * LEANS, lift: 0, motion: AT_REST },
    hold: [0, -0.38],
  })),
  body: { type: "rigid", centre: [0, 0.52, 0], size: [0.36, 1, 1.7], corners: EDGES, bounce: 0.28, friction: 0.42, sparks: true },
  isSolid: true,
  afloat: {
    seconds: 5,
    motion: (seconds, end) => ({ ...end, travel: SPUN * (1 - Math.exp(-seconds / SPINS_DOWN)), steer: end.steer * Math.min(1, seconds) }),
  },
  carry: { type: "beside", offset: [0.46, 0.1], grip: clasp([-0.27, 1.024, 0.21], 0.0175, [0, 1, 0], [0, 0, 1]) },
  sound: (sounds, moment, loudness) => {
    if (moment === "knock") sounds.playBicycleClatter(loudness);
    else if (moment === "scrape") sounds.playMetalScrape(loudness);
    else if (moment === "take") sounds.playSitSound();
    else sounds.playStandSound();
  },
  use: {
    type: "ride",
    start: "Ride",
    stop: "Get off",
    seat: { hip: [-0.27, 0.995], grips: [0.21, 1.042, 0.27], steering: [HEAD_LOW, HEAD_HIGH], lamp: [0, 0.7, 0.6], crank: CRANK, crankLength: CRANK_LENGTH, feetSpread: FEET_SPREAD, wheelBase: FRONT[0] - REAR[0], metresPerPedalTurn: 5.4 },
    signals: { keys: { Space: 0 }, hint: ["Space", "Ring"], sound: (sounds, _signal, loudness) => sounds.playBicycleBell(loudness) },
  },
};

export const carveBicycle = () => ({
  bicycle: carve(
    drawFrame,
    drawFork,
    move(FRONT, drawWheel),
    move(REAR, drawWheel),
    move(CRANK, drawCrank),
    move([CRANK[0], CRANK[1] + CRANK_LENGTH, PEDAL_SPREAD], drawPedal),
    move([CRANK[0], CRANK[1] - CRANK_LENGTH, -PEDAL_SPREAD], drawPedal),
    drawLoweredStand,
  ),
  "bicycle#frame": carve(drawFrame),
  "bicycle#fork": carve(drawFork),
  "bicycle#wheel": carve(drawWheel),
  "bicycle#crank": carve(drawCrank),
  "bicycle#pedal": carve(drawPedal),
  "bicycle#stand": carve(drawLoweredStand),
  "bicycle#folded_stand": carve(drawFoldedStand),
});
