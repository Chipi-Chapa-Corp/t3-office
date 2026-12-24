import * as THREE from "three";
import type { Collider, OfficeLayout } from "@t3-office/protocol";
import type { BuiltExteriorWorld, CarRig } from "../exteriorWorld3d.ts";
import { cloneModel } from "../modelLoader.ts";
import type { TrafficCar, VehiclePose, VehicleSpec } from "../vehicleRide.ts";
import { ROAD_Y } from "./cityPlan.ts";
import { type Garden, planGarden } from "./gardenPlan.ts";
import { OfficePlan } from "./officePlan.ts";
import { type Footprint, Place } from "./place.ts";
import { collideOutdoors, collideProps } from "./solids.ts";
import { SurfaceBuilder } from "./surfaces.ts";
import { Traffic } from "./traffic.ts";

const WHEELS = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"];
const WHEEL_TURN_PER_UNIT = 2.4;
const LAMP_NIGHT = 0.25;
const lampGeometry = new THREE.BoxGeometry(1.3, 0.07, 0.04);
const headlight = new THREE.MeshBasicMaterial({ color: 0xffe3ae });
const taillight = new THREE.MeshBasicMaterial({ color: 0xc8453a });

export class Neighbourhood extends Place implements BuiltExteriorWorld {
  readonly root = new THREE.Group();
  readonly lightSources = [];
  readonly colliders: readonly Collider[];
  readonly office: OfficePlan;
  readonly garden: Garden;
  readonly yard = new SurfaceBuilder();
  readonly throughRoad = null;
  readonly centerX: number;
  readonly centerZ: number;
  readonly walkInnerHalfW: number;
  readonly walkInnerHalfD: number;
  readonly surfaces: SurfaceBuilder;
  readonly flow: Traffic;
  #night = 0;

  constructor(layout: OfficeLayout, footprint: Footprint, surfaces = new SurfaceBuilder()) {
    super(layout, footprint, surfaces);
    this.surfaces = surfaces;
    this.flow = new Traffic(this.plan);
    this.office = new OfficePlan(layout);
    this.garden = planGarden(this.office, this, this.yard);
    this.colliders = collideOutdoors(this.plan, this.garden);
    this.centerX = footprint.centerX;
    this.centerZ = footprint.centerZ;
    this.walkInnerHalfW = footprint.width / 2 + 1.45;
    this.walkInnerHalfD = footprint.depth / 2 + 1.45;
  }

  get traffic(): readonly TrafficCar[] {
    return this.flow.cars;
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

  hasCarWithin(): boolean {
    return false;
  }

  setWeather(night: number): void {
    this.#night = night;
  }

  setNightFactor(night: number): void {
    this.#night = night;
  }

  dispose(): void {}
}
