import { type Collider, distanceToCollider, type OfficeLayout, WORLD_SCALE } from "@t3-office/protocol";
import type * as THREE from "three";
import { ColliderField } from "../colliderField.ts";
import type { WorldBounds } from "../office3dBuilder.ts";
import { type Goal, goalsOn } from "../things/goals.ts";
import { Nets } from "../things/nets.ts";
import { stockOn } from "../things/stock.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { ThingHome } from "../things/thing.ts";
import { Fireflies } from "../park/fireflies.ts";
import { ParkLife } from "../park/parkLife.ts";
import type { Lamp } from "../render/lampVolume.ts";
import { canopiesOf } from "../weather/canopies.ts";
import { type Canopy, type Cover, isUnder } from "../weather/rainfall.ts";
import { Balloon } from "./balloon.ts";
import { DRAFTING, type Drafting, outlineOf } from "./blueprint.ts";
import { CellarDoor } from "./cellar/cellarDoor.ts";
import { furnishCellar } from "./cellar/cellarFittings.ts";
import { CellarParty } from "./cellar/cellarParty.ts";
import { isInCellar } from "./cellar/cellarPlan.ts";
import { GROUND_Y } from "./cityPlan.ts";
import { SAME_STOREY } from "./floors.ts";
import type { Garden } from "./gardener.ts";
import { BLOCK_Y } from "./levels.ts";
import { OfficePlan } from "./officePlan.ts";
import { type Footprint, frameCity, Place } from "./place.ts";
import { collideProps, openColliders } from "./solids.ts";
import type { Vehicle } from "./vehicles/roofWalk.ts";
import { boundsOf, type Quad } from "./plan.ts";
import { type Carrier, type TownSeat, TownSeats } from "./seats.ts";
import { Shops } from "./shops.ts";
import { Sways } from "./sways.ts";
import type { PackedSurface } from "./surfaceBuilder.ts";
import type { Surroundings } from "./streets/liveStreets.ts";
import { Traffic } from "./traffic.ts";

const FULL_THICKNESS = 0.4;
const FOOT_REACH = 0.3;
const EDGE_SLACK = 0.9;
const TRAFFIC_REACH = 24;

