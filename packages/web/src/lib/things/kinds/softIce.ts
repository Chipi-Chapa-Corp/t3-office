import * as THREE from "three";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { clasp, gripped } from "../poses.ts";
import { boxBody, onItsSide } from "../spots.ts";
import { AT_REST, CALM, THROW_AWAY, type ThingSpec } from "../thing.ts";
import { LICK } from "../thingSounds.ts";

const TAU = Math.PI * 2;
const WAFER = 0xe2ad66;
const CRUST = 0xc98d48;
const COLLAR = 0.092;
const TURNS = [[0.027, 0.024, 0.104], [0.021, 0.021, 0.136], [0.0125, 0.017, 0.164]] as const;
const LEFT_AFTER = [
  { turns: 3, hasFlake: true, isEmpty: false },
  { turns: 2, hasFlake: true, isEmpty: false },
  { turns: 1, hasFlake: false, isEmpty: false },
  { turns: 0, hasFlake: false, isEmpty: false },
  { turns: 0, hasFlake: false, isEmpty: true },
] as const;
const LICKS = LEFT_AFTER.length - 1;
const TAKEN_AT = 0.4;
const STILL = new THREE.Matrix4();
const TIPPED: Vec = [-0.42, 0, 0];
const palm = clasp([0, 0.028, 0], 0.032, [-0.8, 0, -0.6], [-0.6, 0, 0.8]);
const rest = { roll: 0, lift: 0, motion: AT_REST };
const assetAfter = (licks: number) => (licks === 0 ? "soft_ice" : `soft_ice#${licks}`);

export const softIce: ThingSpec = {
  name: "Ice cream",
  model: "soft_ice",
  afloat: CALM,
  isSolid: false,
  pieces: ({ step, beat }) => {
    const shown = Math.max(0, beat < TAKEN_AT ? step - 1 : step);
    return LEFT_AFTER.map((_, licks) => ({ asset: assetAfter(licks), matrix: licks === shown ? STILL : null }));
  },
  paints: [0xfff3da, 0xf49db0, 0xbfe0a0, 0x8a5a3e, 0xb9a5ea],
  halfLength: 0.045,
  rests: { put: rest, fallen: onItsSide(0.045, 0.07) },
  body: boxBody([0, 0.1, 0], [0.084, 0.2, 0.084], 0.05, 0.9),
  carry: { type: "held", at: [-0.2, 1.04, 0.34], turn: [0, 0, 0], hands: [palm, null], gaze: 0, view: { at: [-0.17, -0.24, 0.44], turn: [0, 0, 0] } },
  use: {
    type: "consume",
    start: "Lick",
    portions: LICKS,
    isMeal: true,
    leftover: THROW_AWAY,
    seconds: 1,
    hold: { ...gripped([0, 1.55, 0.22], TIPPED, [0, 0.14, 0]), hands: [palm, null], gaze: 0.12, view: gripped([0, -0.09, 0.24], TIPPED, [0, 0.14, 0]) },
  },
  sound: (sounds, moment, loudness) => (moment === "step" ? sounds.play(LICK, loudness) : sounds.cue("ballKnock", loudness * 0.08)),
};

function carveAfter(licks: number): Carver {
  const { turns, hasFlake, isEmpty } = LEFT_AFTER[licks]!;
  const a = new Carver(961, 0.06);
  const stem = 0.058;
  a.lathe([[0.024, 0], [0.026, 0.003], [0.031, stem]], [0, 0, 0], WAFER, 14, { smooth: 60 });
  for (let i = 0; i < 7; i += 1) a.box([0.004, 0.004, stem * 0.86], [Math.cos((i / 7) * TAU) * 0.0285, Math.sin((i / 7) * TAU) * 0.0285, stem / 2], CRUST);
  a.lathe([[0.031, 0.056], [0.041, 0.062], [0.044, COLLAR - 0.004], [0.042, COLLAR], [0.036, COLLAR], [0.03, COLLAR - 0.018], [0, COLLAR - 0.018]], [0, 0, 0], WAFER, 14, { smooth: 40 });
  if (turns === 0 && !isEmpty) a.ball(0.034, [0, 0, COLLAR - 0.02], 0xffffff, 2, { stretch: [1, 1, 0.5], paint: true });
  for (const [k, [reach, thick, height]] of TURNS.slice(0, turns).entries()) {
    const swirl = Array.from({ length: 13 }, (_, i): Vec => {
      const angle = (i / 12) * TAU * 1.08 + k * 1.4;
      return [Math.cos(angle) * reach, Math.sin(angle) * reach, height + (i / 12) * 0.022];
    });
    a.tube(swirl, thick, 0xffffff, 9, { smooth: 80, paint: true });
    a.ball(thick * 1.12, [0, 0, height + 0.016], 0xffffff, 1, { paint: true });
  }
  if (turns === 3) a.lathe([[0.015, 0], [0.011, 0.012], [0.004, 0.026], [0, 0.03]], [0.004, 0, 0.187], 0xffffff, 9, { smooth: 80, paint: true, turn: [0, 0.35, 0] });
  if (hasFlake) a.cylinder(0.0085, 0.1, [0.024, 0.012, 0.115], 0x6b412b, 0.002, 7, { turn: [-0.25, 0.42, 0] });
  return a;
}

export const carveSoftIce = () => Object.fromEntries(LEFT_AFTER.map((_, licks) => [assetAfter(licks), () => carveAfter(licks)]));
