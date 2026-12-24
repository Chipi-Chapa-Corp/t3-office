import { type Collider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import type { Offering } from "../offers/offer.ts";
import { onRelease } from "../releases.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { Fixture } from "../world/kitBatch.ts";
import type { TownSeat } from "../world/seats.ts";
import { type LivingVenue, raiseVenue, type VenueFrame } from "./livingVenue.ts";
import type { Premises } from "./premises.ts";
import type { SharedNotes } from "./venue.ts";
import { VenuePackage } from "./venuePackage.ts";

const packages = new Map<string, VenuePackage>();

onRelease(() => {
  for (const delivery of packages.values()) delivery.dispose();
  packages.clear();
});

const isUnpacked = (folder: string): boolean => Boolean(packages.get(folder)?.opened);

interface Address extends Premises {
  readonly wasReady: boolean;
  raising: ReturnType<typeof raiseVenue> | null;
  living: LivingVenue | null;
}

export class Venues implements Fixture {
  readonly root = new THREE.Group();
  readonly #addresses: readonly Address[];
  #benches: BenchStore | null = null;

  constructor(premises: readonly Premises[]) {
    this.#addresses = premises.map((own) => ({ ...own, wasReady: isUnpacked(own.folder), raising: null, living: null }));
  }

  isAtHand(key: object): boolean {
    return this.#addresses.some((address) => address.key === key && isUnpacked(address.folder));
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

  deedNear(feet: THREE.Vector3, facing: number, isWithHeld = false): ReturnType<LivingVenue["deedNear"]> {
    return this.#living.map((living) => living.deedNear(feet, facing, isWithHeld)).find((deed) => deed !== null) ?? null;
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

  step(frame: VenueFrame): void {
    this.#benches = frame.benches;
    const awayFrom = ({ entry }: Address) => Math.hypot(entry.x - frame.focus.x, entry.z - frame.focus.z);
    const isLeft = (address: Address) => awayFrom(address) > address.reach.close;
    for (const address of this.#addresses) if (isLeft(address)) this.#close(address);
    for (const [folder, delivery] of packages) {
      const isWanted = this.#addresses.some((address) => address.folder === folder && !isLeft(address));
      if (isWanted && !delivery.isWorthRetrying) continue;
      delivery.dispose();
      packages.delete(folder);
    }
    const awaited = this.#addresses.filter((address) => !address.living && awayFrom(address) < address.reach.open).toSorted((a, b) => awayFrom(a) - awayFrom(b));
    for (const { folder } of awaited) if (!packages.has(folder)) packages.set(folder, new VenuePackage(folder));
    this.#prepareNext(awaited, frame.benches);
    for (const living of this.#living) living.step(frame);
  }

  dispose(): void {
    for (const address of this.#addresses) this.#close(address);
  }

  get #living(): LivingVenue[] {
    return this.#addresses.flatMap(({ living }) => living ?? []);
  }

  #prepareNext(awaited: readonly Address[], benches: BenchStore): void {
    for (const address of awaited) {
      const delivery = packages.get(address.folder)!;
      if (delivery.unpack()) return;
      if (!delivery.opened) continue;
      address.raising ??= raiseVenue(address.name, address.stance, address.room, delivery.opened, benches);
      let raised = address.raising.next();
      while (address.wasReady && !raised.done) raised = address.raising.next();
      if (!raised.done) return;
      [address.raising, address.living] = [null, raised.value];
      this.root.add(address.living.root);
      this.root.updateMatrixWorld(true);
      return;
    }
  }

  #close(address: Address): void {
    address.raising = null;
    if (!address.living) return;
    this.root.remove(address.living.root);
    address.living.dispose();
    address.living = null;
  }
}

export const offerVenueKeys: Offering = ({ self, place: { shops }, body }) => {
  const label = self.sittingOnId ? shops.venues.hintInSeat(self.sittingOnId) : null;
  return label && { label, press: body.standUp };
};

export const offerHandiwork: Offering = ({ self, feet, place: { shops } }) => {
  const deed = feet && !self.sittingOnId && shops.venues.deedNear(feet, self.angle, true);
  return deed ? { label: deed.hint, press: () => deed.press() } : null;
};

export const offerDeed: Offering = ({ self, feet, freeSeat, place: { shops } }) => {
  if (!feet || self.sittingOnId) return null;
  const deed = shops.venues.deedNear(feet, self.angle);
  const toSeat = freeSeat ? Math.hypot(freeSeat.x - feet.x, freeSeat.z - feet.z) : Infinity;
  return deed && toSeat > deed.away ? { label: deed.hint, press: () => deed.press() } : null;
};
