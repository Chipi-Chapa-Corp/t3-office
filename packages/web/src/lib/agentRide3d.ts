import type * as THREE from "three";
import type { SeatPlan } from "@t3-office/protocol";
import {
  CAB,
  type KerbSpot,
  type PickupRoad,
  type VehicleRide,
  type VehicleSeat,
  countRidesAhead,
  createVehicleRide,
  getKerbSpot,
  planVehicles,
} from "./vehicleRide.ts";
import type { CarRig } from "./exteriorWorld3d.ts";
import { type Gait, createGait, findGaitBody } from "./gait3d.ts";

export interface WalkerLimbs {
  readonly leftArm: THREE.Object3D | null;
  readonly rightArm: THREE.Object3D | null;
  readonly leftLeg: THREE.Object3D | null;
  readonly rightLeg: THREE.Object3D | null;
  readonly gait: Gait | null;
}

export function getWalkerLimbs(mesh: THREE.Object3D): WalkerLimbs {
  const find = (name: string) => mesh.getObjectByName(name) ?? null;
  const body = findGaitBody(mesh);
  return {
    leftArm: find("LeftArmPivot"),
    rightArm: find("RightArmPivot"),
    leftLeg: find("LeftLegPivot"),
    rightLeg: find("RightLegPivot"),
    gait: body && createGait(body),
  };
}

export function stepWalker(walker: WalkerLimbs, dt: number): void {
  if (!walker.gait) return;
  const armPitch = walker.gait.step(dt, true).leftLead * 0.55;
  if (walker.leftArm) walker.leftArm.rotation.x = armPitch;
  if (walker.rightArm) walker.rightArm.rotation.x = -armPitch;
}

export interface WalkPoint {
  readonly x: number;
  readonly z: number;
}

export function getRouteLength(start: WalkPoint, waypoints: readonly WalkPoint[]): number {
  let distance = 0;
  let previous = start;
  for (const point of waypoints) {
    distance += Math.hypot(point.x - previous.x, point.z - previous.z);
    previous = point;
  }
  return distance;
}

export function getWalkBudgetSec(routeLength: number, speed: number): number {
  return (routeLength / speed) * 1.5 + 4;
}

export type BoardingState =
  | { readonly phase: "walking" }
  | {
      readonly phase: "hoppingIn" | "hoppingOut";
      readonly ground: THREE.Vector3;
      readonly groundYaw: number;
      progress: number;
    }
  | { readonly phase: "seated" };

export interface Passenger extends WalkerLimbs {
  readonly mesh: THREE.Group;
  ride: VehicleRide;
  seat: VehicleSeat;
  boarding: BoardingState;
  yaw: number;
}

export interface DepartingAgent extends Passenger {
  readonly groupId: string;
  readonly zoneId: string;
  waypoints: readonly WalkPoint[];
  walkBudgetSec: number;
  doorWaypointIndex: number;
  waypointIdx: number;
  exitedRoom: boolean;
  delay: number;
  readonly desk: SeatPlan;
  seatedShare: number;
  readonly speed: number;
  stuckTime: number;
  readonly bypassSide: 1 | -1;
}

const HOP_SECONDS = 0.62;
const HOP_HEADROOM = 0.08;
const HIP_HEIGHT = 0.3;
const SAME_ROW_HOP_SHARE = 0.6;
const NEXT_HOP_SHARE = 0.15;
const SEATED_LEG_PITCH = -Math.PI / 2 + 0.12;
const SEATED_ARM_PITCH = -0.62;

export function bookSeat(
  rides: VehicleRide[],
  slotCount: number,
): { readonly ride: VehicleRide; readonly seat: VehicleSeat } {
  const ride = createVehicleRide(CAB, rides, slotCount);
  rides.push(ride);
  return { ride, seat: CAB.seats[0]! };
}

export function shareQueuedVehicles(
  rides: readonly VehicleRide[],
  passengers: readonly Passenger[],
  slotCount: number,
  goesFirst: boolean,
): VehicleRide[] {
  const waiting = passengers.filter(({ ride }) => ride.phase === "queued");
  const booked = new Set(waiting.map(({ ride }) => ride));
  const others = rides.filter((ride) => !booked.has(ride));
  const shared: VehicleRide[] = [];
  let seated = 0;
  for (const vehicle of planVehicles(waiting.length)) {
    const ride = createVehicleRide(vehicle, [...others, ...shared], slotCount);
    shared.push(ride);
    for (const [i, passenger] of waiting.slice(seated, seated + vehicle.seats.length).entries()) {
      passenger.ride = ride;
      passenger.seat = vehicle.seats[i]!;
    }
    seated += vehicle.seats.length;
  }
  const isQueued = (ride: VehicleRide) => ride.phase === "queued";
  return goesFirst
    ? [...others.filter((ride) => !isQueued(ride)), ...shared, ...others.filter(isQueued)]
    : [...others, ...shared];
}

