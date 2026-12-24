import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp, gripped } from "../poses.ts";
import { boxBody } from "../spots.ts";
import { AT_REST, CALM, type Hold, type ThingSpec } from "../thing.ts";
import { UMBRELLA_OPENS } from "../thingSounds.ts";

const UP = Math.PI / 2;
const TAU = Math.PI * 2;
const RIBS = 8;
const TIP = 0.44;
const GRIP: Vec = [0, 0, -0.38];
const ROLLED = 0.034;
const SLOPE = [[0.012, 0], [0.2, -0.022], [0.4, -0.092], [0.58, -0.21]] as const;
const FOLDED_SPREAD = 0.06;
const FOLDED_STRETCH = 2.1;
const STEEL = 0x3a414d;
const HANDLE = 0x8f5b3c;
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: ROLLED, motion: AT_REST };

export const CANOPY = { radius: SLOPE.at(-1)![0], apex: TIP, depth: -SLOPE.at(-1)![1] } as const;

export const openedTo = (radius: number): number => (radius / CANOPY.radius - FOLDED_SPREAD) / (1 - FOLDED_SPREAD);

function spread(open: number): THREE.Matrix4 {
  const across = THREE.MathUtils.lerp(FOLDED_SPREAD, 1, open);
  return new THREE.Matrix4().makeScale(across, across, THREE.MathUtils.lerp(FOLDED_STRETCH, 1, open)).setPosition(0, 0, TIP);
}

const closed: Hold = { ...gripped([-0.29, 0.99, 0.1], [1.25, 0, 0], GRIP), hands: [clasp(GRIP, 0.0145, [-1, 0, 0]), null], gaze: 0, view: gripped([-0.24, -0.34, 0.44], [0.35, 0.15, 0], GRIP) };
const opened: Hold = { ...gripped([-0.19, 1.27, 0.26], [-1.64, 0, 0], GRIP), hands: [clasp(GRIP, 0.0145, [-1, 0, 0], [0, -1, 0]), null], gaze: 0, view: gripped([-0.22, -0.24, 0.36], [-1.5, 0, 0], GRIP) };

export const umbrella: ThingSpec = {
  name: "Umbrella",
  model: "umbrella",
  afloat: CALM,
  isSolid: false,
  isShelter: true,
  pieces: ({ used }) => {
    const isOpen = used > 0.02;
    return [
      { asset: "umbrella", matrix: isOpen ? null : STILL },
      { asset: "umbrella#stick", matrix: isOpen ? STILL : null },
      { asset: "umbrella#canopy", matrix: isOpen ? spread(used) : null },
    ];
  },
  paints: [0xd9534a, 0xf6ae45, 0x3e9f9b, 0x33507f, 0xee86a0],
  halfLength: 0.5,
  rests: { put: rest, fallen: [rest] },
  body: boxBody([0, 0, -0.03], [ROLLED * 2, ROLLED * 2, 0.92], 0.2, 0.5),
  carry: { type: "held", ...closed },
  use: { type: "raise", start: "Open", again: null, stop: "Close", seconds: 0.4, burnsOut: false, hold: () => opened },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.play(UMBRELLA_OPENS, loudness) : sounds.cue("ballKnock", loudness * 0.12)),
};

function drawStick(a: Carver): void {
  a.tube([[0, 0, -0.4], [0, 0, TIP + 0.05]], 0.008, STEEL, 6);
  a.tube([[0, 0, -0.33], [0, 0, -0.44], [0.012, 0, -0.475], [0.042, 0, -0.49], [0.072, 0, -0.475], [0.082, 0, -0.44]], 0.0145, HANDLE, 7, { smooth: 80 });
  a.cylinder(0.0125, 0.02, [0, 0, -0.33], 0xe0b25a, 0, 8);
}

function carveCanopy(): Carver {
  const a = new Carver(972, 0.5);
  const along = (rib: number, reach: number, height: number): Vec => [Math.cos((rib / RIBS) * TAU) * reach, Math.sin((rib / RIBS) * TAU) * reach, height];
  a.at([0, 0, 0], [UP, 0, 0], () => {
    for (let rib = 0; rib < RIBS; rib += 1) {
      const edge = (at: number, lift: number) => SLOPE.map(([reach, height], i): Vec => along(at, reach * (lift === 0 ? 1 : i === SLOPE.length - 1 ? 0.915 : 0.95), height + (i === SLOPE.length - 1 ? lift : 0)));
      const finish = { paint: rib % 2 === 0 };
      const color = finish.paint ? 0xffffff : 0xfbf1de;
      a.skin(edge(rib, 0), edge(rib + 0.5, 0.018), [0, 0, -0.5], color, finish);
      a.skin(edge(rib + 0.5, 0.018), edge(rib + 1, 0), [0, 0, -0.5], color, finish);
      a.tube([along(rib, 0.012, -0.006), along(rib, 0.4, -0.1), along(rib, 0.575, -0.214)], 0.0035, STEEL, 3);
      a.tube([along(rib, 0.012, -0.24), along(rib, 0.3, -0.066)], 0.003, STEEL, 3);
    }
    a.cylinder(0.02, 0.03, [0, 0, -0.255], STEEL, 0, 8);
  });
  return a;
}

export const carveUmbrella = () => ({
  umbrella: () => {
    const a = new Carver(971, 0.12);
    a.at([0, 0, 0], [UP, 0, 0], () => {
      drawStick(a);
      a.lathe([[0.012, -0.17], [ROLLED, -0.15], [0.032, 0.05], [0.02, 0.3], [0.009, TIP]], [0, 0, 0], 0xffffff, 9, { smooth: 20, paint: true });
      a.lathe([[0.034, -0.02], [0.036, -0.02], [0.035, 0.01], [0.033, 0.01]], [0, 0, 0], 0xfbf1de, 9, { smooth: 20 });
    });
    return a;
  },
  "umbrella#stick": () => {
    const a = new Carver(971, 0.12);
    a.at([0, 0, 0], [UP, 0, 0], () => drawStick(a));
    return a;
  },
  "umbrella#canopy": carveCanopy,
});
