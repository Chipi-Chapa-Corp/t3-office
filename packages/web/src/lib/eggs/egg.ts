import type { Bench, Whereabouts } from "@t3-office/protocol";
import type * as THREE from "three";
import type { Ring } from "../audio/rings.ts";
import type { Crowd } from "../people/crowd.ts";
import type { Placement } from "../world/plan.ts";

export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Passer extends Spot {
  readonly id: string;
  readonly name: string;
}

export interface You extends Passer {
  readonly vx: number;
  readonly vz: number;
  readonly turn: number;
  readonly isUp: boolean;
  readonly isSeated: boolean;
  readonly holding: string | null;
}

export interface Flyer extends Spot {
  readonly id: string;
}

export interface Car extends Spot {
  readonly id: string;
  readonly yaw: number;
  readonly speed: number;
  readonly isYours: boolean;
}

export interface EggFrame {
  readonly dt: number;
  readonly clock: number;
  readonly clockMinute: number;
  readonly night: number;
  readonly rain: number;
  readonly eye: THREE.Vector3;
  readonly focus: THREE.Vector3;
  readonly you: You | null;
  readonly others: readonly Passer[];
  readonly flying: readonly Flyer[];
  readonly cars: readonly Car[];
}

export interface Fx {
  readonly matrix: number;
  readonly golden: number;
  readonly wasted: number;
  readonly chaos: number;
}

export interface Bearing {
  readonly head: number;
  readonly pace: number;
  readonly gravity: number;
  readonly hours: number;
}

export const UPRIGHT: Bearing = { head: 1, pace: 1, gravity: 1, hours: 0 };

export type BannerKind = "bonfire" | "wasted" | "cheat" | "toast";

export interface Banner {
  readonly id: number;
  readonly kind: BannerKind;
  readonly title: string;
  readonly subtitle: string;
}

export interface Line {
  readonly text: string;
  readonly key?: string;
  readonly isDone?: boolean;
}

export interface Bar {
  readonly label: string;
  readonly share: number;
  readonly color: string;
}

export interface Hud {
  readonly title: string;
  readonly lines?: readonly Line[];
  readonly bars?: readonly Bar[];
  readonly beats?: readonly number[];
  readonly chart?: readonly number[];
}

export interface Choice {
  readonly digit: number;
  readonly isAtWheel?: true;
  press(): void;
}

export interface Offer {
  readonly at: Spot;
  readonly reach: number;
  readonly verb: string;
  readonly isGift?: true;
  press(): void;
}

export interface Egg {
  readonly offers: readonly Offer[];
  readonly choices?: readonly Choice[];
  readonly hud?: Hud | null;
  readonly fx?: Partial<Fx>;
  readonly bearing?: Partial<Bearing>;
  step(frame: EggFrame): void;
  fell?(): void;
  dispose?(): void;
}

export interface Beyond {
  prepare(place: string): void;
  enter(place: string, copy: string): void;
  takeFarewell(place: string): string | null;
  readNote(where: Whereabouts, name: string): Bench | null;
}

export interface Outside {
  play(ring: Ring, at: Spot, reach?: number): void;
  burst(at: Spot, count: number, colors: readonly number[]): void;
  put(at: Pick<Spot, "x" | "z">): void;
  leap(push: Spot): void;
  fling(push: Spot): void;
  useUp(thing: string): void;
  fade(prop: Placement, gone: number): void;
  readonly beyond: Beyond;
  readonly crowd: Crowd;
}

export interface Notes {
  read(name: string): Bench | null;
  write(name: string, note: string): void;
}

export interface Memory {
  read(name: string): string | null;
  write(name: string, what: string): void;
}

export interface Troupe {
  show(piece: string, place: THREE.Matrix4 | null, gone?: number): void;
}

export interface Stage extends Outside {
  readonly notes: Notes;
  readonly memory: Memory;
  readonly purse: Purse;
  readonly troupe: Troupe;
  readonly root: THREE.Object3D;
  say(title: string, subtitle: string, kind?: BannerKind): void;
}

export interface Purse {
  readonly souls: number;
  earn(souls: number, at: Spot): void;
  refund(souls: number, at: Spot): void;
  spend(souls: number): boolean;
}

export interface Lot {
  find(asset: string): Placement | undefined;
  all(asset: string): readonly Placement[];
  isFree(x: number, z: number): boolean;
  groundAt(x: number, z: number): number;
}

export const awayFrom = (a: Pick<Spot, "x" | "z">, b: Pick<Spot, "x" | "z">): number => Math.hypot(a.x - b.x, a.z - b.z);
export const speedOf = ({ vx, vz }: Pick<You, "vx" | "vz">): number => Math.hypot(vx, vz);
export const isNear = (you: You | null, at: Spot, reach: number): you is You => you !== null && awayFrom(you, at) < reach && Math.abs(you.y - at.y) < 2.4;
export const above = ({ x, y, z }: Spot, up: number): Spot => ({ x, y: y + up, z });
export const headingTo = (from: Pick<Spot, "x" | "z">, to: Pick<Spot, "x" | "z">): number => Math.atan2(to.x - from.x, to.z - from.z);
