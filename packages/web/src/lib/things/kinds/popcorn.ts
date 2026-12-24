import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import { boxBody, onItsSide } from "../spots.ts";
import { clasp } from "../poses.ts";
import { AT_REST, CALM, type Grip, THROW_AWAY, type ThingSpec } from "../thing.ts";

const TUB = { foot: 0.1, rim: 0.135, height: 0.15 } as const;
const HEAPS = [15, 11, 7, 3, 0] as const;
const HANDFULS = HEAPS.length - 1;
const TAKEN_AT = 0.3;
const RED = 0xc8362f;
const CREAM = 0xf7ead0;
const BUTTER = 0xe9cc7c;
const BOTTOM = 0x4a1512;
const PUFFS = [0xfbeec2, 0xf6dc8c] as const;
const STILL = new THREE.Matrix4();
const palm = clasp([0, 0.06, 0], (TUB.foot + TUB.rim) / 4 + 0.004, [-1, 0, 0], [0, 0, 1]);
const scooping: Grip = { at: [0.02, TUB.height + 0.06, 0], palm: [0, -1, 0], fingers: null, fold: 0.4 };
const atTheMouth: Grip = { at: [0.1, 0.33, -0.15], palm: [0, 0.3, -1], fingers: [-0.5, 1, 0], fold: 0.5 };
const rest = { roll: 0, lift: 0, motion: AT_REST };
const assetAfter = (handfuls: number) => (handfuls === 0 ? "popcorn_tub" : `popcorn_tub#${handfuls}`);

export const popcorn: ThingSpec = {
  name: "Popcorn",
  model: "popcorn_tub",
  afloat: CALM,
  isSolid: false,
  pieces: ({ step, beat }) => {
    const shown = Math.max(0, beat < TAKEN_AT ? step - 1 : step);
    return HEAPS.map((_, handfuls) => ({ asset: assetAfter(handfuls), matrix: handfuls === shown ? STILL : null }));
  },
  paints: [0xffffff],
  halfLength: TUB.rim / 2,
  rests: { put: rest, fallen: onItsSide(TUB.rim / 2, 0.08) },
  body: boxBody([0, TUB.height / 2, 0], [TUB.rim, TUB.height, TUB.rim], 0.15, 0.9),
  carry: { type: "held", at: [-0.12, 1.02, 0.32], turn: [0, 0, 0], hands: [palm, scooping], gaze: 0, view: { at: [-0.13, -0.3, 0.46], turn: [0, 0, 0] } },
  use: {
    type: "consume",
    start: "Take a handful",
    portions: HANDFULS,
    isMeal: true,
    leftover: THROW_AWAY,
    seconds: 1,
    hold: { at: [-0.1, 1.16, 0.3], turn: [0, 0, 0], hands: [palm, atTheMouth], gaze: 0.05, view: { at: [-0.1, -0.24, 0.42], turn: [0.1, 0, 0] } },
  },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.cue("bite", loudness) : sounds.cue("ballKnock", loudness * 0.06)),
};

function carveAfter(handfuls: number): Carver {
  const a = new Carver(1040, 0.06);
  const { foot, rim, height } = TUB;
  const lean = Math.atan2((rim - foot) / 2, height);
  a.box([foot, foot, height], [0, 0, height / 2], RED, 0, { taper: rim / foot });
  for (let side = 0; side < 4; side += 1) {
    a.at([0, 0, 0], [0, 0, (side * Math.PI) / 2], () => {
      for (const x of [-0.3, 0, 0.3]) a.quad(foot * 0.16, height, [x * (foot + rim) * 0.5, -(foot + rim) / 4 - 0.0008, height / 2], CREAM, { turn: [lean, 0, 0] });
    });
  }
  const heap = HEAPS[handfuls]!;
  a.quad(rim * 0.92, rim * 0.92, [0, 0, height + 0.0008], heap ? BUTTER : BOTTOM, { turn: [-Math.PI / 2, 0, 0] });
  for (let i = 0; i < heap; i += 1) {
    const [turn, away] = [i * 2.4, Math.sqrt((i + 0.4) / HEAPS[0]) * rim * 0.47];
    a.ball(0.0185 + a.random() * 0.004, [Math.cos(turn) * away, Math.sin(turn) * away, height + 0.022 - away * 0.35 - handfuls * 0.005], PUFFS[i % 2]!, 1, { rough: 0.2 });
  }
  return a;
}

export const carvePopcorn = () => Object.fromEntries(HEAPS.map((_, handfuls) => [assetAfter(handfuls), () => carveAfter(handfuls)]));
