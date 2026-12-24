import * as THREE from "three";
import { type Collider, distanceToCollider, type OfficeLayout, WORLD_SCALE } from "@t3-office/protocol";
import { cloneModel } from "../modelLoader.ts";
import { stockOn } from "../things/stock.ts";
import type { ThingHome } from "../things/thing.ts";
import type { TrafficCar, VehiclePose, VehicleSpec } from "../vehicleRide.ts";
import { ROAD_Y } from "./cityPlan.ts";
import { type Garden, planGarden } from "./gardenPlan.ts";
import { OfficePlan } from "./officePlan.ts";
import { type Footprint, Place } from "./place.ts";
import { collideOutdoors, collideProps } from "./solids.ts";
import { SurfaceBuilder } from "./surfaces.ts";
import { GROUND_ORDER } from "../render/drawOrder.ts";
import { Traffic } from "./traffic.ts";

const WHEELS = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"];
const WHEEL_TURN_PER_UNIT = 2.4;
const LAMP_NIGHT = 0.25;
const FULL_THICKNESS = 0.4;
const FOOT_REACH = 0.3;
export interface CarRig {
  readonly group: THREE.Group;
  readonly wheels: readonly THREE.Object3D[];
  readonly beam: THREE.Mesh;
  readonly tailGlow: THREE.Mesh;
}

const lampGeometry = new THREE.BoxGeometry(1.3, 0.07, 0.04);
const headlight = new THREE.MeshBasicMaterial({ color: 0xffe3ae });
const taillight = new THREE.MeshBasicMaterial({ color: 0xc8453a });

function near(solids: readonly Collider[], x: number, z: number, reach: number): { readonly solid: Collider; readonly distance: number }[] {
  return solids.flatMap((solid) => {
    const distance = distanceToCollider(solid, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE;
    return distance < reach ? [{ solid, distance }] : [];
  });
}

export class Neighbourhood extends Place {
  readonly colliders: readonly Collider[];
  readonly detours: readonly Collider[];
  readonly office: OfficePlan;
  readonly garden: Garden;
  readonly yard = new SurfaceBuilder(GROUND_ORDER);
  readonly centerX: number;
  readonly centerZ: number;
  readonly walkInnerHalfW: number;
  readonly walkInnerHalfD: number;
  readonly surfaces: SurfaceBuilder;
  readonly flow: Traffic;
  readonly #shrubs: readonly Collider[];
  readonly #stones: readonly Collider[];
  readonly #things: readonly ThingHome[];
  #night = 0;

  constructor(layout: OfficeLayout, footprint: Footprint, surfaces = new SurfaceBuilder(GROUND_ORDER)) {
    super(layout, footprint, surfaces);
    this.surfaces = surfaces;
    this.flow = new Traffic(this.plan);
    this.office = new OfficePlan(layout);
    this.garden = planGarden(this.office, this, this.yard);
    const { blocking, shrubs, stones } = collideOutdoors(this.plan, this.garden);
    this.colliders = blocking;
    this.detours = [...shrubs, ...stones];
    this.#shrubs = shrubs;
    this.#stones = stones;
    this.#things = [...this.garden.things, ...stockOn([...this.plan.placements, ...this.garden.placements])];
    this.centerX = footprint.centerX;
    this.centerZ = footprint.centerZ;
    this.walkInnerHalfW = footprint.width / 2 + 1.45;
    this.walkInnerHalfD = footprint.depth / 2 + 1.45;
  }

  get things(): readonly ThingHome[] {
    return this.#things;
  }

  get traffic(): readonly TrafficCar[] {
    return this.flow.cars;
  }

  thicknessAt(x: number, z: number): number {
    const depths = near(this.#shrubs, x, z, 0).map(({ distance }) => -distance / FULL_THICKNESS);
    return Math.min(1, Math.max(0, ...depths));
  }

  footingAt(x: number, z: number): number {
    const heights = near(this.#stones, x, z, FOOT_REACH).map(({ solid, distance }) => solid.top * Math.min(1, 1 - distance / FOOT_REACH));
    return Math.max(0, ...heights);
  }

  trafficColliders(): readonly Collider[] {
    return collideProps(this.flow.placements);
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

  updateCars(dt: number, listenerX: number, listenerZ: number, cabs: readonly VehiclePose[]): number {
    return this.flow.step(dt, listenerX, listenerZ, cabs);
  }

  setNightFactor(night: number): void {
    this.#night = night;
  }
}
