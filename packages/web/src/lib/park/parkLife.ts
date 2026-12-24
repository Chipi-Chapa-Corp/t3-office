import * as THREE from "three";
import type { Things } from "../things/things.ts";
import { GROUND_Y } from "../world/cityPlan.ts";
import type { Garden } from "../world/gardener.ts";
import type { KitBatch } from "../world/kitBatch.ts";
import type { Disc, Placement } from "../world/plan.ts";
import { DuckFlock, keepInPond } from "./ducks.ts";

const DUCKS = ["duck_drake", "duck_hen", "duck_hen", "duck_drake"] as const;
const WATER_Y = GROUND_Y + 0.03;
const CRUMBS = 9;
const CRUMBS_A_HANDFUL = 3;
const CRUMB_FLIES = 0.55;
const CRUMB_LASTS = 5;
const THROWN = 1.7;
const NEAR_POND = 4.5;
const SEEN_WITHIN = 55;

interface Crumb {
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  age: number;
}

const place = new THREE.Matrix4();
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const spot = new THREE.Vector3();

function layAway(asset: string): Placement {
  return { asset, x: 0, y: -4, z: 0, rotY: 0, scale: 1 };
}

export class ParkLife {
  readonly placements: readonly Placement[];
  readonly #pond: Disc | null;
  readonly #crumbs: Crumb[] = [];
  readonly #fed = new Map<string, number>();
  #flock: DuckFlock | null = null;
  #batch: { readonly kit: KitBatch; readonly own: number } | null = null;
  #crumbsShown = 0;

  constructor({ pond }: Pick<Garden, "pond">) {
    this.#pond = pond;
    this.placements = pond ? [...DUCKS.map(layAway), ...Array.from({ length: CRUMBS }, () => layAway("crumb"))] : [];
  }

  attach(kit: KitBatch, own: number): void {
    this.#batch = { kit, own };
    this.#flock = null;
  }

  isFedFrom({ x, z }: THREE.Vector3): boolean {
    return this.#pond !== null && Math.hypot(x - this.#pond.x, z - this.#pond.z) < this.#pond.r + NEAR_POND;
  }

  live(dt: number, eye: { readonly x: number; readonly z: number }, things: Things, onQuack: (x: number, z: number) => void): void {
    if (!this.#batch || !this.#pond || Math.hypot(eye.x - this.#pond.x, eye.z - this.#pond.z) > SEEN_WITHIN) return;
    const seconds = Date.now() / 1000;
    this.#flock ??= new DuckFlock(this.#pond, DUCKS.length, seconds);
    this.#catchCrumbs(this.#pond, things, onQuack);
    this.#flock.step(dt, seconds, this.#crumbs.at(-1)?.to ?? null);
    for (const [i, { x, z, yaw, dip }] of this.#flock.ducks.entries()) {
      place.makeRotationFromEuler(turn.set(dip, yaw, Math.sin(seconds * 1.7 + i) * 0.03)).setPosition(x, WATER_Y + Math.sin(seconds * 1.3 + i * 2) * 0.008 - dip * 0.03, z);
      this.#batch.kit.pose(this.#batch.own + i, place);
    }
    this.#dropCrumbs(dt, this.#batch.kit, this.#batch.own + DUCKS.length);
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
      if (!this.isFedFrom(from)) continue;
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
