import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp, gripped } from "../poses.ts";
import { boxBody, onItsSide } from "../spots.ts";
import { AT_REST, CALM, THROW_AWAY, type ThingSpec } from "../thing.ts";
import { SIP } from "../thingSounds.ts";

const HEIGHT = 0.15;
const RIM = 0.047;
export const SIPS = 6;
const STILL = new THREE.Matrix4();
const TIPPED: Vec = [-0.8, 0, 0];
const LIP: Vec = [0, HEIGHT, -RIM * 0.8];
const palm = clasp([0, 0.06, 0], 0.042, [-0.8, 0, -0.6], [-0.6, 0, 0.8]);
const rest = { roll: 0, lift: 0, motion: AT_REST };

export const coffee: ThingSpec = {
  name: "Coffee",
  model: "coffee",
  afloat: CALM,
  isSolid: false,
  pieces: () => [{ asset: "coffee", matrix: STILL }],
  paints: [0xb07a4a, 0x3f7f74, 0xc9553f, 0x33507f],
  halfLength: RIM,
  rests: { put: rest, fallen: onItsSide(RIM * 0.95) },
  body: boxBody([0, HEIGHT / 2, 0], [RIM * 2, HEIGHT, RIM * 2], 0.25, 0.6),
  carry: { type: "held", at: [-0.2, 1.02, 0.34], turn: [0, 0, 0], hands: [palm, null], gaze: 0, view: { at: [-0.18, -0.25, 0.44], turn: [0, 0, 0] } },
  use: {
    type: "consume",
    start: "Sip",
    portions: SIPS,
    isMeal: true,
    leftover: THROW_AWAY,
    seconds: 1.3,
    hold: { ...gripped([0, 1.54, 0.19], TIPPED, LIP), hands: [palm, null], gaze: -0.14, view: gripped([0, -0.12, 0.17], TIPPED, LIP) },
  },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.play(SIP, loudness) : sounds.cue("ballKnock", loudness * 0.1)),
};

export const water: ThingSpec = {
  ...coffee,
  name: "Cup of water",
  model: "paper_cup",
  pieces: () => [{ asset: "paper_cup", matrix: STILL }],
  paints: [0x5bb6f0, 0x7cc4a0],
};

export const soda: ThingSpec = { ...water, name: "Soda", paints: [0xd4443f, 0xf0c04c] };

export const carveCoffee = () => ({
  coffee: () => {
    const a = new Carver(951, 0.08);
    a.lathe([[0.034, 0], [0.035, 0.004], [0.044, HEIGHT - 0.022]], [0, 0, 0], 0xfbf4e6, 16, { smooth: 60 });
    a.lathe([[0.0375, 0.036], [0.04, 0.036], [0.0445, 0.098], [0.042, 0.098]], [0, 0, 0], 0xffffff, 16, { smooth: 60, paint: true });
    a.lathe([[RIM - 0.002, HEIGHT - 0.024], [RIM + 0.001, HEIGHT - 0.021], [RIM, HEIGHT - 0.012], [0.041, HEIGHT - 0.009], [0.04, HEIGHT], [0.036, HEIGHT], [0.034, HEIGHT - 0.005], [0, HEIGHT - 0.005]], [0, 0, 0], 0x3a2f2c, 16, { smooth: 40 });
    a.box([0.014, 0.006, 0.003], [0, 0.026, HEIGHT - 0.004], 0x120d0c);
    a.ball(0.013, [0, -0.042, 0.068], 0xfbf4e6, 1, { stretch: [1, 0.3, 1] });
    return a;
  },
});

export const carvePaperCup = () => ({
  paper_cup: () => {
    const a = new Carver(953, 0);
    a.lathe([[0.033, 0], [0.034, 0.004], [RIM - 0.002, HEIGHT - 0.004], [RIM, HEIGHT], [RIM - 0.004, HEIGHT], [0.041, HEIGHT - 0.022]], [0, 0, 0], 0xffffff, 16, { smooth: 60 });
    a.lathe([[0.0385, 0.05], [0.0405, 0.05], [0.0425, 0.076], [0.04, 0.076]], [0, 0, 0], 0xffffff, 16, { smooth: 60, paint: true });
    a.lathe([[0.041, 0], [0, 0.001]], [0, 0, HEIGHT - 0.022], 0x9fd8ef, 16);
    return a;
  },
});
