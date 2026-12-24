import { MathUtils } from "three";
import { hiss, ringOf, tone } from "../homes/fittings/rings.ts";
import type { Moment, Motion, Use } from "./uses.ts";

const LID = { lasts: 0.9, up: 0.28, aside: -0.48, down: -0.81, lean: 1.25 } as const;
const BEES = { rise: 0.72, lasts: 1.6 } as const;
const HEAP = { lasts: 1.5, heave: 0.12, turn: 2.1 } as const;
const WATER = { lasts: 1.8, deep: 0.05 } as const;
const SEEDS = { lasts: 0.4, hidden: 0.12 } as const;

const ease = (share: number): number => MathUtils.smoothstep(share, 0, 1);

const LID_LIFTS = ringOf([tone(150, 0.09, 0.12, { shape: "triangle", to: 90 }), tone(110, 0.12, 0.09, { after: 0.75, shape: "triangle", to: 70 })], [hiss(900, 0.07, 0.3), hiss(420, 0.1, 0.1, { after: 0.75 })]);
const BUZZ = ringOf([tone(228, 0.012, 1.5, { shape: "sawtooth", to: 246 }), tone(171, 0.01, 1.5, { shape: "sawtooth", to: 164 })]);
const DIGGING = ringOf([], [0, 0.45, 0.9].flatMap((after) => [hiss(700, 0.1, 0.22, { after, width: 0.6 }), hiss(2600, 0.05, 0.16, { after: after + 0.12, width: 0.8 })]));
const POURING = ringOf([], [hiss(1800, 0.09, 1.5, { width: 0.5 }), hiss(600, 0.05, 1.7, { width: 0.8 })]);
const SEEDS_FALL = ringOf([], Array.from({ length: 14 }, (_, i) => hiss(4200 + ((i * 7) % 5) * 300, 0.05, 0.018, { after: i * 0.026, width: 3 })));

const liftedLid = (share: number): Motion => {
  const [up, over] = [ease(share / 0.4), ease((share - 0.3) / 0.7)];
  return { shift: [LID.aside * over, LID.up * up + (LID.down - LID.up) * over, 0], turn: [0, 0, LID.lean * over] };
};
const lidAt = ({ state, seconds }: Moment): Motion => liftedLid(state === 1 ? seconds / LID.lasts : state === 2 ? 1 : 1 - seconds / LID.lasts);
const beesAt = (pace: number) => ({ state, seconds, clock }: Moment): Motion => {
  const out = state === 1 ? ease(seconds / BEES.lasts) : state === 2 ? 1 : 1 - ease(seconds / LID.lasts);
  const swing = out * 0.14;
  return { shift: [swing * Math.sin(clock * 1.7 * pace), out * BEES.rise + swing * Math.sin(clock * 2.3 * pace), swing * Math.cos(clock * 1.3 * pace)], turn: [0, out > 0 ? clock * 3.1 * pace : 0, 0] };
};
const heapAt = ({ state, seconds }: Moment): Motion => {
  const share = Math.min(1, seconds / HEAP.lasts);
  return { shift: [0, HEAP.heave * Math.abs(Math.sin(share * Math.PI * 3)) * (1 - share), 0], turn: [0, HEAP.turn * (state ? ease(share) : 1 - ease(share)), 0] };
};
const sinking = (deep: number, lasts: number, isUpIn: 0 | 1) => ({ state, seconds }: Moment): Motion => ({ shift: [0, -deep * (state === isUpIn ? 1 - ease(seconds / lasts) : ease(seconds / lasts)), 0] });

export const GARDEN_USES = {
  barrier: [{
    title: "Warning lamp",
    centre: [-0.75, 1.1, -0.05],
    size: [0.26, 0.26, 0.26],
    states: [{ action: "Switch off" }, { action: "Switch on", isDark: true }],
    sound: (sounds, state) => sounds.playLampSwitch(state === 0),
  }],
  bee_hive: [{
    title: "Bee hive",
    centre: [0, 0.95, 0],
    size: [0.6, 0.6, 0.6],
    isWhole: true,
    states: [{ action: "Lift the lid" }, { action: "Take a honeycomb", lends: "honeycomb", isRunning: true }, { action: "Close the lid", isRunning: true }],
    sound: (sounds, state, loudness) => (state === 2 ? sounds.playPaperRustle() : sounds.play(LID_LIFTS, loudness)),
    moves: {
      lasts: BEES.lasts,
      parts: [
        { asset: "bee_hive#lid", at: [0, 1.11, 0], pose: lidAt },
        { asset: "bee_hive#bees", at: [0, 0.7, 0], pose: beesAt(1) },
        { asset: "bee_hive#bees", at: [0, 0.76, 0], pose: beesAt(-0.8) },
      ],
    },
    beat: { every: 1.5, sound: (sounds, _, loudness) => sounds.play(BUZZ, loudness) },
  }],
  bird_bath: [{
    title: "Bird bath",
    centre: [0, 0.8, 0],
    size: [0.94, 0.2, 0.94],
    isWhole: true,
    states: [{ action: "Let the water out", isInviting: true }, { action: "Fill it with water" }],
    sound: (sounds, _, loudness) => sounds.play(POURING, loudness),
    moves: { lasts: WATER.lasts, parts: [{ asset: "bird_bath#water", at: [0, 0.84, 0], pose: sinking(WATER.deep, WATER.lasts, 0) }] },
  }],
  bird_house: [{
    title: "Bird house",
    centre: [0, 2.24, 0.1],
    size: [0.34, 0.5, 0.5],
    isWhole: true,
    states: [{ action: "Put in seeds" }, { action: "Take the seeds out", isInviting: true }],
    sound: (sounds, _, loudness) => sounds.play(SEEDS_FALL, loudness),
    moves: { lasts: SEEDS.lasts, parts: [{ asset: "bird_house#seeds", at: [0, 2.13, 0.2], pose: sinking(SEEDS.hidden, SEEDS.lasts, 1) }] },
  }],
  compost_bin: [{
    title: "Compost",
    centre: [0, 0.55, 0],
    size: [1.1, 0.7, 1],
    isWhole: true,
    states: [{ action: "Turn it over" }, { action: "Turn it over" }],
    sound: (sounds, _, loudness) => sounds.play(DIGGING, loudness),
    moves: { lasts: HEAP.lasts, parts: [{ asset: "compost_bin#heap", at: [0, 0.44, 0], pose: heapAt }] },
  }],
} as const satisfies Readonly<Record<string, readonly Use[]>>;
