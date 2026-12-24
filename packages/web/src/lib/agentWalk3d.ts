import { type OfficeNavGrid, findNearestWalkablePoint, findOfficePath } from "@t3-office/protocol";
import type * as THREE from "three";
import { type Gait, createGait, findGaitBody, swingArms } from "./gait3d.ts";
import { toLayoutX, toLayoutY, toWorldX, toWorldZ } from "./office3dBuilder.ts";

export interface WalkerLimbs {
  readonly leftArm: THREE.Object3D | null;
  readonly rightArm: THREE.Object3D | null;
  readonly leftElbow: THREE.Object3D | null;
  readonly rightElbow: THREE.Object3D | null;
  readonly body: THREE.Object3D | null;
  readonly leftLeg: THREE.Object3D | null;
  readonly rightLeg: THREE.Object3D | null;
  readonly leftKnee: THREE.Object3D | null;
  readonly rightKnee: THREE.Object3D | null;
  readonly gait: Gait | null;
}

export function getWalkerLimbs(mesh: THREE.Object3D): WalkerLimbs {
  const find = (name: string) => mesh.getObjectByName(name) ?? null;
  const gaitBody = findGaitBody(mesh);
  return {
    leftArm: find("LeftArmPivot"),
    rightArm: find("RightArmPivot"),
    leftElbow: find("LeftElbowPivot"),
    rightElbow: find("RightElbowPivot"),
    body: find("BodyPivot"),
    leftLeg: find("LeftLegPivot"),
    rightLeg: find("RightLegPivot"),
    leftKnee: find("LeftKneePivot"),
    rightKnee: find("RightKneePivot"),
    gait: gaitBody && createGait(gaitBody),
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
  yaw: number;
  detour: WalkPoint;
}

export interface WalkSurroundings {
  readonly walkers: readonly Walker[];
  readonly people: readonly WalkPoint[];
  isFree(x: number, z: number): boolean;
  stepAside(x: number, z: number): WalkPoint;
}

export const NO_DETOUR: WalkPoint = { x: 0, z: 0 };

const ACCELERATION = 9;
const BRAKING = 7;
const MIN_PACE = 0.5;
const TURN_RATE = 7;
const PERSONAL_SPACE = 1.05;
const ABREAST = 0.05;
const LOOK_AHEAD = 2.4;
const SHARED_HEADING_STEP = Math.PI / 4;
const PATH_HALF_WIDTH = 0.75;
const PERSON_GAP = 0.95;
const PERSON_REACH = 3.6;
const PERSON_FULL_GAP_WITHIN = 1.1;
const DETOUR_ENDS_BEFORE = 1.5;
const DETOUR_SHARE = 0.5;
const LEAP_PACE = 6;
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

function getLead(walker: Walker, other: Walker): number {
  const mean = Math.atan2(
    Math.sin(walker.yaw) + Math.sin(other.yaw),
    Math.cos(walker.yaw) + Math.cos(other.yaw),
  );
  const heading = Math.round(mean / SHARED_HEADING_STEP) * SHARED_HEADING_STEP;
  const { x, z } = walker.mesh.position;
  const from = other.mesh.position;
  return (x - from.x) * Math.sin(heading) + (z - from.z) * Math.cos(heading);
}

function getQueuePace(walker: Walker, others: readonly Walker[]): number {
  let pace = Infinity;
  let goesFirst = false;
  for (const other of others) {
    if (other === walker) goesFirst = true;
    if (other === walker || other.pace === 0 || Math.cos(other.yaw - walker.yaw) < 0.3) continue;
    const ahead = distanceAhead(walker, other);
    if (ahead <= 0 || ahead > LOOK_AHEAD || getLead(other, walker) <= (goesFirst ? ABREAST : -ABREAST)) continue;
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
  const nearby = people
    .map((person) => {
      const dx = person.x - position.x;
      const dz = person.z - position.z;
      return { away: Math.abs(dx * right.z - dz * right.x), aside: dx * right.x + dz * right.z };
    })
    .filter(({ away }) => away < PERSON_REACH);
  const inTheWay = nearby.filter(({ aside }) => Math.abs(aside) < PERSON_GAP);
  if (inTheWay.length === 0) return NO_DETOUR;
  const current = detour.x * right.x + detour.z * right.z;
  const [shift] = nearby
    .flatMap(({ aside }) => [aside - PERSON_GAP, aside + PERSON_GAP])
    .filter(
      (option) =>
        nearby.every(({ aside }) => Math.abs(option - aside) > PERSON_GAP - 0.01) &&
        isFree(position.x + right.x * option, position.z + right.z * option),
    )
    .sort((a, b) => Math.abs(a - current / 2) - Math.abs(b - current / 2));
  if (shift === undefined) return NO_DETOUR;
  const away = Math.min(...inTheWay.map((person) => person.away));
  const closeness = Math.min(1, (PERSON_REACH - away) / (PERSON_REACH - PERSON_FULL_GAP_WITHIN));
  const toGo = Math.hypot(destination.x - position.x, destination.z - position.z);
  const aside = shift * closeness * Math.min(1, toGo / DETOUR_ENDS_BEFORE);
  return { x: right.x * aside, z: right.z * aside };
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
  const { x, z } = walker.detour;
  position.x -= x;
  position.z -= z;
  const [detour, leap] = [getDetour(walker, destination, surroundings), surroundings.stepAside(position.x, position.z)];
  const isLeaping = leap.x !== 0 || leap.z !== 0;
  walker.detour = approach(walker.detour, { x: detour.x + leap.x, z: detour.z + leap.z }, isLeaping ? LEAP_PACE * dt : walker.pace * dt * DETOUR_SHARE);
  const sidestep = Math.hypot(walker.detour.x - x, walker.detour.z - z);
  const hasArrived = followRoute(walker, destination, queuePace, sidestep, dt);
  position.x += walker.detour.x;
  position.z += walker.detour.z;
  return hasArrived;
}

function followRoute(
  walker: Walker,
  destination: WalkPoint,
  queuePace: number,
  sidestep: number,
  dt: number,
): boolean {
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

  let reach = Math.max(0, walker.pace * dt - sidestep);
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

export function poseWalk(walker: Walker, floorY: number, dt: number): boolean {
  const { mesh, gait, body } = walker;
  mesh.position.y += (floorY - mesh.position.y) * Math.min(1, dt * 18);
  if (!gait || !body) return false;
  body.rotation.y = 0;
  const { leftLead, running, landed } = gait.step(dt, true);
  swingArms(walker, leftLead, running);
  return landed;
}
