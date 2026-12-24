import type { Collider } from "@t3-office/protocol";
import type { Goal } from "../things/goals.ts";
import type { Hoop } from "../things/hoop.ts";
import type { ThingHome } from "../things/thing.ts";
import type { Canopy } from "../weather/rainfall.ts";
import { OpenShops } from "./openShops.ts";
import type { Building } from "./plan.ts";
import type { Vec } from "./sculptor.ts";
import type { TownSeat } from "./seats.ts";
import { STILL, type Sway } from "./sways.ts";
import type { Ward } from "./ward.ts";

export class Wards {
  readonly shops: OpenShops;
  readonly buildings: readonly Building[];
  readonly colliders: readonly Collider[];
  readonly detours: readonly Collider[];
  readonly things: readonly ThingHome[];
  readonly goals: readonly Goal[];
  readonly hoops: readonly Hoop[];
  readonly canopies: readonly Canopy[];

  constructor(readonly all: readonly Ward[]) {
    this.shops = new OpenShops(all.map(({ shops }) => shops));
    this.buildings = all.flatMap(({ buildings }) => buildings);
    this.colliders = all.flatMap(({ colliders }) => colliders);
    this.detours = all.flatMap(({ detours }) => detours);
    this.things = all.flatMap(({ things }) => things);
    this.goals = all.flatMap(({ goals }) => goals);
    this.hoops = all.flatMap(({ nets }) => nets.hoops);
    this.canopies = all.flatMap(({ canopies }) => canopies);
  }

  thicknessAt(x: number, z: number): number {
    return Math.max(...this.all.map((ward) => ward.thicknessAt(x, z)));
  }

  footingAt(x: number, z: number): number {
    return Math.max(...this.all.map((ward) => ward.footingAt(x, z)));
  }

  seatNear(x: number, z: number, angle: number, isTaken: (id: string) => boolean): TownSeat | null {
    const room = this.shops.roomAt(x, z);
    const venue = room && this.shops.venues.livingIn(room);
    for (const { seats } of venue ? [venue] : this.all) {
      const seat = seats.nearest(x, z, angle, ({ id, x: seatX, z: seatZ }) => !isTaken(id) && this.shops.roomAt(seatX, seatZ) === room);
      if (seat) return seat;
    }
    return null;
  }

  carry(seat: TownSeat): Sway {
    for (const { sways } of this.all) {
      const sway = sways.carry(seat);
      if (sway !== STILL) return sway;
    }
    return STILL;
  }

  catch(from: Vec, to: Vec): boolean {
    return this.all.some(({ nets }) => nets.catch(from, to));
  }

  live(dt: number): boolean {
    let isMoving = false;
    for (const { sways, nets } of this.all) isMoving = [sways.live(dt), nets.live()].some(Boolean) || isMoving;
    return isMoving;
  }
}
