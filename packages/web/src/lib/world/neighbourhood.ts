import type { Collider, OfficeLayout } from "@t3-office/protocol";
import type * as THREE from "three";
import type { OpenGround } from "../audio/acoustics.ts";
import type { WorldBounds } from "../office3dBuilder.ts";
import type { ThingHint } from "../things/thingHands.ts";
import { Fireflies } from "../park/fireflies.ts";
import { ParkLife } from "../park/parkLife.ts";
import type { Lamp } from "../render/lampVolume.ts";
import { type Cover, isUnder } from "../weather/rainfall.ts";
import { Balloon } from "./balloon.ts";
import { DRAFTING, type Drafting, outlineOf } from "./blueprint.ts";
import { CellarDoor } from "./cellar/cellarDoor.ts";
import { furnishCellar } from "./cellar/cellarFittings.ts";
import { CellarParty } from "./cellar/cellarParty.ts";
import { isInCellar } from "./cellar/cellarPlan.ts";
import { GROUND_Y } from "./cityPlan.ts";
import { SAME_STOREY } from "./floors.ts";
import type { Garden } from "./gardener.ts";
import { type Hall, type Vault, vaultOver } from "./halls.ts";
import { BLOCK_Y } from "./levels.ts";
import { OfficePlan } from "./officePlan.ts";
import { wadingDepth } from "./parkLayout.ts";
import { type Footprint, frameCity, Place } from "./place.ts";
import { boundsOf, inQuad, type Quad, type Room } from "./plan.ts";
import { orderQuarter } from "./quarters/orderQuarter.ts";
import { Quarter, type StandingQuarter } from "./quarters/quarter.ts";
import { collideProps, openColliders } from "./solids.ts";
import type { Shop } from "./shopPlan.ts";
import type { Carrier, TownSeat } from "./seats.ts";
import { Shops } from "./shops.ts";
import type { Vehicle } from "./vehicles/roofWalk.ts";
import type { PackedSurface } from "./surfaceBuilder.ts";
import type { Surroundings } from "./streets/liveStreets.ts";
import { Traffic } from "./traffic.ts";
import { Ward } from "./ward.ts";
import { Wards } from "./wards.ts";

const EDGE_SLACK = 0.9;
const TRAFFIC_REACH = 24;

function encloses({ centerX, centerZ, width, depth }: Footprint, { minX, maxX, minZ, maxZ }: WorldBounds): boolean {
  const [reachX, reachZ] = [width / 2 + EDGE_SLACK, depth / 2 + EDGE_SLACK];
  return minX >= centerX - reachX && maxX <= centerX + reachX && minZ >= centerZ - reachZ && maxZ <= centerZ + reachZ;
}

export class Neighbourhood extends Place<Shops> {
  readonly parked: readonly Collider[];
  readonly office: OfficePlan;
  readonly garden: Garden;
  readonly ground: readonly PackedSurface[];
  readonly footprint: Footprint;
  readonly outline: string;
  readonly flow: Traffic;
  readonly carriers: readonly Carrier[];
  readonly balloon: Balloon;
  readonly cellarDoor: CellarDoor;
  readonly cellarParty: CellarParty;
  readonly life: ParkLife;
  readonly fireflies: Fireflies;
  readonly town: Ward;
  readonly quarters: readonly Quarter[];
  #open: Wards;
  #floored: readonly StandingQuarter[] = [];

  constructor(layout: OfficeLayout, footprint: Footprint, { draw, rehearse }: Drafting = DRAFTING, drawQuarter = orderQuarter) {
    const { outline, city, traffic, fittings, garden, solids, ground } = draw(layout, footprint);
    super(frameCity(layout, footprint), city, new Shops(city.buildings, fittings));
    this.outline = outline;
    this.ground = ground;
    this.flow = new Traffic(city, traffic, rehearse);
    this.office = new OfficePlan(layout);
    this.garden = garden;
    this.parked = openColliders(solids.parked);
    this.town = new Ward({ buildings: city.buildings, placements: [...city.placements, ...garden.placements], things: [...city.things, ...garden.things], solids, pond: garden.pond, indoors: furnishCellar(city.cellar) }, this.shops, this.houses);
    this.#open = new Wards([this.town]);
    this.quarters = city.quarters.map(({ name, ground: quad }) => new Quarter(name, quad, { draw: () => drawQuarter(name, layout, footprint), survey: this.survey }));
    this.balloon = new Balloon(garden.mooring);
    this.carriers = [this.flow.trams, this.flow.cabs, this.balloon];
    this.life = new ParkLife(garden);
    this.fireflies = new Fireflies(city.garden, garden.shaggy, GROUND_Y);
    this.cellarDoor = new CellarDoor(city.cellar);
    this.cellarParty = new CellarParty(city.cellar);
    this.footprint = footprint;
  }

  static around(layout: OfficeLayout, latest: Footprint, bounds: WorldBounds, previous: Neighbourhood | null, drafting = DRAFTING): Neighbourhood {
    const footprint = previous && encloses(previous.footprint, bounds) ? previous.footprint : latest;
    return previous?.outline === outlineOf(layout, footprint) ? previous : new Neighbourhood(layout, footprint, drafting);
  }

  get open(): Wards {
    return this.#open;
  }

  get traffic(): Traffic["cars"] {
    return this.flow.cars;
  }

