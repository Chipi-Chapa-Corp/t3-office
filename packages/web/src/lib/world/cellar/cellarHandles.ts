import { type CellarState, type Handle, HANDLES, type Lever, type LeverState } from "@t3-office/protocol";
import * as THREE from "three";
import type { BearerBody } from "../../things/bearerBody.ts";
import { reachTo } from "../../things/holding.ts";
import type { ThingHint } from "../../things/thingHands.ts";
import { type Placement, toWorldSpot } from "../plan.ts";
import type { Cellar } from "./cellarPlan.ts";
import { LEVER, LEVER_ACROSS } from "./leverPlan.ts";
import type { Switchboard } from "./switchboard.ts";

const ARM = 0.7;
const HAND_MS = 620;
const SWING_MS = 260;
const ABOVE_THE_HAND = 0.35;
const WORDS: Readonly<Record<Handle, readonly [off: string, on: string]>> = {
  light: ["Pull", "Push up"],
  music: ["Pull", "Push up"],
  ball: ["Pull", "Push up"],
  fog: ["Pull", "Push up"],
  laundry: ["Pull", "Push up"],
  wash: ["Start the wash", "Stop the wash"],
  steam: ["Let off steam", "Let off steam"],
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
  readonly hint: ThingHint;
  readonly away: number;
  press(): void;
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

  deedNear(x: number, z: number, state: CellarState, pull: (handle: Handle) => void): CellarDeed | null {
    const away = (handle: Handle) => Math.hypot(this.spotOf(handle).x - x, this.spotOf(handle).z - z);
    const nearest = HANDLES.filter((handle) => away(handle) < ARM).toSorted((a, b) => away(a) - away(b))[0];
    if (!nearest) return null;
    const { x: hintX, y, z: hintZ } = this.spotOf(nearest);
    return { away: away(nearest), hint: { at: [hintX, y + ABOVE_THE_HAND, hintZ], keys: [["E", WORDS[nearest][state[nearest].isOn ? 1 : 0]]] }, press: () => pull(nearest) };
  }

  reach(avatarId: string, body: BearerBody, state: CellarState, now: number): void {
    for (const handle of HANDLES) {
      const { by, at } = state[handle];
      const since = now - at;
      if (by !== avatarId || since > HAND_MS) continue;
      reachTo(body.arms[0], this.gripOf(handle, state, now), Math.sin((since / HAND_MS) * Math.PI) ** 0.5, -1);
    }
  }
}

export interface Pulling {
  readonly board: Switchboard;
  readonly selfId: string;
}
