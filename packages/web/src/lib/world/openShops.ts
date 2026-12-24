import type { Collider } from "@t3-office/protocol";
import type { ArcadeStore } from "../arcade/arcadeStore.ts";
import type { DoorActorProximity } from "../doorSwing.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import type { LivingVenue, VenueFrame } from "../venues/livingVenue.ts";
import type { Quad, Stance } from "./plan.ts";
import type { Shop } from "./shopPlan.ts";
import type { RoomLamp } from "./shopRooms.ts";
import type { Shops, Spot } from "./shops.ts";
import type { TownSeat } from "./seats.ts";

export class OpenShops {
  readonly list: readonly Shop[];

  constructor(readonly all: readonly Shops[]) {
    this.list = all.flatMap(({ list }) => list);
  }

  roomAt(x: number, z: number): Shop | null {
    for (const shops of this.all) {
      const room = shops.roomAt(x, z);
      if (room) return room;
    }
    return null;
  }

  coverAt(x: number, z: number): Quad | null {
    for (const shops of this.all) {
      const cover = shops.coverAt(x, z);
      if (cover) return cover;
    }
    return null;
  }

  postIn(shop: Shop): Stance | null {
    return this.all.find(({ list }) => list.includes(shop))!.postIn(shop);
  }

  livingIn(shop: Shop): LivingVenue | null {
    return this.all.map(({ venues }) => venues.livingIn(shop)).find((venue) => venue !== null) ?? null;
  }

  venueSeatOf(id: string): TownSeat | null {
    return this.all.map(({ venues }) => venues.seatOf(id)).find((seat) => seat !== null) ?? null;
  }

  collidersNear(x: number, z: number): readonly Collider[] {
    return this.all.flatMap(({ venues }) => venues.collidersNear(x, z));
  }

  stepVenues(frame: VenueFrame): void {
    for (const { venues } of this.all) venues.step(frame);
  }

  lampsNear(x: number, z: number): RoomLamp[] {
    return this.all.flatMap((shops) => shops.lampsNear(x, z));
  }

  runCinemas(clock: number, listener: Spot, sounds: OfficeSoundEngine): void {
    for (const shops of this.all) shops.runCinemas(clock, listener, sounds);
  }

  runMachines(store: ArcadeStore, playerAt: (machine: string) => string | null, visitor: Spot, dt: number, sounds: OfficeSoundEngine): void {
    store.advance(dt);
    for (const shops of this.all) shops.runMachines(store, playerAt, visitor, dt, sounds);
  }

  poseAtMachine(seat: string, skeleton: Skeleton): void {
    for (const shops of this.all) shops.poseAtMachine(seat, skeleton);
  }

  showDetailsNear(spot: Spot): void {
    for (const shops of this.all) shops.showDetailsNear(spot);
  }

  stepDoors(actors: readonly DoorActorProximity[], dt: number): Spot[] {
    return this.all.flatMap((shops) => shops.stepDoors(actors, dt));
  }
}
