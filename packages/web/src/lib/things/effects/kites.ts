import * as THREE from "three";
import type { Kit } from "../../world/kitMesh.ts";
import { KitBatch } from "../../world/kitBatch.ts";
import type { Placement } from "../../world/plan.ts";
import { DOWNWIND, gustAt } from "../../world/wind.ts";
import { KITE_TAIL } from "../kinds/kite.ts";

const LINE = { length: 10.5, indoors: 1, out: 4.5, back: 45, pieces: 14, sag: 0.09 } as const;
const BOWS = 7;
const APART = 0.36;
const SIZE = { sail: 1.9, bow: 2.1 } as const;
const CLIMB = { least: 0.42, more: 0.5 } as const;
const PULL = { stiffness: 5.5, damping: 2.6 } as const;
const RUNNING = 4;
const WANDER = { slow: 0.23, quick: 0.61, turn: 0.38, tip: 0.13 } as const;
const LONGEST_STEP = 1 / 30;
const FLAPS_ABOVE = 0.72;
const CEILING = 1.35;

const [aim, u, nose, across, next, before] = Array.from({ length: 6 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
const matrix = new THREE.Matrix4();
const size = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
const lay = (asset: string, tint: number): Placement => ({ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1, tint });

export interface Pilot {
  readonly id: string;
  readonly hand: THREE.Vector3;
  readonly paint: number;
  readonly isOutdoors: boolean;
}

export class Kite {
  readonly at: THREE.Vector3;
  readonly tail: readonly THREE.Vector3[];
  readonly #speed = new THREE.Vector3();
  readonly #hand: THREE.Vector3;
  readonly #seed: number;
  #length = 0.6;
  gust = 0;

  constructor(hand: THREE.Vector3, seed: number) {
    this.#hand = hand.clone();
    this.#seed = seed;
    this.at = hand.clone().add(UP);
    this.tail = Array.from({ length: BOWS }, () => this.at.clone());
  }

  fly(hand: THREE.Vector3, isOutdoors: boolean, time: number, dt: number): void {
    const step = Math.min(dt, LONGEST_STEP);
    const longest = isOutdoors ? LINE.length : LINE.indoors;
    this.#length += THREE.MathUtils.clamp(longest - this.#length, -LINE.back * step, LINE.out * step);
    before.copy(hand).sub(this.#hand).setY(0).divideScalar(Math.max(dt, 1e-3)).clampLength(0, RUNNING);
    this.#hand.copy(hand);
    this.gust = isOutdoors ? gustAt(this.at.x, this.at.z, time) : 0;
    const lift = Math.min(1, this.gust * 0.75 + before.length() / RUNNING + 0.18);
    const clock = time + this.#seed * 7;
    const turn = Math.sin(clock * WANDER.slow) * WANDER.turn + Math.sin(clock * WANDER.quick) * WANDER.turn * 0.4;
    aim.set(DOWNWIND[0], 0, DOWNWIND[1]).multiplyScalar(1.6).sub(before).setY(0).normalize().applyAxisAngle(UP, turn);
    const climb = isOutdoors ? CLIMB.least + CLIMB.more * lift + Math.sin(clock * WANDER.quick * 1.7) * WANDER.tip : CEILING;
    aim.multiplyScalar(Math.cos(climb)).setY(Math.sin(climb)).multiplyScalar(this.#length).add(hand);
    this.#speed.addScaledVector(aim.sub(this.at), PULL.stiffness * step).multiplyScalar(Math.exp(-PULL.damping * step));
    this.at.addScaledVector(this.#speed, step);
    this.at.sub(hand).clampLength(0, this.#length).add(hand);
  }

  frame(target: THREE.Matrix4): THREE.Matrix4 {
    u.copy(this.at).sub(this.#hand).normalize();
    across.crossVectors(UP, u).normalize();
    nose.crossVectors(u, across).addScaledVector(across, this.#speed.dot(across) * -0.22).normalize();
    across.crossVectors(u, nose);
    return target.makeBasis(across, u, nose).multiply(size.makeScale(SIZE.sail, SIZE.sail, SIZE.sail)).setPosition(this.at);
  }

  drag(root: THREE.Vector3, time: number, dt: number): void {
    const step = Math.min(dt, LONGEST_STEP);
    next.copy(root);
    this.tail.forEach((bow, i) => {
      const wave = Math.sin(time * 4.4 - i * 0.8 + this.#seed) * (1.1 + this.gust * 2);
      bow.x += (DOWNWIND[0] * (1.2 + this.gust * 3) - DOWNWIND[1] * wave) * step;
      bow.z += (DOWNWIND[1] * (1.2 + this.gust * 3) + DOWNWIND[0] * wave) * step;
      bow.y -= (2.6 - this.gust * 1.4) * step;
      next.copy(bow.sub(next).setLength(APART).add(next));
    });
  }
}

interface Flown {
  readonly kite: Kite;
  readonly batch: KitBatch;
}

const BOWS_FROM = 1 + LINE.pieces;

export class Kites {
  readonly root = new THREE.Group();
  readonly #flown = new Map<string, Flown>();

  fly(pilots: readonly Pilot[], kit: Kit, time: number, dt: number, flap: (at: THREE.Vector3, gust: number) => void): boolean {
    for (const [id, { batch }] of this.#flown) {
      if (pilots.some((pilot) => pilot.id === id)) continue;
      this.root.remove(batch.root);
      batch.dispose();
      this.#flown.delete(id);
    }
    for (const { id, hand, paint, isOutdoors } of pilots) {
      const { kite, batch } = this.#flown.get(id) ?? this.#launch(id, hand, paint, kit);
      const gustBefore = kite.gust;
      kite.fly(hand, isOutdoors, time, dt);
      if (gustBefore < FLAPS_ABOVE && kite.gust >= FLAPS_ABOVE) flap(kite.at, kite.gust);
      batch.pose(0, kite.frame(matrix));
      kite.drag(next.set(...KITE_TAIL).applyMatrix4(matrix), time, dt);
      const slack = LINE.sag * kite.at.distanceTo(hand) * (1.3 - kite.gust);
      const along = (share: number, target: THREE.Vector3) => target.lerpVectors(hand, kite.at, share).addScaledVector(UP, -4 * slack * share * (1 - share));
      for (let i = 0; i < LINE.pieces; i += 1) this.#stretch(batch, 1 + i, along(i / LINE.pieces, before), along((i + 1) / LINE.pieces, next));
      before.set(...KITE_TAIL).applyMatrix4(kite.frame(matrix));
      kite.tail.forEach((bow, i) => {
        this.#stretch(batch, BOWS_FROM + i * 2, before, bow);
        matrix.lookAt(bow, before, UP).multiply(size.makeScale(SIZE.bow, SIZE.bow, SIZE.bow)).setPosition(bow);
        batch.pose(BOWS_FROM + i * 2 + 1, matrix);
        before.copy(bow);
      });
    }
    return pilots.length > 0;
  }

  dispose(): void {
    for (const { batch } of this.#flown.values()) batch.dispose();
  }

  #launch(id: string, hand: THREE.Vector3, paint: number, kit: Kit): Flown {
    const pieces = [lay("kite#sail", paint), ...Array.from({ length: LINE.pieces }, () => lay("kite#line", paint)), ...Array.from({ length: BOWS }, () => [lay("kite#line", paint), lay("kite#bow", paint)]).flat()];
    const flown = { kite: new Kite(hand, id.length + id.charCodeAt(id.length - 1) * 1.7), batch: new KitBatch(kit, pieces, "street") };
    this.#flown.set(id, flown);
    this.root.add(flown.batch.root);
    return flown;
  }

  #stretch(batch: KitBatch, index: number, from: THREE.Vector3, to: THREE.Vector3): void {
    matrix.lookAt(to, from, UP).multiply(size.makeScale(1, 1, from.distanceTo(to))).setPosition(from);
    batch.pose(index, matrix);
  }
}
