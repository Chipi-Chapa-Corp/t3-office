import { WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { SAME_STOREY } from "../world/floors.ts";
import { isSpringy } from "./ballPlay.ts";
import type { HandsWorld, OwnBody } from "./thingHands.ts";
import type { FoundThing } from "./thingStage.ts";

const TOUCH = { ahead: 1.7, faster: 2, aims: 2.4 } as const;
const FOOT = { reach: 0.26, highest: 0.6, controls: 1.4, strays: 0.12 } as const;
const SHOVE = { share: 1.25, lift: 0.28 } as const;
const SLOWEST = 1.5;
const BETWEEN_MS = 260;
const SPEEDING_UP = { share: 1.1, betweenMs: 60 } as const;

interface Touch {
  readonly thing: FoundThing;
  readonly push: THREE.Vector3;
}

export function runningOf({ vx, vy }: OwnBody): THREE.Vector3 {
  return new THREE.Vector3(vx * WORLD_SCALE, 0, vy * WORLD_SCALE);
}

function touchAhead(running: THREE.Vector3, away: THREE.Vector3): THREE.Vector3 {
  const faster = TOUCH.faster * (1 - away.length() / TOUCH.ahead);
  return running.clone().setLength(TOUCH.aims).sub(away).setLength(running.length() + faster);
}

function shove(running: THREE.Vector3, away: THREE.Vector3): THREE.Vector3 {
  const pace = running.length();
  return running.clone().normalize().add(away.clone().normalize()).setLength(pace * SHOVE.share).setY(pace * SHOVE.lift);
}

function reachFor(loose: readonly FoundThing[], atFeet: string | null, feet: THREE.Vector3, running: THREE.Vector3): Touch | null {
  for (const thing of loose) {
    const { spec, spot } = thing;
    const away = new THREE.Vector3(...spot.at).sub(feet);
    const height = away.y;
    away.setY(0);
    if (spec.use.type !== "throw" || spec.body.type === "fragile" || spec.isPaper || height > FOOT.highest || height < -SAME_STOREY) continue;
    const ahead = away.dot(running) / running.length();
    const isTouching = away.length() < FOOT.reach + spec.halfLength && (ahead > 0 || thing.id === atFeet);
    const isStraying = thing.id === atFeet && ahead > 0 && away.length() < FOOT.controls && Math.sqrt(away.lengthSq() - ahead ** 2) > FOOT.strays;
    if (!isTouching && !isStraying) continue;
    return { thing, push: isSpringy(spec) ? touchAhead(running, away) : shove(running, away) };
  }
  return null;
}

export class Footwork {
  #atFeet: { readonly id: string; readonly pace: number } | null = null;

  touch(loose: readonly FoundThing[], { self, elevation }: Pick<HandsWorld, "self" | "elevation">, kickedAt: number): Touch | null {
    const running = runningOf(self);
    const pace = running.length();
    const isSpeedingUp = this.#atFeet !== null && pace > this.#atFeet.pace * SPEEDING_UP.share;
    if (pace < SLOWEST || performance.now() - kickedAt < (isSpeedingUp ? SPEEDING_UP.betweenMs : BETWEEN_MS)) return null;
    const touched = reachFor(loose, this.#atFeet?.id ?? null, new THREE.Vector3(self.x * WORLD_SCALE, elevation, self.y * WORLD_SCALE), running);
    if (touched) this.#atFeet = isSpringy(touched.thing.spec) ? { id: touched.thing.id, pace } : null;
    return touched;
  }

  leave(): void {
    this.#atFeet = null;
  }
}
