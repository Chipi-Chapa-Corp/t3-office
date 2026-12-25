import { type Collider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import { offerNearest, type Offering } from "../offers/offer.ts";
import { onRelease } from "../releases.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { Section } from "../things/stockroom.ts";
import type { ThingStage } from "../things/thingStage.ts";
import type { Fixture } from "../world/kitBatch.ts";
import { toLocalSpot } from "../world/plan.ts";
import type { TownSeat } from "../world/seats.ts";
import type { Gaze } from "../world/viewpoint.ts";
import { ANSWERED_AFTER, Doorbell, type EmptyFlat, type FoundDeed } from "./doorbell.ts";
import { type LivingVenue, raiseVenue, type VenueFrame, type Visitor } from "./livingVenue.ts";
import { isInside, type Premises } from "./premises.ts";
import type { SharedNotes, Venue } from "./venue.ts";
import { orderVenue, type Package } from "./venuePackage.ts";

const IN_THE_STREET = { open: 45, close: 70 } as const;
const IN_THE_HOUSE = { open: 14, close: 24 } as const;
const STAYS_OPEN_FOR = 20;
const SHARE_OF_FRAME = 0.12;

const packages = new Map<string, Package<Venue>>();

onRelease(() => {
  for (const delivery of packages.values()) delivery.dispose();
  packages.clear();
});

const sectionOf = ({ premises: { name, room } }: Address): Section => `${name}-${room.seed}`;
const isUnpacked = (name: string): boolean => Boolean(packages.get(name)?.opened);

class Address {
  readonly wasReady: boolean;
  raising: ReturnType<typeof raiseVenue> | null = null;
  living: LivingVenue | null = null;
  isAdmitting: boolean;
  readonly #bell: Doorbell | null;

  constructor(readonly premises: Premises) {
    this.wasReady = isUnpacked(premises.name);
    const { knockAt, name, room, stance } = premises;
    this.isAdmitting = knockAt === null;
    this.#bell = knockAt && new Doorbell(`${name}-${room.seed}-door`, stance, knockAt);
  }

  get isLocked(): boolean {
    return !this.living || !this.isAdmitting;
  }

  get reach(): typeof IN_THE_STREET | typeof IN_THE_HOUSE {
    return this.premises.knockAt ? IN_THE_HOUSE : IN_THE_STREET;
  }

  awayFrom({ x, z }: Pick<THREE.Vector3, "x" | "z">): number {
    return Math.hypot(this.premises.stance.x - x, this.premises.stance.z - z);
  }

  holds({ x, y, z }: Pick<THREE.Vector3, "x" | "y" | "z">): boolean {
    const { stance, room } = this.premises;
    const { across, out } = toLocalSpot(stance, x, z);
    return isInside(room, [across, y - stance.y, out]);
  }

  answer({ visitors, ...frame }: Pick<VenueFrame, "benches" | "clock" | "hour" | "sounds"> & { readonly visitors: readonly Visitor[] }): boolean {
    if (!this.#bell) return true;
    const since = this.#bell.listen(frame);
    const isSomebodyIn = visitors.some(({ spot }) => this.holds(spot));
    this.isAdmitting = isSomebodyIn || (since > ANSWERED_AFTER && since < STAYS_OPEN_FOR);
    return isSomebodyIn || since < STAYS_OPEN_FOR;
  }

  knock(feet: THREE.Vector3, benches: BenchStore): FoundDeed {
    return this.#bell && this.isLocked && !this.holds(feet) ? this.#bell.deedNear(feet, benches) : null;
  }
}

export class Venues implements Fixture {
  readonly root = new THREE.Group();
  readonly #addresses: readonly Address[];
  #things: ThingStage | null = null;
  readonly #empty: readonly EmptyFlat[];
  #benches: BenchStore | null = null;

  constructor(premises: readonly Premises[], empty: readonly EmptyFlat[]) {
    this.#addresses = premises.map((own) => new Address(own));
    this.#empty = empty;
  }

  isAtHand(key: object): boolean {
    return this.#addresses.some(({ premises }) => premises.key === key && isUnpacked(premises.name));
  }

  isLocked(key: object): boolean {
    return this.#addresses.some((address) => address.premises.key === key && address.isLocked);
  }

  livingIn(key: object): LivingVenue | null {
    return this.#addresses.find(({ premises }) => premises.key === key)?.living ?? null;
  }

  livingAt(spot: Pick<THREE.Vector3, "x" | "y" | "z">): LivingVenue | null {
    return this.#living.find((living) => living.holds(spot)) ?? null;
  }

  get homes(): readonly LivingVenue[] {
    return this.#living.filter(({ tenant }) => tenant);
  }

  notesIn(key: object): Pick<SharedNotes, "read"> {
    const { name, room } = this.#addresses.find(({ premises }) => premises.key === key)!.premises;
    return { read: (note) => this.#benches?.get(`${name}-${room.seed}-${note}`) ?? null };
  }

  get colliders(): readonly Collider[] {
    return this.#living.flatMap(({ colliders }) => colliders.all);
  }

  collidersNear(x: number, z: number): readonly Collider[] {
    return this.#addresses.flatMap(({ living, isLocked, premises }) => [...(living?.colliders.around(x / WORLD_SCALE, z / WORLD_SCALE) ?? []), ...(isLocked ? premises.doorways : [])]);
  }

  seatOf(id: string): TownSeat | null {
    return this.#living.map(({ seats }) => seats.get(id)).find((seat) => seat !== null) ?? null;
  }

  deedNear(feet: THREE.Vector3, facing: number, gaze: Gaze): FoundDeed {
    const [benches, addresses] = [this.#benches, this.#addresses];
    if (!benches) return null;
    const deeds = [...addresses.map((address) => address.living?.deedNear(feet, facing, gaze) ?? address.knock(feet, benches)), ...this.#empty.map((flat) => flat.deedNear(feet, benches))];
    return deeds.find((deed) => deed !== null) ?? null;
  }

  handiworkNear(feet: THREE.Vector3, facing: number, gaze: Gaze): FoundDeed {
    return this.#living.map((living) => living.deedNear(feet, facing, gaze, true)).find((deed) => deed !== null) ?? null;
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

  isBending(guest: string): boolean {
    return this.#living.some((living) => living.isBending(guest));
  }

  step(frame: VenueFrame): void {
    this.#benches = frame.benches;
    this.#things = frame.things;
    const { goods } = frame.things;
    for (const flat of this.#empty)flat.listen(frame);
    for (const address of this.#addresses) if (address.awayFrom(frame.focus) > address.reach.close) this.#close(address);
    for (const [name, delivery] of packages) {
      const isWanted = goods.packsAbroad.has(name) || this.#addresses.some((address) => address.premises.name === name && address.awayFrom(frame.focus) < address.reach.close);
      if (isWanted) delivery.users.add(this);
      else delivery.users.delete(this);
      if (delivery.users.size > 0 && !delivery.isWorthRetrying) continue;
      delivery.dispose();
      packages.delete(name);
      goods.close(name);
    }
    const near = this.#addresses.filter((address) => address.awayFrom(frame.focus) < address.reach.open).toSorted((a, b) => a.awayFrom(frame.focus) - b.awayFrom(frame.focus));
    const wanted = near.flatMap(({ living, premises }) => (living ? [] : [premises]));
    for (const { quarter, name } of [...[...goods.packsAbroad].map((name) => ({ quarter: "venues", name }) as const), ...wanted]) {
      if (!packages.has(name)) packages.set(name, orderVenue(quarter, name));
      packages.get(name)!.users.add(this);
    }
    const awaited = near.filter((address) => address.answer(frame) && !address.living);
    const until = performance.now() + frame.dt * 1000 * SHARE_OF_FRAME;
    while (this.#prepareNext(awaited, frame) && performance.now() < until);
    for (const living of this.#living) living.step(frame);
  }

  dispose(): void {
    for (const address of this.#addresses) this.#close(address);
    for (const { users } of packages.values()) users.delete(this);
  }

  get #living(): LivingVenue[] {
    return this.#addresses.flatMap(({ living }) => living ?? []);
  }

  #prepareNext(awaited: readonly Address[], { benches, things }: Pick<VenueFrame, "benches" | "things">): boolean {
    for (const [name, { opened }] of packages) if (opened && things.goods.kitOf(name) !== opened.kit) things.openPack(name, opened.kit);
    for (const name of things.goods.packsAbroad) if (packages.get(name)!.unpack()) return true;
    for (const address of awaited) {
      if (address.living) continue;
      const { name, stance, room } = address.premises;
      const delivery = packages.get(name)!;
      if (delivery.unpack()) return true;
      if (!delivery.opened) continue;
      const { plan: venue, ...pack } = delivery.opened;
      address.raising ??= raiseVenue(name, stance, room, { venue, ...pack }, benches);
      let raised = address.raising.next();
      while (address.wasReady && !raised.done) raised = address.raising.next();
      if (!raised.done) return true;
      [address.raising, address.living] = [null, raised.value];
      things.stock(sectionOf(address), address.living.shelves);
      this.root.add(address.living.root);
      this.root.updateMatrixWorld(true);
      return true;
    }
    return false;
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

export const offerVenueKeys: Offering = ({ self, place, body }) => {
  const label = self.sittingOnId ? place.open.shops.venues.hintInSeat(self.sittingOnId) : null;
  return label && { label, press: body.standUp };
};

export const offerHandiwork: Offering = ({ self, feet, viewpoint, place: { open: { shops } } }) => {
  const deed = feet && !self.sittingOnId && shops.venues.handiworkNear(feet, self.angle, viewpoint);
  return deed ? { label: deed.hint, press: () => deed.press() } : null;
};

export const offerDeed: Offering = (around) => offerNearest(around, around.place.open.shops.venues);
