import { type OfficeLayout, type OfficeZone, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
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
import type { Walker } from "./agentWalk3d.ts";
import type { CarRig } from "./exteriorWorld3d.ts";
import { toWorldX, toWorldZ } from "./office3dBuilder.ts";

export interface SeatPose {
  readonly position: THREE.Vector3;
  readonly yaw: number;
  readonly hopHeight: number;
  readonly legPitch: number;
  readonly armPitch: number;
}

export type BoardingState =
  | { readonly phase: "atDesk" | "walking" | "seated" }
  | {
      readonly phase: "standingUp" | "hoppingIn" | "hoppingOut" | "sittingDown";
      readonly ground: THREE.Vector3;
      readonly groundYaw: number;
      progress: number;
    };

export interface Passenger extends Walker {
  ride: VehicleRide;
  seat: VehicleSeat;
  boarding: BoardingState;
}

export interface DepartingAgent extends Passenger {
  readonly groupId: string;
  readonly zoneId: string;
  readonly desk: SeatPose;
  doorWaypointIndex: number;
  exitedRoom: boolean;
  delay: number;
  readonly baseY: number;
}

const HOP_SECONDS = 0.62;
const HOP_HEADROOM = 0.08;
const HIP_HEIGHT = 0.3;
const SAME_ROW_HOP_SHARE = 0.6;
const NEXT_HOP_SHARE = 0.15;
const SEATED_LEG_PITCH = -Math.PI / 2 + 0.12;
const SEATED_ARM_PITCH = -0.62;
const HOP_ARM_PITCH = -2.4;
const DESK_HOP_HEIGHT = 0.55;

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

export function findDeskSeatPose(room: OfficeLayout["rooms"][number], zone: OfficeZone, floorY: number): SeatPose {
  const facesNorth = room.doorRect.y > room.rect.y + room.rect.h / 2;
  const fromBackEdge = (zone.rect.h * WORLD_SCALE) / 2 - (zone.kind === "main_desk" ? 2.14 : 1.76);
  const position = new THREE.Vector3(
    toWorldX(zone.rect.x + zone.rect.w / 2),
    floorY,
    toWorldZ(zone.rect.y + zone.rect.h / 2) + (facesNorth ? -fromBackEdge : fromBackEdge),
  );
  return getDeskSeatPose(position, facesNorth ? Math.PI : 0);
}

function setPose(limbs: Walker, legPitch: number, armPitch: number): void {
  if (limbs.leftLeg) limbs.leftLeg.rotation.x = legPitch;
  if (limbs.rightLeg) limbs.rightLeg.rotation.x = legPitch;
  if (limbs.leftKnee) limbs.leftKnee.rotation.x = 0;
  if (limbs.rightKnee) limbs.rightKnee.rotation.x = 0;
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

function getVehicleSeatPose(agent: Passenger, { group }: CarRig): SeatPose {
  return {
    position: group.localToWorld(new THREE.Vector3(agent.seat.x, getSeatedY(agent), agent.seat.z)),
    yaw: group.rotation.y,
    hopHeight: agent.ride.vehicle.seatHeight + HOP_HEADROOM,
    legPitch: SEATED_LEG_PITCH,
    armPitch: SEATED_ARM_PITCH,
  };
}

export function getDeskSeatPose(position: THREE.Vector3, yaw: number): SeatPose {
  return { position, yaw, hopHeight: DESK_HOP_HEIGHT, legPitch: 0, armPitch: -0.45 };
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

function poseHop(agent: Passenger, seat: SeatPose, ground: THREE.Vector3, groundYaw: number, seatShare: number): void {
  const eased = seatShare * seatShare * (3 - 2 * seatShare);
  const { mesh } = agent;
  mesh.position.lerpVectors(ground, seat.position, eased);
  mesh.position.y += Math.sin(seatShare * Math.PI) * seat.hopHeight;
  const turn = Math.atan2(Math.sin(seat.yaw - groundYaw), Math.cos(seat.yaw - groundYaw));
  agent.yaw = groundYaw + turn * eased;
  mesh.rotation.y = agent.yaw;
  setPose(
    agent,
    seat.legPitch * Math.min(1, seatShare * 1.8),
    seatShare < 0.5
      ? HOP_ARM_PITCH * seatShare * 2
      : HOP_ARM_PITCH + (seat.armPitch - HOP_ARM_PITCH) * (seatShare - 0.5) * 2,
  );
}

export function stepDeskHop(agent: Passenger, desk: SeatPose, dt: number): boolean {
  const { boarding } = agent;
  if (boarding.phase !== "standingUp" && boarding.phase !== "sittingDown") return false;
  boarding.progress = Math.min(1, boarding.progress + dt / HOP_SECONDS);
  const { progress, ground, groundYaw } = boarding;
  poseHop(agent, desk, ground, groundYaw, boarding.phase === "sittingDown" ? progress : 1 - progress);
  return progress === 1;
}

export function stepBoarding(
  agent: Passenger,
  spot: KerbSpot,
  vehicle: CarRig | undefined,
  others: readonly Passenger[],
  groundY: number,
  timeSec: number,
  dt: number,
): void {
  const { mesh, boarding } = agent;
  if (boarding.phase === "walking") {
    const turn = Math.atan2(Math.sin(spot.yaw - agent.yaw), Math.cos(spot.yaw - agent.yaw));
    agent.yaw += turn * Math.min(1, dt * 8);
    mesh.rotation.y = agent.yaw;
    mesh.position.y = groundY + Math.abs(Math.sin(timeSec * 3 + agent.seat.x * 7 + agent.seat.z * 5)) * 0.025;
    setPose(agent, 0, 0);
    if (vehicle && agent.ride.phase === "atKerb" && hasRoomToHop(agent, others)) {
      agent.boarding = { phase: "hoppingIn", ground: mesh.position.clone(), groundYaw: agent.yaw, progress: 0 };
    }
  } else if (boarding.phase === "hoppingIn" && vehicle) {
    boarding.progress = Math.min(1, boarding.progress + dt / HOP_SECONDS);
    poseHop(agent, getVehicleSeatPose(agent, vehicle), boarding.ground, boarding.groundYaw, boarding.progress);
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
    poseHop(agent, getVehicleSeatPose(agent, vehicle), landing, Math.PI / 2, 1);
  } else if (boarding.phase === "hoppingOut") {
    boarding.progress = Math.min(1, boarding.progress + dt / HOP_SECONDS);
    poseHop(agent, getVehicleSeatPose(agent, vehicle), boarding.ground, boarding.groundYaw, 1 - boarding.progress);
    if (boarding.progress === 1) agent.boarding = { phase: "walking" };
  }
}
