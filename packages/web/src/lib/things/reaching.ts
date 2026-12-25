import * as THREE from "three";
import type { BearerBody } from "./bearerBody.ts";
import { reachTo } from "./holding.ts";
import type { IncomingThing } from "./thingStage.ts";

const NOTICED = 0.95;
const EASE = 11;
const FOLLOWS_THROUGH = 0.14;
const SWINGS_DOWN = 2.8;
const SHOULDER = 1.25;
const OUT = 0.62;
const HARDLY = 0.02;

interface Reach {
  readonly at: THREE.Vector3;
  share: number;
  thrownFor: number;
}

const wish = new THREE.Vector3();

export class Reaching {
  readonly #reaches = new Map<string, Reach>();

  isReaching(avatarId: string): boolean {
    return this.#reaches.has(avatarId);
  }

  forget(avatarId: string): void {
    this.#reaches.delete(avatarId);
  }

  followThrough(avatarId: string, { gait: { root } }: BearerBody, yaw: number): void {
    const at = new THREE.Vector3(Math.sin(yaw), 0.35, Math.cos(yaw)).multiplyScalar(OUT).add(root.position);
    at.y += SHOULDER;
    this.#reaches.set(avatarId, { at, share: 1, thrownFor: FOLLOWS_THROUGH });
  }

  pose(avatarId: string, body: BearerBody, incoming: IncomingThing | null, dt: number): boolean {
    let reach = this.#reaches.get(avatarId);
    const isComing = incoming !== null && incoming.seconds > 0 && incoming.seconds < NOTICED && incoming.gap < SHOULDER;
    if (!reach && !isComing) return false;
    if (!reach) this.#reaches.set(avatarId, (reach = { at: new THREE.Vector3(...incoming!.spot.at), share: 0, thrownFor: 0 }));
    reach.thrownFor -= dt;
    const isHeldOut = isComing || reach.thrownFor > 0;
    if (!isComing) reach.at.y -= SWINGS_DOWN * dt;
    else if (reach.thrownFor <= 0) reach.at.lerp(wish.set(...incoming.spot.at), 1 - Math.exp(-EASE * dt));
    reach.share += (Number(isHeldOut) - reach.share) * (1 - Math.exp(-EASE * dt));
    if (!isHeldOut && reach.share < HARDLY) {
      this.#reaches.delete(avatarId);
      return false;
    }
    reachTo(body.arms[0], reach.at, reach.share, -1);
    return true;
  }
}
