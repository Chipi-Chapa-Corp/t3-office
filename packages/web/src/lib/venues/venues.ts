import { type Collider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { ThingStage } from "../things/thingStage.ts";
import type { Fixture } from "../world/kitBatch.ts";
import type { TownSeat } from "../world/seats.ts";
import type { Shop } from "../world/shopPlan.ts";
import { venueOf } from "./index.ts";
import { LivingVenue, type VenueFrame } from "./livingVenue.ts";
import { VenuePackage } from "./venuePackage.ts";

const REACH = { open: 34, close: 60 } as const;

interface Address {
  readonly name: string;
  readonly shop: Shop;
  living: LivingVenue | null;
}

const sectionOf = ({ name, shop }: Address): string => `${name}-${shop.building.seed}`;

export class Venues implements Fixture {
  readonly root = new THREE.Group();
  readonly #addresses: readonly Address[];
  readonly #packages = new Map<string, VenuePackage>();

  readonly #roomAt: (x: number, z: number) => Shop | null;
  #things: ThingStage | null = null;

  constructor(shops: readonly Shop[], roomAt: (x: number, z: number) => Shop | null) {
    this.#roomAt = roomAt;
    this.#addresses = shops.flatMap((shop) => {
      const front = venueOf(shop.trade);
      return front ? [{ name: front.name, shop, living: null }] : [];
    });
  }

  attach(things: ThingStage): void {
    this.#things = things;
  }

  livingIn(shop: Shop): LivingVenue | null {
    return this.#addresses.find((address) => address.shop === shop)?.living ?? null;
  }

  get colliders(): readonly Collider[] {
    return this.#living.flatMap(({ colliders }) => colliders.all);
  }

  collidersNear(x: number, z: number): readonly Collider[] {
    return this.#living.flatMap(({ colliders }) => colliders.around(x / WORLD_SCALE, z / WORLD_SCALE));
  }

  seatOf(id: string): TownSeat | null {
    return this.#living.map(({ seats }) => seats.get(id)).find((seat) => seat !== null) ?? null;
  }

  deedNear(x: number, z: number): ReturnType<LivingVenue["deedNear"]> {
    return this.#living.map((living) => living.deedNear(x, z)).find((deed) => deed !== null) ?? null;
  }

  hintInSeat(id: string): ThingHint | null {
    return this.#living.map((living) => living.hintInSeat(id)).find((hint) => hint !== null) ?? null;
  }

  press(code: string, seat: string | null): boolean {
    return seat !== null && this.#living.some((living) => living.press(code, seat));
  }

  release(code: string): void {
    for (const living of this.#living) living.release(code);
  }

  bend(guest: string, skeleton: Skeleton): void {
    for (const living of this.#living) living.bend(guest, skeleton);
  }

  step(frame: VenueFrame): void {
    const awayFrom = ({ shop }: Address) => Math.hypot(shop.x - frame.focus.x, shop.z - frame.focus.z);
    const abroad = this.#things!.goods.packsAbroad;
    for (const address of this.#addresses) if (awayFrom(address) > REACH.close) this.#close(address);
    for (const [name, delivery] of this.#packages) {
      const isWanted = abroad.has(name) || this.#addresses.some((address) => address.name === name && awayFrom(address) < REACH.close);
      if (!isWanted || delivery.isWorthRetrying) this.#return(name, delivery);
    }
    const awaited = this.#addresses.filter((address) => !address.living && awayFrom(address) < REACH.open);
    for (const name of [...abroad, ...awaited.map((address) => address.name)]) if (!this.#packages.has(name)) this.#packages.set(name, new VenuePackage(name));
    this.#prepareOne(awaited, frame.benches);
    for (const living of this.#living) living.step(frame);
  }

  dispose(): void {
    for (const address of this.#addresses) this.#close(address);
    for (const [name, delivery] of this.#packages) this.#return(name, delivery);
  }

  get #living(): LivingVenue[] {
    return this.#addresses.flatMap(({ living }) => living ?? []);
  }

  #prepareOne(awaited: readonly Address[], benches: BenchStore): void {
    for (const [name, delivery] of this.#packages) {
      if (!delivery.unpack()) continue;
      this.#things!.openPack(name, delivery.opened!.kit);
      return;
    }
    const address = awaited.find(({ name }) => this.#packages.get(name)!.opened);
    if (!address) return;
    address.living = new LivingVenue(address.name, address.shop, this.#packages.get(address.name)!.opened!, benches, this.#roomAt);
    this.#things!.stock(sectionOf(address), address.living.shelves);
    this.root.add(address.living.root);
    this.root.updateMatrixWorld(true);
  }

  #return(name: string, delivery: VenuePackage): void {
    delivery.dispose();
    this.#packages.delete(name);
    this.#things!.goods.close(name);
  }

  #close(address: Address): void {
    if (!address.living) return;
    this.#things!.unstock(sectionOf(address));
    this.root.remove(address.living.root);
    address.living.dispose();
    address.living = null;
  }
}
