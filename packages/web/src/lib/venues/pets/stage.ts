import * as THREE from "three";
import { turnBetween } from "../../gait3d.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { LiveRoom, Piece } from "../venue.ts";
import { type Note, sinceOf } from "./clockwork.ts";
import { type Creature, JOINTS } from "./joints.ts";

const WINGS: Vec = [0, 1, -6];
const FRESH = 1.2;
const TURNS = 9;
const SETTLES = 8;
const LEAPS = 1.2;
const CREEPS = 0.02;
const ON_THE_HEAD: ReadonlySet<string> = new Set(["ears", "left_ear", "right_ear", "eyes", "snout"]);
const BLINKS = { every: 4.3, for: 0.13 } as const;

export const cast = (names: Readonly<Record<string, Pick<Piece, "asset" | "tint">>>): Record<string, Piece> => Object.fromEntries(Object.entries(names).map(([name, piece]) => [name, { ...piece, at: WINGS }]));
export const several = (count: number, name: string, piece: (i: number) => Pick<Piece, "asset" | "tint">): Record<string, Piece> => cast(Object.fromEntries(Array.from({ length: count }, (_, i) => [`${name}_${i}`, piece(i)])));

export function troupe<C extends Creature>(creature: C, members: readonly Readonly<Record<keyof (typeof JOINTS)[C] & string, Pick<Piece, "asset" | "tint">>>[]): Record<string, Piece> {
  return cast(Object.fromEntries(members.flatMap((parts, i) => Object.entries<Pick<Piece, "asset" | "tint">>(parts).map(([joint, piece]) => [`${creature}_${i}_${joint}`, piece]))));
}

export class Showing {
  readonly #room: LiveRoom;
  readonly #known = new Map<string, boolean>();

  constructor(room: LiveRoom) {
    this.#room = room;
  }

  set(name: string, isShown: boolean): void {
    if (this.#known.get(name) === isShown) return;
    this.#known.set(name, isShown);
    this.#room.show(name, isShown);
  }
}

export interface Bearing {
  readonly at: Vec;
  readonly heading: number;
  readonly pitch?: number;
  readonly roll?: number;
  readonly size?: number;
}

export interface Bend {
  readonly turn?: Vec;
  readonly shift?: Vec;
  readonly size?: Vec;
}

const [root, head, part] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
const [spot, spin, stretch, angles] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Euler()];

function place(into: THREE.Matrix4, [x, y, z]: Vec, [pitch, yaw, roll]: Vec, size: Vec): THREE.Matrix4 {
  return into.compose(spot.set(x, y, z), spin.setFromEuler(angles.set(pitch, yaw, roll, "YXZ")), stretch.set(...size));
}

export function setDown(room: LiveRoom, name: string, at: Vec, turn: Vec = [0, 0, 0], size: Vec = [1, 1, 1]): void {
  room.pose(name, place(root, at, turn, size));
}

export function perform<C extends Creature>(room: LiveRoom, name: string, creature: C, { at, heading, pitch = 0, roll = 0, size = 1 }: Bearing, bends: Partial<Record<keyof (typeof JOINTS)[C], Bend>>): void {
  place(root, at, [pitch, heading, roll], [size, size, size]);
  const joints: Readonly<Record<string, Vec>> = JOINTS[creature];
  const given: Readonly<Partial<Record<string, Bend>>> = bends;
  for (const [joint, [x, y, z]] of Object.entries(joints)) {
    const { turn = [0, 0, 0], shift = [0, 0, 0], size: own = [1, 1, 1] } = given[joint] ?? {};
    const isOnHead = ON_THE_HEAD.has(joint) && joints.head !== undefined;
    const [hx, hy, hz] = isOnHead ? joints.head! : [0, 0, 0];
    place(part, [x - hx + shift[0], y - hy + shift[1], z - hz + shift[2]], turn, own).premultiply(isOnHead ? head : root);
    if (joint === "head") head.copy(part);
    room.pose(`${name}_${joint}`, part);
  }
}

export const breathAt = (clock: number, i: number, deep = 0.016): Bend => {
  const swell = Math.sin(clock * 2.6 + i * 1.9) * deep;
  return { size: [1 + swell, 1 + swell * 0.7, 1] };
};
export const flickAt = (clock: number, i: number): number => Math.max(0, Math.sin(clock * 0.83 + i * 2.7) - 0.93) * 7 * Math.sin(clock * 24);
export const blinkAt = (clock: number, i: number): Bend => ({ size: [1, (clock + i * 1.7) % BLINKS.every < BLINKS.for ? 0.12 : 1, 1] });

export interface Steps {
  readonly heading: number;
  readonly speed: number;
  readonly way: number;
}

export class Walker {
  #at: Vec | null = null;
  #heading = 0;
  #speed = 0;
  #way = 0;

  step([x, y, z]: Vec, look: number, dt: number): Steps {
    const [dx, dz] = this.#at ? [x - this.#at[0], z - this.#at[2]] : [0, 0];
    const far = Math.hypot(dx, dz);
    if (!this.#at || far > LEAPS) [this.#heading, this.#speed] = [look, 0];
    else {
      const goal = far > CREEPS * dt ? Math.atan2(dx, dz) : look;
      this.#heading += turnBetween(this.#heading, goal) * (1 - Math.exp(-TURNS * dt));
      this.#speed += (far / dt - this.#speed) * (1 - Math.exp(-SETTLES * dt));
      this.#way += far;
    }
    this.#at = [x, y, z];
    return { heading: this.#heading, speed: this.#speed, way: this.#way };
  }
}

export class News {
  #seen: number | null = null;

  isFresh(note: Note, clock: number): boolean {
    const isNew = note !== null && note.at !== this.#seen;
    this.#seen = note?.at ?? null;
    return isNew && sinceOf(note, clock) < FRESH;
  }
}

export class Ticker {
  #count: number | null = null;

  isNext(count: number): boolean {
    const isNew = this.#count !== null && count !== this.#count;
    this.#count = count;
    return isNew;
  }
}

export const settle = (from: number, to: number, pace: number, dt: number): number => from + (to - from) * (1 - Math.exp(-pace * dt));
export const awayFrom = ([ax, , az]: Vec, [bx, , bz]: Vec): number => Math.hypot(ax - bx, az - bz);
