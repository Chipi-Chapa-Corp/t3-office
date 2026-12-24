import { type OfficeNavGrid, findNearestWalkablePoint, findOfficePath } from "@t3-office/protocol";
import type * as THREE from "three";
import { toLayoutX, toLayoutY, toWorldX, toWorldZ } from "./office3dBuilder.ts";

export interface WalkerLimbs {
  readonly leftArm: THREE.Object3D | null;
  readonly rightArm: THREE.Object3D | null;
  readonly leftLeg: THREE.Object3D | null;
  readonly rightLeg: THREE.Object3D | null;
  readonly leftKnee: THREE.Object3D | null;
  readonly rightKnee: THREE.Object3D | null;
}

export function getWalkerLimbs(mesh: THREE.Object3D): WalkerLimbs {
  const find = (name: string) => mesh.getObjectByName(name) ?? null;
  return {
    leftArm: find("LeftArmPivot"),
    rightArm: find("RightArmPivot"),
    leftLeg: find("LeftLegPivot"),
    rightLeg: find("RightLegPivot"),
    leftKnee: find("LeftKneePivot"),
    rightKnee: find("RightKneePivot"),
  };
}

export interface WalkPoint {
  readonly x: number;
  readonly z: number;
}

export interface Walker extends WalkerLimbs {
  readonly mesh: THREE.Group;
  waypoints: readonly WalkPoint[];
  waypointIdx: number;
  speed: number;
  pace: number;
  stride: number;
  yaw: number;
  detour: WalkPoint;
}

export interface WalkSurroundings {
  readonly walkers: readonly Walker[];
  readonly people: readonly WalkPoint[];
  isFree(x: number, z: number): boolean;
}

export const NO_DETOUR: WalkPoint = { x: 0, z: 0 };

const ACCELERATION = 9;
const BRAKING = 7;
const MIN_PACE = 0.5;
const TURN_RATE = 7;
const PERSONAL_SPACE = 1.05;
const LOOK_AHEAD = 2.4;
const PATH_HALF_WIDTH = 0.75;
const PERSON_GAP = 0.95;
const PERSON_REACH = 3.6;
const PERSON_FULL_GAP_WITHIN = 1.1;
const DETOUR_ENDS_BEFORE = 1.5;
const DETOUR_SPEED = 2.8;
const STRIDE_PER_UNIT = 2.7;
const WALL_CLEARANCE = 7;

export function findWalkRoute(navGrid: OfficeNavGrid, from: WalkPoint, to: WalkPoint): WalkPoint[] {
  const start = findNearestWalkablePoint(navGrid, toLayoutX(from.x), toLayoutY(from.z));
  const route = findOfficePath(navGrid, start, { x: toLayoutX(to.x), y: toLayoutY(to.z) }, WALL_CLEARANCE);
  return [start, ...route].map((point) => ({ x: toWorldX(point.x), z: toWorldZ(point.y) }));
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

function distanceAhead(from: Walker, other: Walker): number {
  const dx = other.mesh.position.x - from.mesh.position.x;
  const dz = other.mesh.position.z - from.mesh.position.z;
  const lateral = Math.abs(dx * Math.cos(from.yaw) - dz * Math.sin(from.yaw));
  return lateral < PATH_HALF_WIDTH ? dx * Math.sin(from.yaw) + dz * Math.cos(from.yaw) : -Infinity;
}

function getQueuePace(walker: Walker, others: readonly Walker[]): number {
  let pace = Infinity;
  for (const other of others) {
    if (other === walker || other.pace === 0 || Math.cos(other.yaw - walker.yaw) < 0.3) continue;
    const ahead = distanceAhead(walker, other);
    if (ahead <= 0 || ahead > LOOK_AHEAD || ahead < distanceAhead(other, walker)) continue;
    pace = Math.min(pace, other.pace + (ahead - PERSONAL_SPACE) * 3);
  }
  return Math.max(MIN_PACE, pace);
}

function getDetour(
  { mesh: { position }, yaw, detour }: Walker,
  destination: WalkPoint,
  { people, isFree }: WalkSurroundings,
): WalkPoint {
  const right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  const current = detour.x * right.x + detour.z * right.z;
  const toGo = Math.hypot(destination.x - position.x, destination.z - position.z);
  let nearest = PERSON_REACH;
  let wanted = NO_DETOUR;
  for (const person of people) {
    const dx = person.x - position.x;
    const dz = person.z - position.z;
    const away = Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw));
    const lateral = dx * right.x + dz * right.z;
    if (away >= nearest || Math.abs(lateral) >= PERSON_GAP) continue;
    nearest = away;
    const closeness = Math.min(1, (PERSON_REACH - away) / (PERSON_REACH - PERSON_FULL_GAP_WITHIN));
    const share = closeness * Math.min(1, toGo / DETOUR_ENDS_BEFORE);
    const preferred = Math.abs(current) > 0.05 ? Math.sign(current) : lateral > 0 ? -1 : 1;
    const side = [preferred, -preferred].find((sign) => {
      const aside = sign * PERSON_GAP + lateral;
      return isFree(position.x + right.x * aside, position.z + right.z * aside);
    });
    const aside = side === undefined ? 0 : (side * PERSON_GAP + lateral) * share;
    wanted = { x: right.x * aside, z: right.z * aside };
  }
  return wanted;
}

