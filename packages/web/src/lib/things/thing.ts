import type { HandsRequest, SolidShape, ThingState, WorkBench } from "@t3-office/protocol";
import type * as THREE from "three";
import type { TuneName } from "../boombox/tunes.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import type { Vec } from "../world/sculptor.ts";
import type { GoalKind } from "./goals.ts";

export interface ThingHome {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly pitch?: number;
  readonly press?: Press;
}

export interface Press {
  readonly title: string;
  readonly action: string;
  readonly request: HandsRequest | { readonly type: "lend"; readonly kind: string; readonly told: WorkBench | null };
}

export interface ThingMotion {
  readonly travel: number;
  readonly pedalling: number;
  readonly steer: number;
  readonly stands: boolean;
  readonly step: number;
  readonly beat: number;
  readonly used: number;
  readonly isDrawing: boolean;
  readonly swing: readonly [side: number, ahead: number];
  readonly feet: readonly [THREE.Matrix4, THREE.Matrix4] | null;
}

export const AT_REST: ThingMotion = { travel: 0, pedalling: 0, steer: 0, stands: false, step: 0, beat: 1, used: 0, isDrawing: false, swing: [0, 0], feet: null };

export const CALM = { seconds: 0, motion: (_seconds: number, end: ThingMotion) => end } as const;

export interface ThingPiece {
  readonly asset: string;
  readonly matrix: THREE.Matrix4 | null;
}

export interface ThingRest {
  readonly roll: number;
  readonly lift: number;
  readonly motion: ThingMotion;
}

export interface Leaning {
  readonly toward: number;
  readonly rest: ThingRest;
  readonly hold: readonly [side: number, ahead: number];
}

export interface Pose {
  readonly at: Vec;
  readonly turn: Vec;
}

export interface Grip {
  readonly at: Vec;
  readonly palm: Vec;
  readonly fingers: Vec | null;
  readonly fold: number;
}

export interface Hold extends Pose {
  readonly hands: readonly [right: Grip | null, left: Grip | null];
  readonly gaze: number;
  readonly view: Pose & Partial<Pick<Hold, "hands">>;
}

export interface Dribble {
  readonly beside: readonly [side: number, ahead: number];
  readonly seenBeside: readonly [side: number, ahead: number];
  readonly hand: number;
  readonly radius: number;
  readonly seconds: number;
}

export interface Seat {
  readonly hip: readonly [number, number];
  readonly grips: Vec;
  readonly steering: readonly [low: readonly [number, number], high: readonly [number, number]];
  readonly lamp: Vec;
  readonly crank: readonly [number, number];
  readonly crankLength: number;
  readonly feetSpread: number;
  readonly wheelBase: number;
  readonly metresPerPedalTurn: number;
}

export type RideOn = ({ readonly type: "bicycle" } & Seat) | { readonly type: "board" | "scooter" | "blades" };

export type ThingCarry =
  | ({ readonly type: "held" } & Hold)
  | { readonly type: "beside"; readonly offset: readonly [side: number, ahead: number]; readonly grip: Grip };

export interface Signals {
  readonly keys: Readonly<Record<string, number>>;
  readonly hint: readonly [key: string, action: string];
  readonly sound: (sounds: OfficeSoundEngine, signal: number, loudness: number, id: string) => void;
}

export interface Throw {
  readonly start: string;
  readonly speed: number;
  readonly loft: number;
  readonly aims: GoalKind | "people" | "hoop" | null;
}

export interface Drawing {
  readonly action: string;
  readonly figures: number;
  readonly seconds: number;
  readonly isDown: (share: number) => boolean;
  readonly hold: (figure: number, share: number) => Hold;
}

