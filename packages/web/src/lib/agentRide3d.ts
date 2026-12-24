import { CHAIR_ROLL_BACK, type OfficeLayout, type OfficeZone, isRoomFacingSouth, planWorkstation } from "@t3-office/protocol";
import * as THREE from "three";
import {
  CAB,
  type HiredVehicle,
  type KerbSpot,
  type PickupRoad,
  type VehicleRide,
  type VehicleSeat,
  countRidesAhead,
  createVehicleRide,
  getKerbSpot,
  planVehicles,
} from "./vehicleRide.ts";
import { type WalkPoint, type Walker, poseWalk } from "./agentWalk3d.ts";
import { ROAD_Y } from "./world/levels.ts";
import type { AnimatedAgentRig } from "./office3dBuilder.ts";

interface SeatPose {
  readonly position: THREE.Vector3;
  readonly yaw: number;
}

interface VehicleSeatPose extends SeatPose {
  readonly hopHeight: number;
}

export type BodyPose = readonly {
  readonly joint: THREE.Object3D;
  readonly position: THREE.Vector3;
  readonly turn: THREE.Quaternion;
  readonly scale: THREE.Vector3;
}[];

export interface DeskSeatPose extends SeatPose {
  readonly body: BodyPose;
}

interface Hop {
  readonly ground: THREE.Vector3;
  readonly groundYaw: number;
  progress: number;
}

export type BoardingState =
  | { readonly phase: "atDesk" | "walking" | "seated" }
  | ({ readonly phase: "hoppingIn" | "hoppingOut" } & Hop)
  | ({
      readonly phase: "standingUp" | "sittingDown";
      readonly chair: DeskSeatPose;
      readonly standing: BodyPose;
    } & Hop);

export interface Sitter extends Walker {
  boarding: BoardingState;
}

export interface Passenger extends Sitter {
  ride: VehicleRide;
  seat: VehicleSeat;
}