function near(field: ColliderField, x: number, z: number, reach: number): { readonly solid: Collider; readonly distance: number }[] {
  return field.around(x / WORLD_SCALE, z / WORLD_SCALE).flatMap((solid) => {
    const distance = distanceToCollider(solid, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE;
    return distance < reach ? [{ solid, distance }] : [];
  });
}

function encloses({ centerX, centerZ, width, depth }: Footprint, { minX, maxX, minZ, maxZ }: WorldBounds): boolean {
  const [reachX, reachZ] = [width / 2 + EDGE_SLACK, depth / 2 + EDGE_SLACK];
  return minX >= centerX - reachX && maxX <= centerX + reachX && minZ >= centerZ - reachZ && maxZ <= centerZ + reachZ;
}

export class Neighbourhood extends Place<Shops> {
  readonly colliders: readonly Collider[];
  readonly parked: readonly Collider[];
  readonly detours: readonly Collider[];
  readonly office: OfficePlan;
  readonly garden: Garden;
  readonly ground: readonly PackedSurface[];
  readonly footprint: Footprint;
  readonly outline: string;
  readonly flow: Traffic;
  readonly seats: TownSeats;
  readonly carriers: readonly Carrier[];
  readonly balloon: Balloon;
  readonly sways: Sways;
  readonly nets: Nets;
  readonly cellarDoor: CellarDoor;
  readonly cellarParty: CellarParty;
  readonly life: ParkLife;
  readonly fireflies: Fireflies;
  readonly canopies: readonly Canopy[];
  readonly #shrubs: ColliderField;
  readonly #stones: ColliderField;
  readonly outdoorThings: readonly ThingHome[];
  readonly goals: readonly Goal[];
  readonly #things: readonly ThingHome[];

  constructor(layout: OfficeLayout, footprint: Footprint, { draw, rehearse }: Drafting = DRAFTING) {
    const { outline, city, traffic, fittings, garden, solids, ground } = draw(layout, footprint);
    super(frameCity(layout, footprint), city, new Shops(city.buildings, fittings));
    this.outline = outline;
    this.ground = ground;
    this.flow = new Traffic(city, traffic, rehearse);
    this.office = new OfficePlan(layout);
    this.garden = garden;
    const [blocking, parked, shrubs, stones] = [solids.blocking, solids.parked, solids.shrubs, solids.stones].map(openColliders) as [Collider[], Collider[], Collider[], Collider[]];
    this.colliders = blocking;
    this.parked = parked;
    this.detours = [...parked, ...shrubs, ...stones];
    this.#shrubs = new ColliderField(shrubs);
    this.#stones = new ColliderField(stones);
    const outdoors = [...this.plan.placements, ...this.garden.placements];
    this.outdoorThings = [...this.plan.things, ...this.garden.things, ...stockOn(outdoors)];
    this.goals = goalsOn(outdoors, this.garden.pond);
    this.#things = [...this.outdoorThings, ...this.shops.wares];
    this.seats = new TownSeats([...outdoors, ...fittings.flat().map(({ placement }) => placement), ...furnishCellar(city.cellar)]);
    this.balloon = new Balloon(this.garden.mooring);
    this.carriers = [this.flow.trams, this.balloon];
    this.sways = new Sways(outdoors);
    this.nets = new Nets(outdoors);
    this.cellarDoor = new CellarDoor(city.cellar);
    this.cellarParty = new CellarParty(city.cellar);
    this.life = new ParkLife(this.garden);
    this.fireflies = new Fireflies(this.plan.garden, this.garden.shaggy, GROUND_Y);
    this.canopies = canopiesOf(outdoors);
    this.footprint = footprint;
  }

  static around(layout: OfficeLayout, latest: Footprint, bounds: WorldBounds, previous: Neighbourhood | null, drafting = DRAFTING): Neighbourhood {
    const footprint = previous && encloses(previous.footprint, bounds) ? previous.footprint : latest;
    return previous?.outline === outlineOf(layout, footprint) ? previous : new Neighbourhood(layout, footprint, drafting);
  }

  get things(): readonly ThingHome[] {
    return this.#things;
  }

  get traffic(): Traffic["cars"] {
    return this.flow.cars;
  }

  carrierOf(id: string): Carrier | null {
    return this.carriers.find((carrier) => carrier.isAboard(id)) ?? null;
  }

  noticeNear(x: number, z: number): ThingHint | null {
    return this.carriers.map((carrier) => carrier.noticeNear([x, z])).find((notice) => notice !== null) ?? null;
  }

  seatOf(id: string): TownSeat | null {
    return this.seats.get(id) ?? this.shops.venues.seatOf(id) ?? this.carrierOf(id)?.seatAt(id) ?? null;
  }

  seatNear(x: number, z: number, angle: number, isTaken: (id: string) => boolean, y = BLOCK_Y): TownSeat | null {
    if (this.office.isIndoor(x, z)) return null;
    const room = this.roomAt(x, z, y);
    for (const carrier of this.carriers) {
      const seat = carrier.seatNear([x, z], isTaken);
      if (seat) return seat;
    }
    const venue = this.shops.premisesAt(x, z, y);
    const seats = (venue ? this.shops.venues.livingIn(venue) : this.shops.venues.livingAt({ x, y, z }))?.seats ?? this.seats;
    return seats.nearest(x, z, angle, (seat) => !isTaken(seat.id) && Math.abs(seat.floor - y) < SAME_STOREY && this.roomAt(seat.x, seat.z, seat.floor) === room);
  }

  coverAt(x: number, z: number, y: number): Quad | null {
    const { cellar } = this.plan;
    return isInCellar(cellar, x, z, y) ? boundsOf(cellar, [-cellar.halfWidth, cellar.halfWidth], [cellar.back, 0]) : (this.shops.coverAt(x, z, y) ?? this.houses.coverAt(x, z, y));
  }

  lampsNear(x: number, z: number, y: number): readonly Lamp[] {
    return isInCellar(this.plan.cellar, x, z, y) ? this.cellarParty.lamps : [...this.shops.lampsNear(x, z, y), ...this.houses.lampsNear(x, z, y), ...(this.shops.premisesAt(x, z, y) ? [] : (this.shops.venues.livingAt({ x, y, z })?.lamps ?? []))];
  }

  rainCoverAt({ x, y, z }: THREE.Vector3): Cover {
    if (this.office.isIndoor(x, z) || this.coverAt(x, z, y)) return "room";
    return this.canopies.some((canopy) => isUnder(canopy, x, y, z)) ? "awning" : "sky";
  }

  thicknessAt(x: number, z: number): number {
    const depths = near(this.#shrubs, x, z, 0).map(({ distance }) => -distance / FULL_THICKNESS);
    return Math.min(1, Math.max(0, ...depths));
  }

  footingAt(x: number, z: number): number {
    const heights = near(this.#stones, x, z, FOOT_REACH).map(({ solid, distance }) => solid.top * Math.min(1, 1 - distance / FOOT_REACH));
    return Math.max(0, ...heights);
  }

  trafficNear(x: number, z: number, elevation: number, ridden: Vehicle | null): readonly Collider[] {
    const vehicles = this.flow.obstaclesFor([x, z], this.sampleGroundY(x, z) + elevation, ridden, TRAFFIC_REACH);
    const balloon = this.balloon.obstacles.filter((part) => Math.hypot(part.x - x, part.z - z) < TRAFFIC_REACH);
    return [...collideProps([...vehicles, ...balloon]), ...this.shops.venues.collidersNear(x, z)];
  }

  updateCars(clockSec: number, listener: { readonly x: number; readonly z: number }, surroundings: Surroundings): number {
    return this.flow.step(clockSec, listener, surroundings);
  }
}
