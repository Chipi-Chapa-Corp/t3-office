import * as THREE from "three";
import { type Collider, distanceToCollider, type OfficeLayout, WORLD_SCALE } from "@t3-office/protocol";
import { ColliderField } from "../colliderField.ts";
import { cloneModel } from "../modelLoader.ts";
import type { WorldBounds } from "../office3dBuilder.ts";
import { type Goal, goalsOn } from "../things/goals.ts";
import { stockOn } from "../things/stock.ts";
import type { ThingHome } from "../things/thing.ts";
import { Fireflies } from "../park/fireflies.ts";
import { ParkLife } from "../park/parkLife.ts";
import type { VehiclePose, VehicleSpec } from "../vehicleRide.ts";
import { canopiesOf } from "../weather/canopies.ts";
import type { Canopy } from "../weather/rainfall.ts";
import { DRAFTING, type Drafting, outlineOf } from "./blueprint.ts";
import { GROUND_Y, ROAD_Y } from "./cityPlan.ts";
import type { Garden } from "./gardener.ts";
import { OfficePlan } from "./officePlan.ts";
import { type Footprint, frameCity, Place } from "./place.ts";
import { collideProps, openColliders } from "./solids.ts";
import { type TownSeat, TownSeats } from "./seats.ts";
import { Shops } from "./shops.ts";
import { Sways } from "./sways.ts";
import type { PackedSurface } from "./surfaceBuilder.ts";
import type { Surroundings } from "./streets/liveStreets.ts";
import { Traffic } from "./traffic.ts";

const WHEELS = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"];
const WHEEL_TURN_PER_UNIT = 2.4;
const LAMP_NIGHT = 0.25;
const FULL_THICKNESS = 0.4;
const FOOT_REACH = 0.3;
const EDGE_SLACK = 0.9;
const TRAFFIC_REACH = 24;

export interface CarRig {
  readonly group: THREE.Group;
  readonly wheels: readonly THREE.Object3D[];
  readonly beam: THREE.Mesh;
  readonly tailGlow: THREE.Mesh;
}

const lampGeometry = new THREE.BoxGeometry(1.3, 0.07, 0.04);
const headlight = new THREE.MeshBasicMaterial({ color: 0xffe3ae });
const taillight = new THREE.MeshBasicMaterial({ color: 0xc8453a });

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
  readonly detours: readonly Collider[];
  readonly office: OfficePlan;
  readonly garden: Garden;
  readonly ground: readonly PackedSurface[];
  readonly footprint: Footprint;
  readonly outline: string;
  readonly flow: Traffic;
  readonly seats: TownSeats;
  readonly sways: Sways;
  readonly life: ParkLife;
  readonly fireflies: Fireflies;
  readonly canopies: readonly Canopy[];
  readonly #shrubs: ColliderField;
  readonly #stones: ColliderField;
  readonly outdoorThings: readonly ThingHome[];
  readonly goals: readonly Goal[];
  readonly #things: readonly ThingHome[];
  #night = 0;

  constructor(layout: OfficeLayout, footprint: Footprint, { draw, rehearse }: Drafting = DRAFTING) {
    const { outline, city, traffic, fittings, garden, solids, ground } = draw(layout, footprint);
    super(frameCity(layout, footprint), city, new Shops(city.buildings, fittings));
    this.outline = outline;
    this.ground = ground;
    this.flow = new Traffic(city, traffic, rehearse);
    this.office = new OfficePlan(layout);
    this.garden = garden;
    const [blocking, shrubs, stones] = [solids.blocking, solids.shrubs, solids.stones].map(openColliders) as [Collider[], Collider[], Collider[]];
    this.colliders = blocking;
    this.detours = [...shrubs, ...stones];
    this.#shrubs = new ColliderField(shrubs);
    this.#stones = new ColliderField(stones);
    const outdoors = [...this.plan.placements, ...this.garden.placements];
    this.outdoorThings = [...this.plan.things, ...this.garden.things, ...stockOn(outdoors)];
    this.goals = goalsOn(outdoors);
    this.#things = [...this.outdoorThings, ...this.shops.wares];
    this.seats = new TownSeats([...outdoors, ...fittings.flat().map(({ placement }) => placement)]);
    this.sways = new Sways(outdoors);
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

  seatNear(x: number, z: number, angle: number, isTaken: (id: string) => boolean): TownSeat | null {
    if (this.office.isIndoor(x, z)) return null;
    const room = this.shops.roomAt(x, z);
    return this.seats.nearest(x, z, angle, (seat) => !isTaken(seat.id) && this.shops.roomAt(seat.x, seat.z) === room);
  }

  thicknessAt(x: number, z: number): number {
    const depths = near(this.#shrubs, x, z, 0).map(({ distance }) => -distance / FULL_THICKNESS);
    return Math.min(1, Math.max(0, ...depths));
  }

  footingAt(x: number, z: number): number {
    const heights = near(this.#stones, x, z, FOOT_REACH).map(({ solid, distance }) => solid.top * Math.min(1, 1 - distance / FOOT_REACH));
    return Math.max(0, ...heights);
  }

  trafficNear(x: number, z: number): readonly Collider[] {
    return collideProps(this.flow.placements.filter((ride) => Math.hypot(ride.x - x, ride.z - z) < TRAFFIC_REACH));
  }

  createVehicleRig(vehicle: VehicleSpec): CarRig {
    const group = cloneModel(vehicle.model)!;
    const beam = new THREE.Mesh(lampGeometry, headlight);
    const tailGlow = new THREE.Mesh(lampGeometry, taillight);
    beam.position.set(0, 0.62, vehicle.halfLength);
    tailGlow.position.set(0, 0.7, -vehicle.halfLength);
    group.add(beam, tailGlow);
    return { group, beam, tailGlow, wheels: WHEELS.flatMap((name) => group.getObjectByName(name) ?? []) };
  }

  placeCar(rig: CarRig, pose: VehiclePose, travelled: number): void {
    rig.group.position.set(pose.x, ROAD_Y, pose.z);
    rig.group.rotation.y = pose.yaw;
    for (const wheel of rig.wheels) wheel.rotation.x += travelled * WHEEL_TURN_PER_UNIT;
    rig.beam.visible = rig.tailGlow.visible = this.#night > LAMP_NIGHT;
    rig.group.updateMatrixWorld();
  }

  updateCars(clockSec: number, listener: { readonly x: number; readonly z: number }, surroundings: Surroundings): number {
    return this.flow.step(clockSec, listener, surroundings);
  }

  setNightFactor(night: number): void {
    this.#night = night;
  }
}
