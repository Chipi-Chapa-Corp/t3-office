import { type CellarState, type Handle, HANDLES, type Lever, type LeverState } from "@t3-office/protocol";
import * as THREE from "three";
import type { BearerBody } from "../../things/bearerBody.ts";
import { reachTo } from "../../things/holding.ts";
import type { ThingHint } from "../../things/thingHands.ts";
import { type Footing, type Placement, toWorldSpot } from "../plan.ts";
import type { Cellar } from "./cellarPlan.ts";
import { LEVER, LEVER_ACROSS } from "./leverPlan.ts";
import type { Switchboard } from "./switchboard.ts";

const ARM = 0.7;
const STEP_UP: Readonly<Record<Handle, number>> = { light: 0.6, music: 0.6, ball: 0.6, fog: 0.6, laundry: 0.6, wash: 0.6, steam: 0.2 };
const LOOKED_AT = 0.5;
const HAND_MS = 620;
const SWING_MS = 260;
const ABOVE_THE_HAND = 0.35;
const WORDS: Readonly<Record<Handle, readonly [title: string, off: string, on: string]>> = {
  light: ["Lights out", "Pull", "Push up"],
  music: ["Music", "Pull", "Push up"],
  ball: ["Mirror ball", "Pull", "Push up"],
  fog: ["Fog", "Pull", "Push up"],
  laundry: ["Laundry", "Pull", "Push up"],
  wash: ["Washing machine", "Start the wash", "Stop the wash"],
  steam: ["Boiler", "Let off steam", "Let off steam"],
};
const FIXED = {
  wash: { on: "washing_machines", aside: -0.14, up: 0.82, ahead: 0.33 },
  steam: { on: "boiler", aside: 0.62, up: 1.02, ahead: 0.47 },
} as const;

const [matrix, turn, grip] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Vector3()];
export const smooth = (share: number): number => share * share * (3 - 2 * share);

const isLever = (handle: Handle): handle is Lever => handle in LEVER_ACROSS;

export function leverMatrix(cellar: Cellar, lever: Lever, { isOn, at }: LeverState, now: number): THREE.Matrix4 {
  const swung = smooth(THREE.MathUtils.clamp((now - at) / SWING_MS, 0, 1));
  const { x, z } = toWorldSpot(cellar, LEVER_ACROSS[lever], cellar.back + LEVER.out);
  return matrix
    .makeRotationY(cellar.rotY)
    .setPosition(x, cellar.y + LEVER.pivot, z)
    .multiply(turn.makeRotationX(THREE.MathUtils.lerp(LEVER.up, LEVER.down, isOn ? swung : 1 - swung)));
}

export interface CellarDeed {
  readonly away: number;
  readonly hint: ThingHint;
  readonly press: () => void;
}

export class CellarHandles {
  readonly #cellar: Cellar;
  readonly #spots: ReadonlyMap<Handle, THREE.Vector3>;

  constructor(cellar: Cellar, placements: readonly Placement[]) {
    this.#cellar = cellar;
    this.#spots = new Map(HANDLES.map((handle) => {
      if (isLever(handle)) {
        const { x, z } = toWorldSpot(cellar, LEVER_ACROSS[handle], cellar.back + LEVER.out);
        return [handle, new THREE.Vector3(x, cellar.y + LEVER.lamp, z)];
      }
      const { on, aside, up, ahead } = FIXED[handle];
      const { x, z } = toWorldSpot(placements.find(({ asset }) => asset === on)!, aside, ahead);
      return [handle, new THREE.Vector3(x, cellar.y + up, z)];
    }));
  }

  spotOf(handle: Handle): THREE.Vector3 {
    return this.#spots.get(handle)!;
  }

  gripOf(handle: Handle, state: CellarState, now: number): THREE.Vector3 {
    return isLever(handle) ? grip.set(0, LEVER.length, 0).applyMatrix4(leverMatrix(this.#cellar, handle, state[handle], now)) : this.spotOf(handle);
  }

  deedNear({ x, z }: Pick<Footing, "x" | "z">, facing: number, state: CellarState, pull: (handle: Handle) => void): CellarDeed | null {
    const within = HANDLES.flatMap((handle) => {
      const [across, along] = [this.spotOf(handle).x - x, this.spotOf(handle).z - z];
      const away = Math.hypot(across, along);
      const ahead = Math.cos(Math.atan2(across, along) - facing);
      return away < ARM + STEP_UP[handle] ? [{ handle, away, score: away - ahead * LOOKED_AT }] : [];
    });
    if (within.length === 0) return null;
    const { handle, away } = within.reduce((best, next) => (next.score < best.score ? next : best));
    const [title, off, on] = WORDS[handle];
    const { x: hintX, y, z: hintZ } = this.spotOf(handle);
    return { away, hint: { title, at: [hintX, y + ABOVE_THE_HAND, hintZ], keys: [["E", state[handle].isOn ? on : off]] }, press: () => pull(handle) };
  }

  stepUp(avatarId: string, position: THREE.Vector3, state: CellarState, now: number): void {
    for (const [handle, share] of this.#pulledBy(avatarId, state, now)) {
      const { x, z } = this.spotOf(handle);
      const step = Math.max(0, 1 - ARM / Math.hypot(x - position.x, z - position.z)) * share;
      position.x += (x - position.x) * step;
      position.z += (z - position.z) * step;
    }
  }

  reach(avatarId: string, body: BearerBody, state: CellarState, now: number): void {
    for (const [handle, share] of this.#pulledBy(avatarId, state, now)) reachTo(body.arms[0], this.gripOf(handle, state, now), share, -1);
  }

  #pulledBy(avatarId: string, state: CellarState, now: number): readonly (readonly [handle: Handle, share: number])[] {
    return HANDLES.flatMap((handle) => {
      const { by, at } = state[handle];
      const since = now - at;
      return by === avatarId && since >= 0 && since < HAND_MS ? [[handle, Math.sin((since / HAND_MS) * Math.PI) ** 0.5] as const] : [];
    });
  }
}

export interface Pulling {
  readonly board: Switchboard;
  readonly selfId: string;
}