export type ThingUse =
  | { readonly type: "ride"; readonly start: string; readonly stop: string; readonly on: RideOn; readonly signals: Signals }
  | ({ readonly type: "throw"; readonly windUp: Hold | null } & Throw)
  | { readonly type: "release"; readonly start: string }
  | { readonly type: "spray" }
  | { readonly type: "fixed" }
  | { readonly type: "wipe"; readonly start: string }
  | {
      readonly type: "consume";
      readonly start: string;
      readonly portions: number;
      readonly seconds: number;
      readonly hold: Hold;
      readonly isMeal: boolean;
      readonly leftover: Throw | null;
    }
  | { readonly type: "read"; readonly start: string; readonly next: string; readonly stop: string; readonly pages: number; readonly hold: Hold }
  | {
      readonly type: "raise";
      readonly start: string;
      readonly again: string | null;
      readonly stop: string;
      readonly seconds: number;
      readonly burnsOut: boolean;
      readonly hold: (beat: number) => Hold;
      readonly draws?: Drawing;
    }
  | { readonly type: "play"; readonly start: string; readonly stop: string; readonly seconds: number; readonly hold: (signal: number, beat: number) => Hold; readonly hush: (sounds: OfficeSoundEngine, id: string) => void; readonly signals: Signals }
  | { readonly type: "snap"; readonly start: string; readonly turn: string; readonly stop: string; readonly seconds: number; readonly hold: Hold }
  | { readonly type: "tug"; readonly start: string; readonly seconds: number }
  | { readonly type: "pour"; readonly start: string; readonly stop: string; readonly seconds: number; readonly hold: Hold }
  | { readonly type: "tune"; readonly start: string; readonly next: string; readonly stop: string; readonly tunes: readonly TuneName[]; readonly hold: Hold }
  | { readonly type: "wear"; readonly start: string; readonly stop: string; readonly coversHair: boolean; readonly on: Pose };

export interface RollingBody {
  readonly type: "round";
  readonly radius: number;
  readonly bounce: number;
  readonly drag: number;
}

export interface GlidingBody {
  readonly type: "disc";
  readonly radius: number;
}

export interface FloatingBody {
  readonly type: "light";
}

export interface FragileBody {
  readonly type: "fragile";
  readonly radius: number;
}

export interface SoaringBody {
  readonly type: "plane";
  readonly radius: number;
}

export interface RigidBody {
  readonly type: "rigid";
  readonly centre: Vec;
  readonly size: Vec;
  readonly corners: readonly Vec[];
  readonly bounce: number;
  readonly friction: number;
  readonly sparks: boolean;
}

export type ThingMoment = "take" | "put" | "step" | "knock" | "scrape" | "vanish";

export type Made = NonNullable<ThingState["made"]>;

export interface Look {
  readonly asset: string;
  readonly changesAt: number;
}

export interface ThingSpec {
  readonly name: string;
  readonly model: string;
  readonly isSolid: boolean;
  readonly shapes?: readonly SolidShape[];
  readonly pieces: (motion: ThingMotion) => readonly ThingPiece[];
  readonly looks?: (id: string, made: Made, now: number) => Look;
  readonly afloat: { readonly seconds: number; readonly motion: (seconds: number, end: ThingMotion) => ThingMotion };
  readonly paints: readonly number[];
  readonly halfLength: number;
  readonly rests: Readonly<{ readonly put: ThingRest; readonly fallen: readonly ThingRest[] }>;
  readonly hung?: ThingRest;
  readonly isPaper?: true;
  readonly isShelter?: true;
  readonly isPinned?: true;
  readonly leaning?: readonly Leaning[];
  readonly dribble?: Dribble;
  readonly body: RollingBody | GlidingBody | FloatingBody | FragileBody | SoaringBody | RigidBody;
  readonly carry: ThingCarry;
  readonly use: ThingUse;
  readonly sound: (sounds: OfficeSoundEngine, moment: ThingMoment, loudness: number) => void;
}

export const THROW_AWAY: Throw = { start: "Throw away", speed: 6, loft: 0.5, aims: "bin" };

export function throwOf({ use }: ThingSpec, step: number): Throw | null {
  if (use.type === "throw") return use;
  return use.type === "consume" && step >= use.portions ? use.leftover : null;
}