function setPose(limbs: WalkerLimbs, legPitch: number, armPitch: number): void {
  if (limbs.leftLeg) limbs.leftLeg.rotation.x = legPitch;
  if (limbs.rightLeg) limbs.rightLeg.rotation.x = legPitch;
  if (limbs.leftArm) limbs.leftArm.rotation.x = armPitch;
  if (limbs.rightArm) limbs.rightArm.rotation.x = armPitch;
}

export function getWaitingSpot(agent: Passenger, road: PickupRoad, rides: readonly VehicleRide[]): KerbSpot {
  return getKerbSpot(road, agent.ride, agent.seat, countRidesAhead(agent.ride, rides));
}

function hasRoomToHop(agent: Passenger, others: readonly Passenger[]): boolean {
  return !others.some(({ ride, seat, boarding }) => {
    if (ride !== agent.ride || seat === agent.seat) return false;
    const isSameRow = seat.z === agent.seat.z;
    if (boarding.phase === "hoppingIn" || boarding.phase === "hoppingOut") {
      return boarding.progress < (isSameRow ? SAME_ROW_HOP_SHARE : NEXT_HOP_SHARE);
    }
    const isInTheWay = agent.boarding.phase === "seated" && seat.x < agent.seat.x;
    return boarding.phase === "seated" && isSameRow && isInTheWay;
  });
}

function getSeatedY({ mesh, ride }: Passenger): number {
  return ride.vehicle.seatHeight - HIP_HEIGHT * mesh.scale.y;
}

export function sitDown(agent: Passenger, { group }: CarRig): void {
  const { mesh, seat } = agent;
  agent.boarding = { phase: "seated" };
  setPose(agent, SEATED_LEG_PITCH, SEATED_ARM_PITCH);
  group.add(mesh);
  mesh.position.set(seat.x, getSeatedY(agent), seat.z);
  mesh.rotation.y = 0;
  mesh.updateMatrixWorld();
}

function poseHop(agent: Passenger, { group }: CarRig, ground: THREE.Vector3, groundYaw: number, seatShare: number): void {
  const { mesh, seat, ride } = agent;
  const eased = seatShare * seatShare * (3 - 2 * seatShare);
  const target = group.localToWorld(mesh.position.set(seat.x, getSeatedY(agent), seat.z));
  target.lerpVectors(ground, target, eased);
  target.y += Math.sin(seatShare * Math.PI) * (ride.vehicle.seatHeight + HOP_HEADROOM);
  const vehicleYaw = group.rotation.y;
  const turn = Math.atan2(Math.sin(vehicleYaw - groundYaw), Math.cos(vehicleYaw - groundYaw));
  agent.yaw = groundYaw + turn * eased;
  mesh.rotation.y = agent.yaw;
  setPose(
    agent,
    SEATED_LEG_PITCH * Math.min(1, seatShare * 1.8),
    seatShare < 0.5 ? -4.8 * seatShare : -2.4 + (SEATED_ARM_PITCH + 2.4) * (seatShare - 0.5) * 2,
  );
}

export function stepBoarding(
  agent: Passenger,
  spot: KerbSpot,
  vehicle: CarRig | undefined,
  others: readonly Passenger[],
  groundY: number,
  dt: number,
): void {
  const { mesh, boarding } = agent;
  if (boarding.phase === "walking") {
    const turn = Math.atan2(Math.sin(spot.yaw - agent.yaw), Math.cos(spot.yaw - agent.yaw));
    agent.yaw += turn * Math.min(1, dt * 8);
    mesh.rotation.y = agent.yaw;
    mesh.position.y = groundY;
    stepWalker(agent, dt);
    if (vehicle && agent.ride.phase === "atKerb" && hasRoomToHop(agent, others)) {
      agent.gait?.release();
      agent.boarding = { phase: "hoppingIn", ground: mesh.position.clone(), groundYaw: agent.yaw, progress: 0 };
    }
  } else if (boarding.phase === "hoppingIn" && vehicle) {
    boarding.progress = Math.min(1, boarding.progress + dt / HOP_SECONDS);
    poseHop(agent, vehicle, boarding.ground, boarding.groundYaw, boarding.progress);
    if (boarding.progress === 1) sitDown(agent, vehicle);
  }
}

export function stepAlighting(
  agent: Passenger,
  landing: THREE.Vector3,
  vehicle: CarRig,
  others: readonly Passenger[],
  dt: number,
): void {
  const { mesh, boarding } = agent;
  if (boarding.phase === "seated") {
    if (mesh.parent !== vehicle.group) sitDown(agent, vehicle);
    if (agent.ride.phase !== "atKerb" || !hasRoomToHop(agent, others)) return;
    vehicle.group.parent!.add(mesh);
    agent.boarding = { phase: "hoppingOut", ground: landing, groundYaw: Math.PI / 2, progress: 0 };
    poseHop(agent, vehicle, landing, Math.PI / 2, 1);
  } else if (boarding.phase === "hoppingOut") {
    boarding.progress = Math.min(1, boarding.progress + dt / HOP_SECONDS);
    poseHop(agent, vehicle, boarding.ground, boarding.groundYaw, 1 - boarding.progress);
    if (boarding.progress === 1) agent.boarding = { phase: "walking" };
  }
}
