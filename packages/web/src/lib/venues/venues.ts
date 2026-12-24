import { type Collider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import type { Offering } from "../offers/offer.ts";
import { onRelease } from "../releases.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { Section } from "../things/stockroom.ts";
import type { ThingStage } from "../things/thingStage.ts";
import type { Fixture } from "../world/kitBatch.ts";
import type { TownSeat } from "../world/seats.ts";
import { type LivingVenue, raiseVenue, type VenueFrame } from "./livingVenue.ts";
import type { Premises } from "./premises.ts";
import type { SharedNotes } from "./venue.ts";
import { VenuePackage } from "./venuePackage.ts";

const REACH = { open: 45, close: 70 } as const;

const packages = new Map<string, VenuePackage>();

onRelease(() => {
  for (const delivery of packages.values()) delivery.dispose();
  packages.clear();
});

const sectionOf = ({ name, room }: Address): Section => `${name}-${room.seed}`;
const isUnpacked = (name: string): boolean => Boolean(packages.get(name)?.opened);

export interface TownFrame extends VenueFrame {
  readonly things: ThingStage;
}

interface Address extends Premises {
  readonly wasReady: boolean;
  raising: ReturnType<typeof raiseVenue> | null;
  living: LivingVenue | null;
}

export class Venues implements Fixture {
  readonly root = new THREE.Group();
  readonly #addresses: readonly Address[];
  #things: ThingStage | null = null;
  #benches: BenchStore | null = null;

  constructor(premises: readonly Premises[]) {
    this.#addresses = premises.map((own) => ({ ...own, wasReady: isUnpacked(own.name), raising: null, living: null }));
  }

  isAtHand(key: object): boolean {
    return this.#addresses.some((address) => address.key === key && isUnpacked(address.name));
  }

  isLocked(key: object): boolean {
    return this.#addresses.some((address) => address.key === key && !address.living);
  }

  livingIn(key: object): LivingVenue | null {
    return this.#addresses.find((address) => address.key === key)?.living ?? null;
  }

  livingAt(spot: Pick<THREE.Vector3, "x" | "y" | "z">): LivingVenue | null {
    return this.#living.find((living) => living.holds(spot)) ?? null;
  }

  notesIn(key: object): Pick<SharedNotes, "read"> {
    const { name, room } = this.#addresses.find((address) => address.key === key)!;
    return { read: (note) => this.#benches?.get(`${name}-${room.seed}-${note}`) ?? null };
  }

  get colliders(): readonly Collider[] {
    return this.#living.flatMap(({ colliders }) => colliders.all);
  }

  collidersNear(x: number, z: number): readonly Collider[] {
    return this.#addresses.flatMap(({ living, doorways }) => living?.colliders.around(x / WORLD_SCALE, z / WORLD_SCALE) ?? doorways);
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

  bend(guest: string, skeleton: Skeleton, bearer: BearerBody): void {
    for (const living of this.#living) living.bend(guest, skeleton, bearer);
  }

  step(frame: TownFrame): void {
    [this.#benches, this.#things] = [frame.benches, frame.things];
    const awayFrom = ({ stance }: Address) => Math.hypot(stance.x - frame.focus.x, stance.z - frame.focus.z);
    const { goods } = frame.things;
    for (const address of this.#addresses) if (awayFrom(address) > REACH.close) this.#close(address);
    for (const [name, delivery] of packages) {
      const isWanted = goods.packsAbroad.has(name) || this.#addresses.some((address) => address.name === name && awayFrom(address) < REACH.close);
      if (isWanted) delivery.users.add(this);
      else delivery.users.delete(this);
      if (delivery.users.size > 0 && !delivery.isWorthRetrying) continue;
      delivery.dispose();
      packages.delete(name);
      goods.close(name);
    }
    const awaited = this.#addresses.filter((address) => !address.living && awayFrom(address) < REACH.open).toSorted((a, b) => awayFrom(a) - awayFrom(b));
    for (const name of [...goods.packsAbroad, ...awaited.map((address) => address.name)]) {
      if (!packages.has(name)) packages.set(name, new VenuePackage(name));
      packages.get(name)!.users.add(this);
    }
    this.#prepareNext(awaited, frame);
    for (const [name, { opened }] of packages) if (opened && goods.kitOf(name) !== opened.kit) frame.things.openPack(name, opened.kit);
    for (const living of this.#living) living.step(frame);
  }

  dispose(): void {
    for (const address of this.#addresses) this.#close(address);
    for (const { users } of packages.values()) users.delete(this);
  }

  get #living(): LivingVenue[] {
    return this.#addresses.flatMap(({ living }) => living ?? []);
  }

  #prepareNext(awaited: readonly Address[], { benches, things }: TownFrame): void {
    for (const name of things.goods.packsAbroad) if (packages.get(name)!.unpack()) return;
    for (const address of awaited) {
      const delivery = packages.get(address.name)!;
      if (delivery.unpack()) return;
      if (!delivery.opened) continue;
      address.raising ??= raiseVenue(address.name, address.stance, address.room, delivery.opened, benches);
      let raised = address.raising.next();
      while (address.wasReady && !raised.done) raised = address.raising.next();
      if (!raised.done) return;
      [address.raising, address.living] = [null, raised.value];
      things.stock(sectionOf(address), address.living.shelves);
      this.root.add(address.living.root);
      this.root.updateMatrixWorld(true);
      return;
    }
  }

  #close(address: Address): void {
    address.raising = null;
    if (!address.living) return;
    this.#things!.clearOut(sectionOf(address), address.living.shelves);
    this.root.remove(address.living.root);
    address.living.dispose();
    address.living = null;
  }
}

export const offerVenueKeys: Offering = ({ self, place: { shops }, body }) => {
  const label = self.sittingOnId ? shops.venues.hintInSeat(self.sittingOnId) : null;
  return label && { label, press: body.standUp };
};

export const offerDeed: Offering = ({ self, feet, freeSeat, place: { shops } }) => {
  if (!feet || self.sittingOnId) return null;
  const deed = shops.venues.deedNear(feet, self.angle);
  const toSeat = freeSeat ? Math.hypot(freeSeat.x - feet.x, freeSeat.z - feet.z) : Infinity;
  return deed && toSeat > deed.away ? { label: deed.hint, press: () => deed.press() } : null;
};