  approach(x: number, z: number): boolean {
    for (const quarter of this.quarters) quarter.approach(x, z);
    this.#layFloors();
    const wards = [this.town, ...this.quarters.flatMap(({ open }) => open ?? [])];
    if (wards.length === this.#open.all.length && wards.every((ward, i) => ward === this.#open.all[i])) return false;
    this.#open = new Wards(wards);
    return true;
  }

  #layFloors(): void {
    const standing = this.quarters.flatMap((quarter) => quarter.standing ?? []);
    if (standing.length === this.#floored.length && standing.every((quarter, i) => quarter === this.#floored[i])) return;
    this.#floored = standing;
    this.floors.extend(standing.flatMap(({ floors }) => floors));
  }

  override sampleGroundY(x: number, z: number): number {
    const standing = this.quarters.find(({ ground }) => inQuad(ground, x, z))?.standing;
    return standing ? (standing.ward.shops.roomAt(x, z)?.y ?? Math.max(standing.survey.levelAt(x, z), super.sampleGroundY(x, z))) : super.sampleGroundY(x, z);
  }

  override getGround(x: number, z: number, y?: number): OpenGround {
    return wadingDepth(this.garden.pond, x, z) > 0 ? "water" : super.getGround(x, z, y);
  }

  protected override isPavedAt(x: number, z: number): boolean {
    const standing = this.quarters.find(({ ground }) => inQuad(ground, x, z))?.standing;
    return standing?.survey.isPavedAt(x, z) || super.isPavedAt(x, z);
  }

  carrierOf(id: string): Carrier | null {
    return this.carriers.find((carrier) => carrier.isAboard(id)) ?? null;
  }

  noticeNear(x: number, z: number): ThingHint | null {
    return this.carriers.map((carrier) => carrier.noticeNear([x, z])).find((notice) => notice !== null) ?? null;
  }

  seatOf(id: string): TownSeat | null {
    for (const ward of [this.town, ...this.quarters.map(({ standing }) => standing?.ward)]) {
      const seat = ward?.seats.get(id);
      if (seat) return seat;
    }
    return this.#open.shops.venues.seatOf(id) ?? this.carrierOf(id)?.seatAt(id) ?? null;
  }

  seatNear(x: number, z: number, angle: number, isTaken: (id: string) => boolean, y = BLOCK_Y): TownSeat | null {
    if (this.office.isIndoor(x, z)) return null;
    const room = this.roomAt(x, z, y);
    for (const carrier of this.carriers) {
      const seat = carrier.seatNear([x, z], isTaken);
      if (seat) return seat;
    }
    const isFree = (seat: TownSeat) => !isTaken(seat.id) && Math.abs(seat.floor - y) < SAME_STOREY && this.roomAt(seat.x, seat.z, seat.floor) === room;
    for (const seats of this.#open.seatsFrom(x, z, y)) {
      const seat = seats.nearest(x, z, angle, isFree);
      if (seat) return seat;
    }
    return null;
  }

  protected override premisesAt(x: number, z: number, y: number): Shop | Hall | null {
    return this.#open.shops.premisesAt(x, z, y);
  }

  vaultOver(focus: THREE.Vector3): Vault | null {
    for (const hall of this.#open.shops.halls) {
      const vault = vaultOver(hall, focus);
      if (vault) return vault;
    }
    return null;
  }

  protected override homeAt(x: number, z: number, y: number): Room | null {
    return this.#open.houses.roomAt(x, z, y);
  }

  coverAt(x: number, z: number, y: number): Quad | null {
    const { cellar } = this.plan;
    return isInCellar(cellar, x, z, y) ? boundsOf(cellar, [-cellar.halfWidth, cellar.halfWidth], [cellar.back, 0]) : (this.#open.shops.coverAt(x, z, y) ?? this.#open.houses.coverAt(x, z, y));
  }

  lampsNear(x: number, z: number, y: number, daylight: number): readonly Lamp[] {
    const { shops } = this.#open;
    const beyondShops = shops.premisesAt(x, z, y) ? null : shops.venues.livingAt({ x, y, z });
    return isInCellar(this.plan.cellar, x, z, y) ? this.cellarParty.lamps : [...shops.lampsNear(x, z, daylight), ...this.#open.houses.lampsNear(x, z, y, daylight), ...(beyondShops?.lamps ?? [])];
  }

  rainCoverAt({ x, y, z }: THREE.Vector3): Cover {
    if (this.office.isIndoor(x, z) || this.coverAt(x, z, y)) return "room";
    return this.#open.canopies.some((canopy) => isUnder(canopy, x, y, z)) ? "awning" : "sky";
  }

  trafficNear(x: number, z: number, elevation: number, ridden: Vehicle | null): readonly Collider[] {
    const vehicles = this.flow.obstaclesFor([x, z], this.sampleGroundY(x, z) + elevation, ridden, TRAFFIC_REACH);
    const balloon = this.balloon.obstacles.filter((part) => Math.hypot(part.x - x, part.z - z) < TRAFFIC_REACH);
    return [...collideProps([...vehicles, ...balloon]), ...this.#open.shops.venues.collidersNear(x, z)];
  }

  updateCars(clockSec: number, listener: { readonly x: number; readonly z: number }, surroundings: Surroundings): number {
    return this.flow.step(clockSec, listener, surroundings);
  }
}
