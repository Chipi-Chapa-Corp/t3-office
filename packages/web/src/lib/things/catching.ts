import { WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { turnBetween } from "../gait3d.ts";
import type { HandsWorld, OwnBody } from "./thingHands.ts";
import type { IncomingThing, ThingStage } from "./thingStage.ts";

const JUST_THROWN_MS = 700;
const CATCH = { reach: 1.25, foreseen: 1.2, atHand: 0.035 } as const;
const BY_ITSELF = { reach: 0.5, pace: 1, facing: 1.1 } as const;

function comesAtThem({ spec, spot: { at }, gap }: IncomingThing, { x, y, vx, vy, angle }: OwnBody): boolean {
  const [aside, ahead] = [at[0] - x * WORLD_SCALE, at[2] - y * WORLD_SCALE];
  const isStillComing = gap < BY_ITSELF.reach && Math.hypot(aside, ahead) > BY_ITSELF.reach;
  if (spec.body.type === "fragile" || !isStillComing || Math.hypot(vx, vy) * WORLD_SCALE > BY_ITSELF.pace) return false;
  return Math.abs(turnBetween(angle, Math.atan2(aside, ahead))) < BY_ITSELF.facing;
}

export class Catching {
  readonly #stage: ThingStage;
  #awaited: string | null = null;
  #threwAt = -Infinity;

  constructor(stage: ThingStage) {
    this.#stage = stage;
  }

  get threwAt(): number {
    return this.#threwAt;
  }

  noteThrow(): void {
    this.#threwAt = performance.now();
  }

  isAwaiting({ id }: IncomingThing): boolean {
    return this.#awaited === id;
  }

  incoming({ self, elevation, isBusy }: HandsWorld): IncomingThing | null {
    if (isBusy || performance.now() - this.#threwAt < JUST_THROWN_MS) return null;
    const incoming = this.#stage.incomingTo(new THREE.Vector3(self.x * WORLD_SCALE, elevation, self.y * WORLD_SCALE));
    return incoming && incoming.gap < CATCH.reach && incoming.seconds < CATCH.foreseen ? incoming : null;
  }

  reachOut(world: HandsWorld): boolean {
    const incoming = this.incoming(world);
    if (incoming) this.#awaited = incoming.id;
    return incoming !== null;
  }

  caught(world: HandsWorld): IncomingThing | null {
    const incoming = this.incoming(world);
    if (incoming && comesAtThem(incoming, world.self)) this.#awaited = incoming.id;
    if (incoming?.id !== this.#awaited) this.#awaited = null;
    if (!incoming || this.#awaited === null || incoming.seconds > CATCH.atHand) return null;
    this.#awaited = null;
    return incoming;
  }
}
