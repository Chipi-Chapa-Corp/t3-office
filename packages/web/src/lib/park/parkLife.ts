import * as THREE from "three";
import type { Things } from "../things/things.ts";
import { GROUND_Y } from "../world/cityPlan.ts";
import type { Garden } from "../world/gardener.ts";
import type { KitBatch } from "../world/kitBatch.ts";
import type { Disc, Placement } from "../world/plan.ts";
import { DuckFlock, keepInPond } from "./ducks.ts";
import { Fireflies } from "./fireflies.ts";
import type { ParkSeat } from "./seats.ts";

const DUCKS = ["duck_drake", "duck_hen", "duck_hen", "duck_drake"] as const;
const WATER_Y = GROUND_Y + 0.03;
const CRUMBS = 9;
const CRUMBS_A_HANDFUL = 3;
const CRUMB_FLIES = 0.55;
const CRUMB_LASTS = 5;
const THROWN = 1.7;
const NEAR_POND = 4.5;
const SEEN_WITHIN = 55;
const ROPE_HEIGHT = 1.24;
const SWING = { width: 0.17, speed: 1.55, hang: 0.7, settles: 0.9 } as const;
const REST = 0.004;

interface Crumb {
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  age: number;
}

interface Hammock {
  readonly index: number;
  readonly at: Placement;
  swing: number;
  isUsed: boolean;
}

const BELOW_ROPE = new THREE.Matrix4().makeTranslation(0, -ROPE_HEIGHT, 0);
const place = new THREE.Matrix4();
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const spot = new THREE.Vector3();

function layAway(asset: string): Placement {
  return { asset, x: 0, y: -4, z: 0, rotY: 0, scale: 1 };
}

export class ParkLife {
  readonly placements: readonly Placement[];
  readonly #pond: Disc | null;
  readonly #fireflies: Fireflies;
  readonly #hammocks: readonly Hammock[];
  readonly #crumbs: Crumb[] = [];
  readonly #fed = new Map<string, number>();
  #flock: DuckFlock | null = null;
  #batch: { readonly kit: KitBatch; readonly garden: number; readonly own: number } | null = null;
  #crumbsShown = 0;

  constructor({ pond, placements, shaggy }: Pick<Garden, "pond" | "placements" | "shaggy">) {
    this.#fireflies = new Fireflies(shaggy, GROUND_Y);
    this.#pond = pond;
    this.#hammocks = placements.flatMap((at, index) => (at.asset === "hammock_sling" ? [{ index, at, swing: 0, isUsed: false }] : []));
    this.placements = [...this.#fireflies.placements, ...(pond ? [...DUCKS.map(layAway), ...Array.from({ length: CRUMBS }, () => layAway("crumb"))] : [])];
  }

  attach(kit: KitBatch, garden: number, own: number): void {
    this.#batch = { kit, garden, own };
    this.#flock = null;
  }

  swayOf(seat: ParkSeat): number {
    const hammock = this.#hammocks.find(({ at }) => Math.hypot(at.x - seat.x, at.z - seat.z) < 0.5);
    if (seat.asset !== "hammock" || !hammock) return 0;
    hammock.isUsed = true;
    return this.#angleOf(hammock) * SWING.hang;
  }

  live(dt: number, night: number, eye: { readonly x: number; readonly z: number }, things: Things, onQuack: (x: number, z: number) => void): boolean {
    if (!this.#batch) return false;
    const seconds = Date.now() / 1000;
    this.#fireflies.live(this.#batch.kit, this.#batch.own, night, seconds);
    const isSwinging = this.#swing(dt, this.#batch.kit, this.#batch.garden);
    if (!this.#pond || Math.hypot(eye.x - this.#pond.x, eye.z - this.#pond.z) > SEEN_WITHIN) return isSwinging;
    this.#flock ??= new DuckFlock(this.#pond, DUCKS.length, seconds);
    this.#catchCrumbs(this.#pond, things, onQuack);
    this.#flock.step(dt, seconds, this.#crumbs.at(-1)?.to ?? null);
    const ducks = this.#batch.own + this.#fireflies.placements.length;
    for (const [i, { x, z, yaw, dip }] of this.#flock.ducks.entries()) {
      place.makeRotationFromEuler(turn.set(dip, yaw, Math.sin(seconds * 1.7 + i) * 0.03)).setPosition(x, WATER_Y + Math.sin(seconds * 1.3 + i * 2) * 0.008 - dip * 0.03, z);
      this.#batch.kit.pose(ducks + i, place);
    }
    this.#dropCrumbs(dt, this.#batch.kit, ducks + DUCKS.length);
    return isSwinging;
  }

  #angleOf({ swing }: Hammock): number {
    return Math.sin((performance.now() / 1000) * SWING.speed) * SWING.width * swing;
  }

  #swing(dt: number, kit: KitBatch, first: number): boolean {
    let isMoving = false;
    for (const hammock of this.#hammocks) {
      const { at, index, isUsed, swing } = hammock;
      hammock.isUsed = false;
      if (!isUsed && swing === 0) continue;
      const eased = swing + ((isUsed ? 1 : 0) - swing) * Math.min(1, dt * SWING.settles);
      hammock.swing = !isUsed && eased < REST ? 0 : eased;
      place.makeRotationFromEuler(turn.set(this.#angleOf(hammock), at.rotY, 0)).setPosition(at.x, at.y + ROPE_HEIGHT, at.z);
      kit.pose(first + index, place.multiply(BELOW_ROPE));
      isMoving = true;
    }
    return isMoving;
  }

  #catchCrumbs(pond: Disc, { store, bearers }: Things, onQuack: (x: number, z: number) => void): void {
    for (const { id, by, step } of store.heldOf("bread")) {
      const known = this.#fed.get(id);
      this.#fed.set(id, step);
      if (known === undefined || step <= known) continue;
      const hand = bearers.carriageOf(by, id);
      if (!hand) continue;
      const from = new THREE.Vector3().setFromMatrixPosition(hand.matrix);
      spot.set(0, 0, THROWN).transformDirection(hand.matrix).multiplyScalar(THROWN).add(from);
      if (Math.hypot(from.x - pond.x, from.z - pond.z) > pond.r + NEAR_POND) continue;
      const lands = keepInPond(pond, spot);
      for (let i = 0; i < CRUMBS_A_HANDFUL; i += 1) this.#crumbs.push({ from, to: new THREE.Vector3(lands.x + Math.cos(i * 2.2 + step) * 0.16, WATER_Y, lands.z + Math.sin(i * 2.2 + step) * 0.16), age: -i * 0.05 });
      this.#crumbs.splice(0, Math.max(0, this.#crumbs.length - CRUMBS));
      onQuack(lands.x, lands.z);
    }
  }

  #dropCrumbs(dt: number, kit: KitBatch, first: number): void {
    for (const crumb of this.#crumbs) crumb.age += dt;
    while (this.#crumbs[0] && this.#crumbs[0].age > CRUMB_LASTS) this.#crumbs.shift();
    for (let i = 0; i < Math.max(this.#crumbs.length, this.#crumbsShown); i += 1) {
      const crumb = this.#crumbs[i];
      kit.setVisible(first + i, crumb !== undefined);
      if (!crumb) continue;
      const share = Math.min(1, Math.max(0, crumb.age / CRUMB_FLIES));
      spot.lerpVectors(crumb.from, crumb.to, share).setY(spot.y + Math.sin(share * Math.PI) * 0.35);
      kit.pose(first + i, place.makeTranslation(spot));
    }
    this.#crumbsShown = this.#crumbs.length;
  }
}
