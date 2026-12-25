import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { boxBody } from "../spots.ts";
import { clasp } from "../poses.ts";
import { AT_REST, CALM, type ThingSpec } from "../thing.ts";
import { CRUMBS } from "../thingSounds.ts";

const LENGTH = 0.25;
const CRUMB = 0xf7e7c0;
const SLASH = 0xf0c588;
const LEFT_AFTER = [1, 0.8, 0.62, 0.44, 0.28] as const;
const TAKEN_AT = 0.25;
const STILL = new THREE.Matrix4();
const HELD_AT = -0.08;
const palm = { ...clasp([0, 0.043, HELD_AT], 0.043, [0.5, -0.8, 0]), fold: 0.1 };
const rest = { roll: 0, lift: 0, motion: AT_REST };
const assetAfter = (tosses: number) => (tosses === 0 ? "bread" : `bread#${tosses}`);

export const bread: ThingSpec = {
  name: "Bread",
  model: "bread",
  afloat: CALM,
  isSolid: false,
  pieces: ({ step, beat }) => {
    const shown = Math.min(LEFT_AFTER.length - 1, Math.max(0, beat < TAKEN_AT ? step - 1 : step));
    return LEFT_AFTER.map((_, tosses) => ({ asset: assetAfter(tosses), matrix: tosses === shown ? STILL : null }));
  },
  paints: [0xd9944a, 0xc98240, 0xe0a55c],
  halfLength: LENGTH / 2,
  rests: { put: rest, fallen: [rest] },
  body: boxBody([0, 0.045, 0], [0.09, 0.09, LENGTH], 0.2, 0.8),
  carry: { type: "held", at: [-0.1, 1.05, 0.37], turn: [0.15, 1.25, 0], hands: [palm, null], gaze: 0, view: { at: [-0.22, -0.3, 0.56], turn: [-0.35, 0.9, 0] } },
  use: {
    type: "consume",
    start: "Toss crumbs",
    portions: LEFT_AFTER.length,
    seconds: 0.8,
    isMeal: false,
    leftover: null,
    hold: { at: [-0.08, 1.12, 0.58], turn: [0.3, 1.1, 0.2], hands: [palm, null], gaze: 0.35, view: { at: [-0.1, -0.22, 0.7], turn: [0.2, 0.5, 0.5] } },
  },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.play(CRUMBS, loudness) : sounds.cue("ballKnock", loudness * 0.1)),
};

function carveAfter(tosses: number): Carver {
  const a = new Carver(1011, 0.06);
  const length = LENGTH * LEFT_AFTER[tosses]!;
  const back = LENGTH / 2;
  const front = back - length;
  const loaf = Array.from({ length: 9 }, (_, i): Vec => [0, back - 0.012 - (i / 8) * (length - 0.012), 0.043]);
  a.tube(loaf, 0.043, 0xffffff, 12, { smooth: 80, paint: true });
  a.ball(0.042, [0, back - 0.016, 0.043], 0xffffff, 2, { stretch: [1, 0.8, 1], paint: true });
  if (tosses === 0) a.ball(0.042, [0, front + 0.004, 0.043], 0xffffff, 2, { stretch: [1, 0.8, 1], paint: true });
  else a.ball(0.0405, [0, front + 0.002, 0.043], CRUMB, 2, { stretch: [1, 0.32, 1] });
  for (let y = back - 0.045; y > front + 0.02; y -= 0.045) a.ball(0.028, [0, y, 0.0805], SLASH, 2, { stretch: [1, 0.3, 0.24], turn: [0, 0, 0.6] });
  return a;
}

export const carveBread = () => Object.fromEntries(LEFT_AFTER.map((_, tosses) => [assetAfter(tosses), () => carveAfter(tosses)]));