function approach(from: WalkPoint, to: WalkPoint, longest: number): WalkPoint {
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  if (distance <= longest) return to;
  const share = longest / distance;
  return { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
}

export function stepWalk(walker: Walker, destination: WalkPoint, surroundings: WalkSurroundings, dt: number): boolean {
  const { position } = walker.mesh;
  const queuePace = getQueuePace(walker, surroundings.walkers);
  position.x -= walker.detour.x;
  position.z -= walker.detour.z;
  const hasArrived = followRoute(walker, destination, queuePace, dt);
  walker.detour = approach(walker.detour, getDetour(walker, destination, surroundings), DETOUR_SPEED * dt);
  position.x += walker.detour.x;
  position.z += walker.detour.z;
  return hasArrived;
}

function followRoute(walker: Walker, destination: WalkPoint, queuePace: number, dt: number): boolean {
  const { position } = walker.mesh;
  const target = walker.waypoints[walker.waypointIdx] ?? destination;
  const isLastLeg = target === destination;
  const distance = Math.hypot(target.x - position.x, target.z - position.z);
  const brakingPace = isLastLeg ? Math.sqrt(2 * BRAKING * distance) : Infinity;
  const wantedPace = Math.max(MIN_PACE, Math.min(walker.speed, brakingPace, queuePace));
  walker.pace += Math.max(-BRAKING * 2 * dt, Math.min(ACCELERATION * dt, wantedPace - walker.pace));

  if (distance > 0.01) {
    const heading = Math.atan2(target.x - position.x, target.z - position.z);
    const turn = Math.atan2(Math.sin(heading - walker.yaw), Math.cos(heading - walker.yaw));
    walker.yaw += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, turn));
    walker.mesh.rotation.y = walker.yaw;
  }

  let reach = walker.pace * dt;
  walker.stride += reach * STRIDE_PER_UNIT;
  for (;;) {
    const next = walker.waypoints[walker.waypointIdx] ?? destination;
    const dx = next.x - position.x;
    const dz = next.z - position.z;
    const left = Math.hypot(dx, dz);
    if (left > reach) {
      position.x += (dx / left) * reach;
      position.z += (dz / left) * reach;
      return false;
    }
    position.x = next.x;
    position.z = next.z;
    reach -= left;
    if (next === destination) {
      walker.pace = 0;
      return true;
    }
    walker.waypointIdx += 1;
  }
}

export function poseWalk(walker: Walker, floorY: number, dt: number): void {
  const effort = Math.min(1, walker.pace / 3);
  const swing = Math.sin(walker.stride) * effort;
  const { position } = walker.mesh;
  position.y += (floorY + Math.abs(swing) * 0.04 - position.y) * Math.min(1, dt * 18);
  if (walker.leftLeg) walker.leftLeg.rotation.x = swing * 0.6;
  if (walker.rightLeg) walker.rightLeg.rotation.x = -swing * 0.6;
  if (walker.leftKnee) walker.leftKnee.rotation.x = Math.max(0, -swing) * 0.45;
  if (walker.rightKnee) walker.rightKnee.rotation.x = Math.max(0, swing) * 0.45;
  if (walker.leftArm) walker.leftArm.rotation.x = -swing * 0.5;
  if (walker.rightArm) walker.rightArm.rotation.x = swing * 0.5;
}