export interface DepartingAgent extends Passenger {
  readonly groupId: string;
  readonly zoneId: string;
  readonly rig: AnimatedAgentRig;
  readonly standing: BodyPose;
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
const DESK_HOP_ARM_SWING = -1.4;
const BESIDE_CHAIR = 1.1;
const JOINTS = [
  "BodyPivot",
  "SpinePivot",
  "NeckPivot",
  "HeadPivot",
  ...["Left", "Right"].flatMap((side) => ["Leg", "Knee", "Ankle", "Arm", "Elbow", "Hand"].map((part) => `${side}${part}Pivot`)),
];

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

export function findChairSpot(room: OfficeLayout["rooms"][number], zone: OfficeZone): WalkPoint {
  return planWorkstation(zone, isRoomFacingSouth(room)).seat;
}

export function findSpotBesideChair(chair: WalkPoint, towards: WalkPoint): WalkPoint {
  return { x: chair.x + Math.sign(towards.x - chair.x) * BESIDE_CHAIR, z: chair.z };
}

export function findSpotBesideDesk({ worldX, worldZ, scootDir }: AnimatedAgentRig, towards: WalkPoint): WalkPoint {
  return findSpotBesideChair({ x: worldX, z: worldZ + scootDir * CHAIR_ROLL_BACK }, towards);
}

export function readBodyPose(mesh: THREE.Object3D): BodyPose {
  return JOINTS.map((name) => mesh.getObjectByName(name))
    .filter((joint) => joint !== undefined)
    .map((joint) => ({ joint, position: joint.position.clone(), turn: joint.quaternion.clone(), scale: joint.scale.clone() }));
}

function blendBody(standing: BodyPose, seated: BodyPose, seatShare: number): void {
  for (const [i, { joint, position, turn, scale }] of standing.entries()) {
    const seatedJoint = seated[i]!;
    joint.position.lerpVectors(position, seatedJoint.position, seatShare);
    joint.quaternion.slerpQuaternions(turn, seatedJoint.turn, seatShare);
    joint.scale.lerpVectors(scale, seatedJoint.scale, seatShare);
  }
}

export function readDeskSeatPose({ root, stationGroup }: AnimatedAgentRig): DeskSeatPose {
  return {
    position: root.position.clone().add(stationGroup.position),
    yaw: root.rotation.y,
    body: readBodyPose(root),
  };
}

export function mirrorDeskWorker(mesh: THREE.Object3D, standing: BodyPose, rig: AnimatedAgentRig): void {
  const { position, yaw, body } = readDeskSeatPose(rig);
  mesh.position.copy(position);
  mesh.rotation.y = yaw;
  blendBody(standing, body, 1);
}

export function leaveChair(agent: Sitter, standing: BodyPose, rig: AnimatedAgentRig, ground: THREE.Vector3): void {
  standUp(agent, standing, readDeskSeatPose(rig), ground);
}

export function standUp(agent: Sitter, standing: BodyPose, chair: DeskSeatPose, ground: THREE.Vector3): void {
  const groundYaw = Math.atan2(ground.x - chair.position.x, ground.z - chair.position.z);
  agent.boarding = { phase: "standingUp", chair, standing, ground, groundYaw, progress: 0 };
}

export function takeChair(agent: Sitter, rig: AnimatedAgentRig): void {
  sitDown(agent, readDeskSeatPose(rig));
}

export function sitDown(agent: Sitter, chair: DeskSeatPose): void {
  agent.boarding = {
    phase: "sittingDown",
    chair,
    standing: readBodyPose(agent.mesh),
    ground: agent.mesh.position.clone(),
    groundYaw: agent.yaw,
    progress: 0,
  };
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

function getVehicleSeatPose(agent: Passenger, vehicle: THREE.Group): VehicleSeatPose {
  return {
    position: vehicle.localToWorld(new THREE.Vector3(agent.seat.x, getSeatedY(agent), agent.seat.z)),
    yaw: vehicle.rotation.y,
    hopHeight: agent.ride.vehicle.seatHeight + HOP_HEADROOM,
  };
}

export function moveSeats(vehicle: THREE.Group, { x, z, yaw, pitch }: HiredVehicle): void {
  vehicle.position.set(x, ROAD_Y, z);
  vehicle.rotation.set(pitch, yaw, 0, "YXZ");
  vehicle.updateMatrixWorld();
}

export function sitDown(agent: Passenger, vehicle: THREE.Group): void {
  const { mesh, seat } = agent;
  agent.boarding = { phase: "seated" };
  setPose(agent, SEATED_LEG_PITCH, SEATED_ARM_PITCH);
  vehicle.add(mesh);
  mesh.position.set(seat.x, getSeatedY(agent), seat.z);
  mesh.rotation.y = 0;
  mesh.updateMatrixWorld();
}

function moveBetween(agent: Sitter, seat: SeatPose, { ground, groundYaw }: Hop, eased: number, lift: number): void {
  const { mesh } = agent;
  mesh.position.lerpVectors(ground, seat.position, eased);
  mesh.position.y += lift;
  const turn = Math.atan2(Math.sin(seat.yaw - groundYaw), Math.cos(seat.yaw - groundYaw));
  agent.yaw = groundYaw + turn * eased;
  mesh.rotation.y = agent.yaw;
}

function easeHop(seatShare: number): number {
  return seatShare * seatShare * (3 - 2 * seatShare);
}

function poseVehicleHop(agent: Passenger, seat: VehicleSeatPose, hop: Hop, seatShare: number): void {
  moveBetween(agent, seat, hop, easeHop(seatShare), Math.sin(seatShare * Math.PI) * seat.hopHeight);
  setPose(
    agent,
    SEATED_LEG_PITCH * Math.min(1, seatShare * 1.8),
    seatShare < 0.5
      ? HOP_ARM_PITCH * seatShare * 2
      : HOP_ARM_PITCH + (SEATED_ARM_PITCH - HOP_ARM_PITCH) * (seatShare - 0.5) * 2,
  );
}

export function stepDeskHop(agent: Sitter, dt: number): boolean {
  const { boarding } = agent;
  if (boarding.phase !== "standingUp" && boarding.phase !== "sittingDown") return false;
  boarding.progress = Math.min(1, boarding.progress + dt / HOP_SECONDS);
  const { phase, progress, chair, standing } = boarding;
  const seatShare = phase === "sittingDown" ? progress : 1 - progress;
  const airborne = Math.sin(seatShare * Math.PI);
  moveBetween(agent, chair, boarding, easeHop(seatShare), airborne * DESK_HOP_HEIGHT);
  blendBody(standing, chair.body, easeHop(seatShare));
  agent.leftArm?.rotateX(DESK_HOP_ARM_SWING * airborne);
  agent.rightArm?.rotateX(DESK_HOP_ARM_SWING * airborne);
  return progress === 1;
}

export function stepBoarding(
  agent: Passenger,
  spot: KerbSpot,
  vehicle: THREE.Group | undefined,
  others: readonly Passenger[],
  groundY: number,
  dt: number,
): void {
  const { mesh, boarding } = agent;
  if (boarding.phase === "walking") {
    const turn = Math.atan2(Math.sin(spot.yaw - agent.yaw), Math.cos(spot.yaw - agent.yaw));
    agent.yaw += turn * Math.min(1, dt * 8);
    mesh.rotation.y = agent.yaw;
    poseWalk(agent, groundY, dt);
    if (vehicle && agent.ride.phase === "atKerb" && hasRoomToHop(agent, others)) {
      agent.gait?.release();
      agent.boarding = { phase: "hoppingIn", ground: mesh.position.clone(), groundYaw: agent.yaw, progress: 0 };
    }
  } else if (boarding.phase === "hoppingIn" && vehicle) {
    boarding.progress = Math.min(1, boarding.progress + dt / HOP_SECONDS);
    poseVehicleHop(agent, getVehicleSeatPose(agent, vehicle), boarding, boarding.progress);
    if (boarding.progress === 1) sitDown(agent, vehicle);
  }
}

export function stepAlighting(
  agent: Passenger,
  landing: THREE.Vector3,
  vehicle: THREE.Group,
  others: readonly Passenger[],
  dt: number,
): void {
  const { mesh, boarding } = agent;
  if (boarding.phase === "seated") {
    if (mesh.parent !== vehicle) sitDown(agent, vehicle);
    if (agent.ride.phase !== "atKerb" || !hasRoomToHop(agent, others)) return;
    vehicle.parent!.add(mesh);
    const hop = { phase: "hoppingOut", ground: landing, groundYaw: Math.PI / 2, progress: 0 } as const;
    agent.boarding = hop;
    poseVehicleHop(agent, getVehicleSeatPose(agent, vehicle), hop, 1);
  } else if (boarding.phase === "hoppingOut") {
    boarding.progress = Math.min(1, boarding.progress + dt / HOP_SECONDS);
    poseVehicleHop(agent, getVehicleSeatPose(agent, vehicle), boarding, 1 - boarding.progress);
    if (boarding.progress === 1) agent.boarding = { phase: "walking" };
  }
}
