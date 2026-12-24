import { type Collider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import { onRelease } from "../releases.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { ThingStage } from "../things/thingStage.ts";
import type { Fixture } from "../world/kitBatch.ts";
import type { TownSeat } from "../world/seats.ts";
import type { Shop } from "../world/shopPlan.ts";
import { collideDoorway } from "../world/solids.ts";
import { venueOf } from "./index.ts";
import { type LivingVenue, raiseVenue, roomOf, type VenueFrame } from "./livingVenue.ts";
import { VenuePackage } from "./venuePackage.ts";

const REACH = { open: 45, close: 70 } as const;

const packages = new Map<string, VenuePackage>();

onRelease(() => {
  for (const delivery of packages.values()) delivery.dispose();
  packages.clear();
});

const sectionOf = ({ name, shop }: Address): string => `${name}-${shop.building.seed}`;
const isUnpacked = (name: string): boolean => Boolean(packages.get(name)?.opened);

interface Address {
  readonly name: string;
  readonly shop: Shop;
  readonly doorway: Collider;
  readonly wasReady: boolean;
  raising: ReturnType<typeof raiseVenue> | null;
  living: LivingVenue | null;
}

export class Venues implements Fixture {
  readonly root = new THREE.Group();
  readonly #addresses: readonly Address[];
  #things: ThingStage | null = null;

  constructor(shops: readonly Shop[]) {
    this.#addresses = shops.flatMap((shop) => {
      const front = venueOf(shop.trade);
      return front ? [{ name: front.name, shop, doorway: collideDoorway(shop), wasReady: isUnpacked(front.name), raising: null, living: null }] : [];
    });
  }

  attach(things: ThingStage): void {
    this.#things = things;
  }

  isAtHand(shop: Shop): boolean {
    return this.#addresses.some((address) => address.shop === shop && isUnpacked(address.name));
  }

  isLocked(shop: Shop): boolean {
    return this.#addresses.some((address) => address.shop === shop && !address.living);
  }

  livingIn(shop: Shop): LivingVenue | null {
    return this.#addresses.find((address) => address.shop === shop)?.living ?? null;
  }

  get colliders(): readonly Collider[] {
    return this.#living.flatMap(({ colliders }) => colliders.all);
  }

  collidersNear(x: number, z: number): readonly Collider[] {
    return this.#addresses.flatMap(({ living, doorway }) => living?.colliders.around(x / WORLD_SCALE, z / WORLD_SCALE) ?? [doorway]);
  }

  seatOf(id: string): TownSeat | null {
    return this.#living.map(({ seats }) => seats.get(id)).find((seat) => seat !== null) ?? null;
  }

  deedNear(feet: THREE.Vector3, facing: number): ReturnType<LivingVenue["deedNear"]> {
    return this.#living.map((living) => living.deedNear(feet, facing)).find((deed) => deed !== null) ?? null;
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
    const { goods } = this.#things!;
    for (const address of this.#addresses) if (awayFrom(address) > REACH.close) this.#close(address);
    for (const [name, delivery] of packages) {
      const isWanted = goods.packsAbroad.has(name) || this.#addresses.some((address) => address.name === name && awayFrom(address) < REACH.close);
      if (isWanted && !delivery.isWorthRetrying) continue;
      delivery.dispose();
      packages.delete(name);
      goods.close(name);
    }
    const awaited = this.#addresses.filter((address) => !address.living && awayFrom(address) < REACH.open).toSorted((a, b) => awayFrom(a) - awayFrom(b));
    for (const name of [...goods.packsAbroad, ...awaited.map((address) => address.name)]) if (!packages.has(name)) packages.set(name, new VenuePackage(name));
    this.#prepareNext(awaited, frame.benches);
    for (const [name, { opened }] of packages) if (opened && goods.kitOf(name) !== opened.kit) this.#things!.openPack(name, opened.kit);
    for (const living of this.#living) living.step(frame);
  }

  dispose(): void {
    for (const address of this.#addresses) this.#close(address);
  }

  get #living(): LivingVenue[] {
    return this.#addresses.flatMap(({ living }) => living ?? []);
  }

  #prepareNext(awaited: readonly Address[], benches: BenchStore): void {
    for (const name of this.#things!.goods.packsAbroad) if (packages.get(name)!.unpack()) return;
    for (const address of awaited) {
      const delivery = packages.get(address.name)!;
      if (delivery.unpack()) return;
      if (!delivery.opened) continue;
      address.raising ??= raiseVenue(address.name, address.shop, roomOf(address.shop), delivery.opened, benches);
      let raised = address.raising.next();
      while (address.wasReady && !raised.done) raised = address.raising.next();
      if (!raised.done) return;
      [address.raising, address.living] = [null, raised.value];
      this.#things!.stock(sectionOf(address), address.living.shelves);
      this.root.add(address.living.root);
      this.root.updateMatrixWorld(true);
      return;
    }
  }

  #close(address: Address): void {
    address.raising = null;
    if (!address.living) return;
    this.#things!.unstock(sectionOf(address));
    this.root.remove(address.living.root);
    address.living.dispose();
    address.living = null;
  }
}
