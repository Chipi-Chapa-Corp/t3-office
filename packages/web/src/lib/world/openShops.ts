import type { ArcadeStore } from "../arcade/arcadeStore.ts";
import type { AcousticRoom } from "../audio/acoustics.ts";
import type { DoorActorProximity } from "../doorSwing.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { Lamp } from "../render/lampVolume.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { OpenVenues } from "../venues/openVenues.ts";
import type { Hall } from "./halls.ts";
import type { Quad, Stance } from "./plan.ts";
import type { Shop } from "./shopPlan.ts";
import type { Shops, Spot } from "./shops.ts";

export class OpenShops {
  readonly list: readonly Shop[];
  readonly halls: readonly Hall[];
  readonly venues: OpenVenues;

  constructor(readonly all: readonly Shops[]) {
    this.list = all.flatMap(({ list }) => list);
    this.halls = all.flatMap(({ halls }) => halls);
    this.venues = new OpenVenues(all.map(({ venues }) => venues));
  }

  get acousticRooms(): AcousticRoom[] {
    return this.all.flatMap(({ acousticRooms }) => acousticRooms);
  }

  premisesAt(x: number, z: number, y: number): Shop | Hall | null {
    for (const shops of this.all) {
      const room = shops.premisesAt(x, z, y);
      if (room) return room;
    }
    return null;
  }

  coverAt(x: number, z: number, y: number): Quad | null {
    for (const shops of this.all) {
      const cover = shops.coverAt(x, z, y);
      if (cover) return cover;
    }
    return null;
  }

  postIn(room: Shop | Hall): Stance | null {
    return this.all.find(({ list, halls }) => [...list, ...halls].includes(room))!.postIn(room);
  }

  lampsNear(x: number, z: number, y: number): Lamp[] {
    return this.all.flatMap((shops) => shops.lampsNear(x, z, y));
  }

  runCinemas(clock: number, listener: Pick<Stance, "x" | "y" | "z">, sounds: OfficeSoundEngine): void {
    for (const shops of this.all) shops.runCinemas(clock, listener, sounds);
  }

  runMachines(store: ArcadeStore, playerAt: (machine: string) => string | null, visitor: Pick<Stance, "x" | "y" | "z">, dt: number, sounds: OfficeSoundEngine): string | null {
    store.advance(dt);
    const prizes = this.all.map((shops) => shops.runMachines(store, playerAt, visitor, dt, sounds));
    return prizes.find((prize) => prize !== null) ?? null;
  }

  prizesIn(machine: string, isAway: (id: string) => boolean): number {
    return this.all.reduce((prizes, shops) => prizes | shops.prizesIn(machine, isAway), 0);
  }

  poseAtMachine(seat: string, skeleton: Skeleton): void {
    for (const shops of this.all) shops.poseAtMachine(seat, skeleton);
  }

  showDetailsNear(spot: Spot): void {
    for (const shops of this.all) shops.showDetailsNear(spot);
  }

  stepBlinds(dt: number): void {
    for (const shops of this.all) shops.stepBlinds(dt);
  }

  stepDoors(actors: readonly DoorActorProximity[], dt: number): Spot[] {
    return this.all.flatMap((shops) => shops.stepDoors(actors, dt));
  }
}
