import * as THREE from "three";
import { HAT_HEIGHT } from "../../people/hat.ts";
import { Carver } from "../../world/carver.ts";
import { boxCorners } from "../spots.ts";
import { clasp } from "../poses.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";

const HEIGHT = 0.56;
const FOOT = 0.36;
const TOP = 0.026;
const ORANGE = 0xffffff;
const CREAM = 0xfff6e2;
const STILL = new THREE.Matrix4();
const rest = { roll: 0, lift: 0, motion: AT_REST };
const SLOPE = Math.atan((FOOT / 2 - TOP) / HEIGHT);
const LYING = [-1, 1].map((side) => ({ roll: side * (Math.PI / 2 + SLOPE), lift: (FOOT / 2) * Math.cos(SLOPE), motion: AT_REST }));
const reachAt = (height: number) => THREE.MathUtils.mapLinear(height, 0.03, HEIGHT, 0.137, TOP);
const wrap = (from: number, to: number) => [[reachAt(from), from], [reachAt(from) + 0.003, from], [reachAt(to) + 0.003, to], [reachAt(to), to]] as const;

export const trafficCone: ThingSpec = {
  name: "Traffic cone",
  model: "traffic_cone",
  afloat: CALM,
  isSolid: true,
  pieces: () => [{ asset: "traffic_cone", matrix: STILL }],
  paints: [0xf26a21],
  halfLength: FOOT / 2,
  rests: { put: rest, fallen: LYING },
  body: {
    type: "rigid",
    centre: [0, 0.18, 0],
    size: [FOOT, HEIGHT, FOOT],
    corners: [...boxCorners([0, 0.017, 0], [FOOT, 0.034, FOOT]), [0, HEIGHT, 0]],
    bounce: 0.3,
    friction: 0.5,
    sparks: false,
  },
  carry: {
    type: "held",
    at: [0, 0.86, 0.36],
    turn: [0, 0, 0],
    hands: [clasp([0, 0.14, 0], reachAt(0.14), [-1, 0.2, -0.2]), clasp([0, 0.14, 0], reachAt(0.14), [1, 0.2, -0.2])],
    gaze: 0,
    view: { at: [0, -0.62, 0.6], turn: [0, 0, 0] },
  },
  use: { type: "wear", start: "Put on", stop: "Take off", coversHair: true, on: { at: [0, HAT_HEIGHT, -0.005], turn: [-0.08, 0.3, 0.04] } },
  sound: (sounds, _moment, loudness) => sounds.cue("ballKnock", loudness * 0.35),
};

export const carveTrafficCone = () => ({
  traffic_cone: () => {
    const a = new Carver(995, 0.25);
    a.box([FOOT, FOOT, 0.034], [0, 0, 0.017], ORANGE, 0.012, { paint: true });
    a.lathe([[0.152, 0.03], [reachAt(0.044), 0.044], [reachAt(HEIGHT - 0.008), HEIGHT - 0.008], [0.02, HEIGHT], [0.014, HEIGHT], [0.012, HEIGHT - 0.03], [0, HEIGHT - 0.03]], [0, 0, 0], ORANGE, 18, { smooth: 40, paint: true });
    a.lathe(wrap(0.19, 0.3), [0, 0, 0], CREAM, 18, { smooth: 40 });
    a.lathe(wrap(0.38, 0.44), [0, 0, 0], CREAM, 18, { smooth: 40 });
    return a;
  },
});
