import { type AvatarState, type EnterElsewhere, WORLD_SCALE, type Whereabouts } from "@t3-office/protocol";
import * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import type { Crowd } from "../people/crowd.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import type { Opened, Package } from "../venues/venuePackage.ts";
import { orderKit } from "../world/kit.ts";
import type { Kit } from "../world/kitMesh.ts";
import { WORLD_SOLIDS } from "../world/solids.generated.ts";
import type { Vec } from "../world/sculptor.ts";
import { TEMPO } from "../underneath/motif.ts";
import { BLINDFOLD, blendAir, type Gloom } from "./air.ts";
import type { ElsewhereStore } from "./chronicle.ts";
import type { Arrival, Companion, Elsewhere, Upstairs } from "./elsewhere.ts";
import { LivingElsewhere, STANCE } from "./livingElsewhere.ts";
import { Quiet } from "./quiet.ts";
import { orderPlace } from "./placePackage.ts";

const BLINK = 0.55;

export interface Visitor {
  readonly id: string;
  readonly name: string;
  readonly look: string;
  readonly elsewhere: AvatarState["elsewhere"];
  readonly spot: THREE.Vector3;
  readonly turn: number;
  readonly seat: string | null;
}

export interface Traveller {
  put(x: number, z: number, floor: number, turn: number): void;
  shift(by: Vec, floorAt: (at: THREE.Vector3) => number): EnterElsewhere["at"];
  comeBack(): void;
  readonly upstairs: Upstairs;
}

export interface Journeying {
  readonly dt: number;
  readonly clock: number;
  readonly hour: number;
  readonly day: number;
  readonly visitors: readonly Visitor[];
  readonly selfId: string;
  readonly overhead: readonly THREE.Vector3[];
  readonly sounds: OfficeSoundEngine;
  readonly crowd: Crowd;
}

interface Journey {
  readonly to: Whereabouts | null;
  readonly arrival: string;
}

interface Raised extends Whereabouts {
  readonly brief: string;
  readonly living: LivingElsewhere;
}

export class Elsewheres {
  readonly root = new THREE.Group();
  readonly #store: ElsewhereStore;
  readonly #benches: BenchStore;
  readonly #traveller: Traveller;
  readonly #packages = new Map<string, Package<Elsewhere>>();
  readonly #seenAt = new Map<string, Vec>();
  readonly #quiet = new Quiet();
  #kit: Kit | null = null;
  #journey: Journey | null = null;
  #arrival: string | null = null;
  #raised: Raised | null = null;
  #darkness = 0;
  #farewell: { readonly from: string; readonly word: string } | null = null;

  constructor(store: ElsewhereStore, benches: BenchStore, traveller: Traveller) {
    this.#store = store;
    this.#benches = benches;
    this.#traveller = traveller;
  }

  get living(): LivingElsewhere | null {
    return this.#raised?.living ?? null;
  }

  get isAway(): boolean {
    return this.#store.where !== null;
  }

