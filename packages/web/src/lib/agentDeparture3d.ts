import type * as THREE from "three";
import type { SeatPlan } from "@t3-office/protocol";
import {
  CAB_SEATS,
  CAB_SEAT_HEIGHT,
  type CabSeat,
  type DepartureRide,
  type PickupRoad,
  type VehiclePose,
  countRidesAhead,
  createDepartureRide,
  getKerbSpot,
} from "./departureRide.ts";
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

export function getWalkBudgetSec(start: WalkPoint, waypoints: readonly WalkPoint[], speed: number): number {
  let distance = 0;
  let previous = start;
  for (const point of waypoints) {
    distance += Math.hypot(point.x - previous.x, point.z - previous.z);
    previous = point;
  }
  return (distance / speed) * 1.5 + 4;
}

export type BoardingState =
  | { readonly phase: "walking" }
  | { readonly phase: "hopping"; readonly from: THREE.Vector3; readonly fromYaw: number; progress: number }
  | { readonly phase: "seated" };

export interface DepartingAgent extends WalkerLimbs {
  readonly groupId: string;
  readonly zoneId: string;
  readonly mesh: THREE.Group;
  readonly ride: DepartureRide;
  readonly seat: CabSeat;
  boarding: BoardingState;
  waypoints: readonly WalkPoint[];
  walkBudgetSec: number;
  readonly doorWaypointIndex: number;
  waypointIdx: number;
  exitedRoom: boolean;
  delay: number;
  readonly desk: SeatPlan;
  seatedShare: number;
  yaw: number;
  readonly speed: number;
  stuckTime: number;
  readonly bypassSide: 1 | -1;
}

const HOP_SECONDS = 0.62;
const HOP_HEIGHT = 0.75;
const HIP_HEIGHT = 0.3;
const SEATED_LEG_PITCH = -Math.PI / 2 + 0.12;
const SEATED_ARM_PITCH = -0.62;

export function takeCabSeat(
  rides: DepartureRide[],
  party: Set<DepartureRide>,
  slotCount: number,
): { readonly ride: DepartureRide; readonly seat: CabSeat } {
  let ride = [...party].find((candidate) => candidate.seatsTaken < CAB_SEATS.length);
  if (!ride) {
    ride = createDepartureRide(rides, slotCount);
    rides.push(ride);
    party.add(ride);
  }
  const seat = CAB_SEATS[ride.seatsTaken]!;
  ride.seatsTaken += 1;
  return { ride, seat };
}

function setPose(limbs: WalkerLimbs, legPitch: number, armPitch: number): void {
  if (limbs.leftLeg) limbs.leftLeg.rotation.x = legPitch;
  if (limbs.rightLeg) limbs.rightLeg.rotation.x = legPitch;
  if (limbs.leftArm) limbs.leftArm.rotation.x = armPitch;
  if (limbs.rightArm) limbs.rightArm.rotation.x = armPitch;
}

export function getBoardingSpot(
  agent: DepartingAgent,
  road: PickupRoad,
  rides: readonly DepartureRide[],
): VehiclePose {
  return getKerbSpot(road, agent.ride, agent.seat, countRidesAhead(agent.ride, rides));
}

export function stepBoarding(
  agent: DepartingAgent,
  spot: VehiclePose,
  cab: CarRig | null,
  isDoorwayFree: boolean,
  groundY: number,
  dt: number,
): void {
  const { mesh } = agent;
  if (agent.boarding.phase === "walking") {
    const turn = Math.atan2(Math.sin(spot.yaw - agent.yaw), Math.cos(spot.yaw - agent.yaw));
    agent.yaw += turn * Math.min(1, dt * 8);
    mesh.rotation.y = agent.yaw;
    mesh.position.y = groundY;
    stepWalker(agent, dt);
    if (cab && isDoorwayFree && agent.ride.phase === "boarding") {
      agent.gait?.release();
      agent.boarding = { phase: "hopping", from: mesh.position.clone(), fromYaw: agent.yaw, progress: 0 };
    }
    return;
  }
  if (agent.boarding.phase === "hopping" && cab) {
    const hop = agent.boarding;
    hop.progress = Math.min(1, hop.progress + dt / HOP_SECONDS);
    const p = hop.progress;
    const seatY = CAB_SEAT_HEIGHT - HIP_HEIGHT * mesh.scale.y;
    const eased = p * p * (3 - 2 * p);
    const target = cab.group.localToWorld(mesh.position.set(agent.seat.x, seatY, agent.seat.z));
    target.lerpVectors(hop.from, target, eased);
    target.y += Math.sin(p * Math.PI) * HOP_HEIGHT;
    const cabYaw = cab.group.rotation.y;
    const turn = Math.atan2(Math.sin(cabYaw - hop.fromYaw), Math.cos(cabYaw - hop.fromYaw));
    agent.yaw = hop.fromYaw + turn * eased;
    mesh.rotation.y = agent.yaw;
    const tuck = Math.min(1, p * 1.8);
    setPose(agent, SEATED_LEG_PITCH * tuck, p < 0.5 ? -2.4 * p * 2 : -2.4 + (SEATED_ARM_PITCH + 2.4) * (p - 0.5) * 2);
    if (p === 1) {
      agent.boarding = { phase: "seated" };
      cab.group.add(mesh);
      mesh.position.set(agent.seat.x, seatY, agent.seat.z);
      mesh.rotation.y = 0;
      mesh.updateMatrixWorld();
    }
  }
}
