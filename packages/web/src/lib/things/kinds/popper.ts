import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp, gripped } from "../poses.ts";
import { boxBody, onItsSide } from "../spots.ts";
import { AT_REST, CALM, THROW_AWAY, type ThingSpec } from "../thing.ts";

const HEIGHT = 0.19;
const MOUTH = 0.052;
const BASE = 0.03;
const TAU = Math.PI * 2;
const PAPERS = [0xf2603c, 0x3aa7a0, 0xf7c948, 0xf07fa5, 0x6d8fe0] as const;
const STILL = new THREE.Matrix4();
const AIMED: Vec = [0.5, 0, 0];
const HELD: Vec = [0, 0.07, 0];
const palm = clasp(HELD, 0.043, [-0.8, 0, -0.6], [-0.6, 0, 0.8]);
const rest = { roll: 0, lift: 0, motion: AT_REST };
const spent = { ...rest, motion: { ...AT_REST, step: 1 } };

export const POPPER_MOUTH: Vec = [0, HEIGHT, 0];

export const popper: ThingSpec = {
  name: "Party popper",
  model: "popper",
  afloat: CALM,
  isSolid: false,
  pieces: ({ step }) => [
    { asset: "popper", matrix: step === 0 ? STILL : null },
    { asset: "popper#spent", matrix: step === 0 ? null : STILL },
  ],
  paints: [0xe2483d, 0x3a86c8, 0x8c6fd6, 0x2f9f86],
  halfLength: MOUTH,
  rests: { put: rest, fallen: [spent, ...onItsSide(0.062)] },
  body: boxBody([0, HEIGHT / 2, 0], [MOUTH * 1.8, HEIGHT, MOUTH * 1.8], 0.3, 0.6),
  carry: { type: "held", at: [-0.2, 1.02, 0.32], turn: [0.15, 0, 0], hands: [palm, null], gaze: 0, view: { at: [-0.18, -0.28, 0.46], turn: [0.1, 0, 0] } },
  use: {
    type: "consume",
    start: "Pop!",
    portions: 1,
    seconds: 1.2,
    isMeal: false,
    leftover: THROW_AWAY,
    hold: { ...gripped([-0.12, 1.42, 0.42], AIMED, HELD), hands: [palm, null], gaze: -0.25, view: gripped([-0.1, -0.12, 0.5], AIMED, HELD) },
  },
  sound: (sounds, moment, loudness) => {
    if (moment !== "step") sounds.cue("ballKnock", loudness * 0.1);
  },
};

function drawTube(isSpent: boolean): Carver {
  const a = new Carver(1021, 0.08);
  const girth = (share: number) => BASE + (MOUTH - BASE) * share;
  a.lathe([[0, 0], [BASE - 0.004, 0], [BASE, 0.004], [MOUTH, HEIGHT - 0.012], [MOUTH - 0.006, HEIGHT - 0.012], [girth(0.6) - 0.008, HEIGHT * 0.6], [0, HEIGHT * 0.6]], [0, 0, 0], 0xffffff, 18, { smooth: 50, paint: true });
  for (const share of [0.22, 0.47, 0.72]) a.ring(girth(share) + 0.0006, 0.0042, [0, 0, share * (HEIGHT - 0.012)], 0xfff4dc, 18, 5);
  a.ring(MOUTH, 0.0055, [0, 0, HEIGHT - 0.012], 0xf6c64b, 20, 6);
  a.tube([[BASE - 0.004, 0, 0.008], [0.042, 0.004, 0.004], [0.055, -0.004, 0.003], [0.068, 0.002, 0.003]], 0.0022, 0xf6efe0, 4);
  if (!isSpent) {
    a.lathe([[MOUTH - 0.004, 0], [MOUTH - 0.008, 0.008], [0.02, 0.012], [0, 0.012]], [0, 0, HEIGHT - 0.012], 0xfff4dc, 18, { smooth: 40 });
    a.lathe([[0.02, 0], [0.02, 0.0025], [0, 0.003]], [0, 0, HEIGHT], 0xf6c64b, 5, { smooth: 10 });
    return a;
  }
  for (const [i, color] of PAPERS.entries()) {
    const [x, y] = [Math.cos((i / PAPERS.length) * TAU), Math.sin((i / PAPERS.length) * TAU)];
    const strand = [[0.02, -0.03], [0.036, 0.02], [0.062, 0.028], [0.07, -0.004], [0.066, -0.03 - i * 0.006]] as const;
    a.tube(strand.map(([r, z]): Vec => [x * r, y * r, HEIGHT + z]), 0.0035, color, 4);
  }
  return a;
}

export const carvePopper = () => ({ popper: () => drawTube(false), "popper#spent": () => drawTube(true) });
