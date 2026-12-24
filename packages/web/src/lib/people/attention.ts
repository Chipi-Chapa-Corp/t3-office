import * as THREE from "three";
import type { Skeleton } from "./skeleton.ts";

export interface Neighbour {
  readonly skeleton: Skeleton;
  readonly voice: number;
  readonly isWaving: boolean;
  readonly partner: Neighbour | null;
  readonly isMeetingHands: boolean;
  readonly isAsleep: boolean;
}

export interface Glance {
  readonly at: Neighbour;
  readonly turn: number;
  readonly tilt: number;
}

const HEARD_WITHIN = 8;
const CLOSE = { from: 2.6, until: 3.4 } as const;
const LINGER = 1.2;
const FURTHEST_BACK = 2.2;

const eyes = new THREE.Vector3();

export class Attention {
  readonly #random: () => number;
  readonly #near = new Set<Neighbour>();
  #watched: Neighbour | null = null;
  #left = 0;
  #untilGlance: number;

  constructor(random: () => number) {
    this.#random = random;
    this.#untilGlance = 4 + random() * 8;
  }

  choose(self: Neighbour, company: Iterable<Neighbour>, dt: number): Glance | null {
    this.#left -= dt;
    this.#untilGlance -= dt;
    if (self.partner) {
      const { head, leftHand } = self.partner.skeleton;
      this.#toHead(self, eyes.setFromMatrixPosition((self.isMeetingHands ? leftHand : head).matrixWorld));
      return this.#watch({ at: self.partner, turn: eyes.x, tilt: eyes.y }, LINGER);
    }
    let calling: { readonly glance: Glance; readonly away: number } | null = null;
    let current: Glance | null = null;
    const near: Glance[] = [];
    const nearBefore = new Set(this.#near);
    this.#near.clear();
    for (const other of company) {
      if (other === self) continue;
      eyes.setFromMatrixPosition(other.skeleton.head.matrixWorld);
      const away = this.#toHead(self, eyes);
      if (away > HEARD_WITHIN || Math.abs(eyes.x) > FURTHEST_BACK) continue;
      const glance = { at: other, turn: eyes.x, tilt: eyes.y };
      if (other === this.#watched) current = glance;
      if (away < (nearBefore.has(other) ? CLOSE.until : CLOSE.from)) {
        this.#near.add(other);
        near.push(glance);
      }
      const isCalling = other.voice > 0 || other.isWaving;
      if (isCalling && (!calling || other === this.#watched || (away < calling.away && calling.glance.at !== this.#watched))) calling = { glance, away };
    }
    if (calling) return this.#watch(calling.glance, LINGER);
    if (current && this.#left > 0) return current;
    const arrived = near.find(({ at }) => !nearBefore.has(at));
    if (arrived) return this.#watch(arrived, 2.2 + this.#random() * 1.6);
    if (near.length > 0 && this.#untilGlance <= 0) {
      this.#untilGlance = 6 + this.#random() * 9;
      return this.#watch(near[Math.floor(this.#random() * near.length)]!, 1.2 + this.#random() * 1.4);
    }
    this.#watched = null;
    return null;
  }

  #watch(glance: Glance, seconds: number): Glance {
    this.#watched = glance.at;
    this.#left = seconds;
    return glance;
  }

  #toHead({ skeleton: { body, head } }: Neighbour, point: THREE.Vector3): number {
    const [from, facing] = [head.matrixWorld.elements, body.matrixWorld.elements];
    const [x, y, z] = [point.x - from[12]!, point.y - from[13]!, point.z - from[14]!];
    const away = Math.hypot(x, z);
    const turn = Math.atan2(x, z) - Math.atan2(facing[8]!, facing[10]!);
    point.set(Math.atan2(Math.sin(turn), Math.cos(turn)), -Math.atan2(y, away), 0);
    return away;
  }
}