  gloomOver(dread: Gloom): Gloom {
    const { living } = this;
    if (living) return { air: blendAir(living.air, BLINDFOLD, this.#darkness), share: 1 };
    return this.#darkness > 0 ? { air: BLINDFOLD, share: this.#darkness } : dread;
  }

  isWithYou({ elsewhere }: Pick<Visitor, "elsewhere">): boolean {
    const { where } = this.#store;
    return elsewhere?.place === where?.place && elsewhere?.copy === where?.copy;
  }

  prepare(name: string): void {
    const known = this.#packages.get(name);
    if (known && !known.isWorthRetrying) return;
    this.#packages.set(name, orderPlace(name));
    if (!this.#kit) void orderKit().then((kit) => (this.#kit = kit));
  }

  enter(place: string, copy: string, arrival: string): void {
    this.prepare(place);
    this.#journey ??= { to: { place, copy }, arrival };
  }

  takeFarewell(place: string): string | null {
    if (this.isAway || this.#farewell?.from !== place) return null;
    const { word } = this.#farewell;
    this.#farewell = null;
    return word;
  }

  leave(): void {
    if (this.isAway) this.#journey = { to: null, arrival: "" };
  }

  step(frame: Journeying): void {
    const { dt, clock, hour, day, visitors, selfId, overhead, sounds, crowd } = frame;
    this.#quiet.keep(this.isAway);
    for (const delivery of this.#packages.values()) if (delivery.unpack()) break;
    const isArrived = this.#raised?.place === this.#store.where?.place && (this.#store.brief === null || this.#raised?.brief === this.#store.brief);
    const isBlind = this.#journey !== null || !isArrived;
    this.#darkness = THREE.MathUtils.clamp(this.#darkness + (isBlind ? dt : -dt) / BLINK, 0, 1);
    if (this.#journey && this.#darkness === 1) this.#travel(this.#journey);
    if (!isArrived && !this.#journey) this.#raise();
    const { living } = this;
    if (!living) return;
    const looks = new Map(visitors.map(({ id, look }) => [id, look]));
    const guests = visitors.filter((visitor) => this.isWithYou(visitor)).map(({ id, name, spot, turn, seat }): Companion => {
      const at = living.toLocal(spot.x, spot.y, spot.z);
      const before = this.#seenAt.get(id) ?? at;
      this.#seenAt.set(id, at);
      return { id, name, at, turn, facing: turn - Math.PI, seat, isYou: id === selfId, speed: dt > 0 ? Math.hypot(at[0] - before[0], at[2] - before[2]) / dt : 0 };
    });
    living.step({ dt, clock, hour, day, guests, beat: (clock * TEMPO) / 60, overhead: overhead.map(({ x, z }) => [x, z] as const), sounds, crowd, lookOf: (guest) => looks.get(guest) ?? "" });
  }

  dispose(): void {
    this.#quiet.keep(false);
    this.#raze();
    for (const delivery of this.#packages.values()) delivery.dispose();
    this.#packages.clear();
    this.#kit = null;
  }

  #travel({ to, arrival }: Journey): void {
    if (!to) {
      this.#journey = null;
      this.#raze();
      this.#store.leave();
      this.#traveller.comeBack();
      return;
    }
    const opened = this.#packages.get(to.place)!.opened;
    if (!opened) return this.prepare(to.place);
    this.#journey = null;
    this.#arrival = arrival;
    this.#raze();
    this.#store.enter({ type: "enter_elsewhere", ...to, brief: opened.plan.brief(this.#traveller.upstairs), at: { x: STANCE.x / WORLD_SCALE, y: STANCE.z / WORLD_SCALE, floor: 0, facing: "up" } });
  }

  #raise(): void {
    const { where, brief } = this.#store;
    this.#raze();
    if (!where) return;
    this.prepare(where.place);
    const opened: Opened<Elsewhere> | null = this.#packages.get(where.place)!.opened;
    if (!opened || !this.#kit || brief === null) return;
    const floorAt = ({ x, y, z }: THREE.Vector3) => living.floorAt(living.toLocal(x, y, z));
    const living: LivingElsewhere = new LivingElsewhere(opened, { kit: this.#kit, solids: WORLD_SOLIDS }, this.#store, this.#benches, {
      shift: (by) => void this.#traveller.shift(by, floorAt),
      become: (copy, by) => {
        this.#store.enter({ type: "enter_elsewhere", place: where.place, copy, brief: opened.plan.brief(this.#traveller.upstairs), at: this.#traveller.shift(by, floorAt) });
      },
      go: (place, arrival) => this.enter(place, this.#store.where!.copy, arrival),
      leave: () => this.leave(),
      bid: (word) => (this.#farewell = word === null ? null : { from: where.place, word }),
      wake: (arrival) => this.#put(living, arrival),
      rest: (arrival) => this.#benches.work(`rest-${this.#store.where!.copy}`, `${where.place}:${arrival}`),
    });
    this.#raised = { ...where, brief, living };
    this.root.add(living.root);
    for (const next of opened.plan.next) this.prepare(next);
    if (this.#arrival !== null) this.#put(living, living.arrival(this.#arrival));
    this.#arrival = null;
  }

  #put(living: LivingElsewhere, { at: [across, up, out], turn }: Arrival): void {
    this.#traveller.put(STANCE.x + across, STANCE.z + out, living.floorAt([across, up, out]), turn);
  }

  #raze(): void {
    if (!this.#raised) return;
    this.root.remove(this.#raised.living.root);
    this.#raised.living.dispose();
    this.#raised = null;
    this.#seenAt.clear();
  }
}
