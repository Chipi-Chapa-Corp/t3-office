import * as THREE from "three";
import type { SoundSpot } from "../soundEngine.ts";
import type { GoodShape } from "../world/kitFormat.ts";
import type { Vec } from "../world/sculptor.ts";
import { HAT_HEIGHT } from "../people/hat.ts";
import type { Verb } from "./goodKinds.ts";
import type { Handling } from "./handling.ts";
import { book } from "./kinds/book.ts";
import { clasp, gripped } from "./poses.ts";
import { SIP } from "./thingSounds.ts";
import { type Grip, type Hold, THROW_AWAY, type ThingMotion, type ThingPiece, type ThingUse } from "./thing.ts";

const BITTEN_AT = 0.4;
const LEFT_AFTER = [1, 0.8, 0.62, 0.45] as const;
const SIPS = 4;
const OPENS_AT = 0.05;
const FROM_THE_SIDE_AND_BEHIND: Vec = [-0.8, 0, -0.6];
const TO_THE_MOUTH: Vec = [0, 1.52, 0.2];
const TO_THE_LIPS: Vec = [0, 1.54, 0.19];
const SEEN_AT_THE_MOUTH: Vec = [0, -0.12, 0.2];
const TIPPED: Vec = [-0.8, 0, 0];

type InHand = Omit<Hold, "gaze">;

interface Used {
  readonly use: ThingUse;
  readonly left: (motion: ThingMotion) => number;
  readonly opened?: (motion: ThingMotion) => readonly ThingPiece[];
  readonly sound?: (sounds: SoundSpot, loudness: number) => void;
}

const WHOLE = () => 1;

function bringTo(point: Vec, seen: Vec, turn: Vec, end: Vec, grip: Grip): InHand {
  return { ...gripped(point, turn, end), hands: [grip, null], view: gripped(seen, turn, end) };
}

function eaten({ step, beat }: ThingMotion): number {
  return LEFT_AFTER[Math.max(0, beat < BITTEN_AT ? step - 1 : step)] ?? 0;
}

function eat({ size: [, h, d], girth: { at, half } }: GoodShape, handling: Handling, { hands: [palm] }: InHand): Used {
  const isLong = handling === "by the shaft";
  const grip = isLong ? clasp([...at], half[0], [-1, 0, 0], [0, 1, 0]) : palm!;
  const end: Vec = isLong ? [at[0], at[1], -d / 2] : [0, h * 0.8, -d / 2];
  const hold = bringTo(TO_THE_MOUTH, SEEN_AT_THE_MOUTH, isLong ? [0.25, 0, 0] : [0, 0, 0], end, grip);
  return {
    use: { type: "consume", start: "Bite", portions: LEFT_AFTER.length, seconds: 0.75, isMeal: true, leftover: null, hold: { ...hold, gaze: 0.12 } },
    left: eaten,
    sound: (sounds, loudness) => sounds.cue("bite", loudness),
  };
}

function bringToTheLips({ size: [, h], girth: { at, half } }: GoodShape, start: string, sound: NonNullable<Used["sound"]>): Used {
  const lip: Vec = [at[0], h, at[2] - Math.min(half[2], 0.04) * 0.8];
  const hold = bringTo(TO_THE_LIPS, SEEN_AT_THE_MOUTH, TIPPED, lip, clasp([...at], half[0], FROM_THE_SIDE_AND_BEHIND, [-0.6, 0, 0.8]));
  return {
    use: { type: "consume", start, portions: SIPS, seconds: 1.3, isMeal: true, leftover: THROW_AWAY, hold: { ...hold, gaze: -0.14 } },
    left: WHOLE,
    sound,
  };
}

const read = (): Used => ({
  use: book.use,
  left: ({ used }) => (used > OPENS_AT ? 0 : 1),
  opened: (motion) => book.pieces(motion).map(({ asset, matrix }) => ({ asset, matrix: motion.used > OPENS_AT ? matrix : null })),
  sound: (sounds) => sounds.cue("page"),
});

const wear = (): Used => ({ use: { type: "wear", start: "Put on", stop: "Take off", coversHair: true, on: { at: [0, HAT_HEIGHT, 0], turn: [-0.08, 0, 0] } }, left: WHOLE });

const isInOneHand = ({ hands: [right, left] }: InHand): boolean => right !== null && left === null;

export function useOf(verb: Verb | undefined, shape: GoodShape, handling: Handling, carry: InHand): Used | null {
  if (verb === "wear") return wear();
  if (verb === "read") return read();
  if (!verb || !isInOneHand(carry)) return null;
  if (verb === "eat") return eat(shape, handling, carry);
  return verb === "drink" ? bringToTheLips(shape, "Sip", (sounds, loudness) => sounds.play(SIP, loudness)) : bringToTheLips(shape, "Taste", (sounds, loudness) => sounds.cue("bite", loudness));
}

export function shrunkAround([x, y, z]: Vec, share: number): THREE.Matrix4 {
  return new THREE.Matrix4().makeTranslation(x, y, z).scale(new THREE.Vector3(share, share, share)).multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z));
}
