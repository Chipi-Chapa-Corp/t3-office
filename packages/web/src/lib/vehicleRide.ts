import { HIRED, type HiredName, LEAN_PER_ACCELERATION } from "./world/vehicles/catalog.ts";

export interface PickupRoad {
  readonly laneX: number;
  readonly kerbX: number;
  readonly entryZ: number;
  readonly exitZ: number;
  readonly ringSouthZ: number;
  readonly ringNorthZ: number;
  readonly slotZ: readonly number[];
}

export interface VehiclePose {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly halfLength: number;
}

export interface RoadUser extends VehiclePose {
  readonly sharesPickupLane: boolean;
}

export interface TrafficCar extends RoadUser {
  readonly speed: number;
  readonly halfWidth: number;
}

export interface VehicleSeat {
  readonly x: number;
  readonly z: number;
}

export interface VehicleSpec {
  readonly model: HiredName;
  readonly halfLength: number;
  readonly halfWidth: number;
  readonly trackOffset: number;
  readonly seatHeight: number;
  readonly seats: readonly VehicleSeat[];
  readonly fillsBay: boolean;
}

export type VehicleRidePhase = "queued" | "arriving" | "atKerb" | "leaving" | "gone";

export interface VehicleRide {
  readonly vehicle: VehicleSpec;
  readonly slot: number;
  phase: VehicleRidePhase;
  z: number;
  speed: number;
  braking: number;
  waited: number;
}

export interface HiredVehicle extends VehiclePose {
  readonly model: HiredName;
  readonly halfWidth: number;
  readonly speed: number;
  readonly braking: number;
  readonly pitch: number;
  readonly steer: number;
  readonly travelled: number;
  readonly signal: "left" | "right" | null;
}

const seatGrid = (columns: readonly number[], rows: readonly number[]): VehicleSeat[] =>
  columns.flatMap((x) => rows.map((z) => ({ x, z })));

export const CAB: VehicleSpec = {
  model: "robot_cab",
  halfLength: HIRED.robot_cab.length / 2,
  halfWidth: HIRED.robot_cab.halfWidth,
  trackOffset: HIRED.robot_cab.wheels.front.at,
  seatHeight: 0.67,
  seats: seatGrid([0.42, -0.42], [0.18, -0.9]),
  fillsBay: false,
};

export const BUS: VehicleSpec = {
  model: "robot_bus",
  halfLength: HIRED.robot_bus.length / 2,
  halfWidth: HIRED.robot_bus.halfWidth,
  trackOffset: 3.3,
  seatHeight: 1.03,
  seats: seatGrid([0.7, 0, -0.7], [2.01, 1.03, 0.05, -0.93, -1.91, -2.89]),
  fillsBay: true,
};

export const PICKUP_SLOT_PITCH = 8.1;
export const PICKUP_BAY = { depth: 2.3, taper: 2.6, runOut: 3.4 } as const;

const LANE_CHANGE_LENGTH = 4.1;
const KERB_GAP = 0.3;
const CRUISE_SPEED = 23;
const TOWN_SPEED = 13;
const ACCELERATION = 5;
const COMFORT_BRAKING = 5;
const HARD_BRAKING = 14;
const BUMPER_GAP = 0.9;
const FOLLOW_RANGE = 28;
const LANE_HALF_WIDTH = 1.25;
const JUNCTION_DEPTH = 9.5;
const JUNCTION_REACH_EAST = 9;
const JUNCTION_REACH_WEST = 4.5;
const DISPATCH_DELAY_SEC = 0.5;
const DEPART_DELAY_SEC = 0.6;
const MAX_YIELD_SEC = 6;
const YIELD_STANDOFF = 0.5;
const YIELD_RELEASED_SPEED = 3;
const ENTRY_CLEARANCE = 3.5;
const MIN_APPROACH = 24;
const MAX_CABS_PER_PARTY = 2;
const SPRING = 7;
const SIGNAL_DISTANCE = 26;
const STEER_REACH = 0.15;

export function planVehicles(passengerCount: number): VehicleSpec[] {
  const vehicles: VehicleSpec[] = [];
  let waiting = passengerCount;
  while (waiting > CAB.seats.length * MAX_CABS_PER_PARTY) {
    vehicles.push(BUS);
    waiting -= BUS.seats.length;
  }
  while (waiting > 0) {
    vehicles.push(CAB);
    waiting -= CAB.seats.length;
  }
  return vehicles;
}

export function getPickupBayHalfLength(slotCount: number): number {
  const cabRow = ((slotCount - 1) * PICKUP_SLOT_PITCH) / 2 + CAB.halfLength;
  return Math.max(cabRow, BUS.halfLength) + PICKUP_BAY.runOut;
}

export function layoutPickupSlots(centerZ: number, slotCount: number): number[] {
  return Array.from({ length: slotCount }, (_, i) => centerZ + (i - (slotCount - 1) / 2) * PICKUP_SLOT_PITCH).sort(
    (a, b) => Math.abs(a - centerZ) - Math.abs(b - centerZ),
  );
}

export function findHiddenEntryZ(road: PickupRoad, isVisible: (x: number, z: number) => boolean): number {
  for (let z = Math.max(...road.slotZ) + MIN_APPROACH; z < road.entryZ; z += 4) {
    if (!isVisible(road.laneX, z)) return z;
  }
  return road.entryZ;
}

export function approachSpeed(distance: number): number {
  return Math.sqrt(2 * COMFORT_BRAKING * Math.max(0, distance));
}

function easeInOut(progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  return t * t * (3 - 2 * t);
}

function trackX(ride: VehicleRide, road: PickupRoad, trackZ: number): number {
  const slotZ = road.slotZ[ride.slot]!;
  const { trackOffset, halfWidth } = ride.vehicle;
  const bayShare =
    ride.phase === "leaving"
      ? 1 - easeInOut((slotZ - trackOffset - trackZ) / LANE_CHANGE_LENGTH)
      : easeInOut((slotZ + trackOffset + LANE_CHANGE_LENGTH - trackZ) / LANE_CHANGE_LENGTH);
  return road.laneX + (road.kerbX - KERB_GAP - halfWidth - road.laneX) * bayShare;
}

function gapAhead(ride: VehicleRide, road: PickupRoad, others: readonly VehiclePose[]): number {
  const gaps = others
    .filter(({ x, z }) => z < ride.z && z > ride.z - FOLLOW_RANGE && Math.abs(x - trackX(ride, road, z)) < LANE_HALF_WIDTH)
    .map(({ z, halfLength }) => ride.z - z - ride.vehicle.halfLength - halfLength - BUMPER_GAP);
  return Math.min(Infinity, ...gaps);
}

export function getRidePose(ride: VehicleRide, road: PickupRoad): VehiclePose {
  const { trackOffset, halfLength } = ride.vehicle;
  const frontX = trackX(ride, road, ride.z - trackOffset);
  const rearX = trackX(ride, road, ride.z + trackOffset);
  return {
    x: (frontX + rearX) / 2,
    z: ride.z,
    yaw: Math.atan2(frontX - rearX, -2 * trackOffset),
    halfLength,
  };
}

function headingShift(ride: VehicleRide, road: PickupRoad, fromZ: number, toZ: number): number {
  return Math.atan((trackX(ride, road, toZ) - trackX(ride, road, fromZ)) / (fromZ - toZ));
}

function turnSignal(ride: VehicleRide, road: PickupRoad): HiredVehicle["signal"] {
  const distance = ride.z - road.slotZ[ride.slot]!;
  if (ride.phase === "arriving") return distance < SIGNAL_DISTANCE ? "right" : null;
  const isPullingOut = ride.phase === "atKerb" ? ride.waited > 0 : -distance < ride.vehicle.trackOffset + LANE_CHANGE_LENGTH;
  return isPullingOut ? "left" : null;
}

export function describeRide(ride: VehicleRide, road: PickupRoad): HiredVehicle {
  const { model, halfWidth, trackOffset } = ride.vehicle;
  const [front, rear] = [ride.z - trackOffset, ride.z + trackOffset];
  return {
    ...getRidePose(ride, road),
    model,
    halfWidth,
    speed: ride.speed,
    braking: ride.braking,
    pitch: ride.braking * LEAN_PER_ACCELERATION * HIRED[model].softness,
    steer: headingShift(ride, road, rear, front) - headingShift(ride, road, front + STEER_REACH, front - STEER_REACH),
    travelled: -ride.z,
    signal: turnSignal(ride, road),
  };
}

export interface KerbSpot {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export function getKerbSpot(
  road: PickupRoad,
  ride: VehicleRide,
  seat: VehicleSeat,
  ridesAhead: number,
): KerbSpot {
  const columns = [...new Set(ride.vehicle.seats.map(({ x }) => x))];
  return {
    x: road.kerbX + 0.5 + columns.indexOf(seat.x) * 0.8 + ridesAhead * (columns.length * 0.8 + 0.1),
    z: road.slotZ[ride.slot]! - seat.z,
    yaw: -Math.PI / 2,
  };
}

function isAtOrBeforeKerb(ride: VehicleRide): boolean {
  return ride.phase === "queued" || ride.phase === "arriving" || ride.phase === "atKerb";
}

export function countRidesAhead(ride: VehicleRide, rides: readonly VehicleRide[]): number {
  let ahead = 0;
  for (const other of rides) {
    if (other === ride) return ahead;
    const sharesKerb = other.slot === ride.slot || other.vehicle.fillsBay || ride.vehicle.fillsBay;
    if (sharesKerb && isAtOrBeforeKerb(other)) ahead += 1;
  }
  return ahead;
}

export function createVehicleRide(
  vehicle: VehicleSpec,
  rides: readonly VehicleRide[],
  slotCount: number,
): VehicleRide {
  const load = Array.from({ length: slotCount }, () => 0);
  for (const ride of rides) {
    if (isAtOrBeforeKerb(ride)) load[ride.slot]! += 1;
  }
  return {
    vehicle,
    slot: vehicle.fillsBay ? 0 : load.indexOf(Math.min(...load)),
    phase: "queued",
    z: 0,
    speed: 0,
    braking: 0,
    waited: 0,
  };
}

function isJunctionBusy(road: PickupRoad, minZ: number, maxZ: number, traffic: readonly RoadUser[]): boolean {
  return traffic.some(
    (car) =>
      car.x > road.laneX - JUNCTION_REACH_WEST &&
      car.x < road.laneX + JUNCTION_REACH_EAST &&
      car.z > minZ &&
      car.z < maxZ,
  );
}

function distanceToYieldLine(ride: VehicleRide, road: PickupRoad, traffic: readonly RoadUser[]): number {
  const nose = ride.z - ride.vehicle.halfLength;
  if (ride.phase === "arriving") {
    const line = road.ringSouthZ + 1;
    return nose > line && isJunctionBusy(road, road.ringSouthZ - JUNCTION_DEPTH, road.ringSouthZ + 1, traffic)
      ? nose - line
      : Infinity;
  }
  const line = road.ringNorthZ + JUNCTION_DEPTH;
  return nose > line && isJunctionBusy(road, road.ringNorthZ - 1, line, traffic) ? nose - line : Infinity;
}

function isMergeBlocked(ride: VehicleRide, road: PickupRoad, others: readonly VehiclePose[]): boolean {
  return others.some(
    (other) =>
      Math.abs(other.x - road.laneX) < LANE_HALF_WIDTH &&
      other.z > ride.z - ride.vehicle.halfLength - other.halfLength - 4 &&
      other.z < ride.z + ride.vehicle.halfLength + other.halfLength + 9,
  );
}

function getSpeedLimit(ride: VehicleRide, road: PickupRoad): number {
  if (ride.phase === "leaving") return ride.z > road.ringNorthZ ? TOWN_SPEED : CRUISE_SPEED;
  const distanceToTown = ride.z - (road.ringSouthZ + JUNCTION_DEPTH);
  const distanceToStop = ride.z - road.slotZ[ride.slot]!;
  return Math.min(
    CRUISE_SPEED,
    Math.hypot(TOWN_SPEED, approachSpeed(distanceToTown)),
    Math.max(0.4, approachSpeed(distanceToStop)),
  );
}

function driveRide(
  ride: VehicleRide,
  road: PickupRoad,
  traffic: readonly RoadUser[],
  laneVehicles: readonly VehiclePose[],
  dt: number,
): void {
  const yieldDistance = ride.waited < MAX_YIELD_SEC ? distanceToYieldLine(ride, road, traffic) : Infinity;
  const distanceToStop = ride.phase === "arriving" ? ride.z - road.slotZ[ride.slot]! : Infinity;
  const targetSpeed = Math.min(
    getSpeedLimit(ride, road),
    approachSpeed(yieldDistance - YIELD_STANDOFF),
    approachSpeed(gapAhead(ride, road, laneVehicles)),
  );
  ride.speed += Math.max(-HARD_BRAKING * dt, Math.min(ACCELERATION * dt, targetSpeed - ride.speed));
  if (ride.speed < 0.3) ride.waited += dt;
  else if (ride.speed > YIELD_RELEASED_SPEED) ride.waited = 0;
  ride.z -= Math.min(ride.speed * dt, distanceToStop);
}

const isOnRoad = ({ phase }: VehicleRide): boolean => phase !== "queued" && phase !== "gone";

function getPosesOnRoad(rides: readonly VehicleRide[], road: PickupRoad): VehiclePose[] {
  return rides.filter(isOnRoad).map((ride) => getRidePose(ride, road));
}

export interface RideSurroundings {
  readonly road: PickupRoad;
  readonly traffic: readonly RoadUser[];
  hasPendingPassengers(ride: VehicleRide): boolean;
  findEntryZ(): number;
}

function dispatch(ride: VehicleRide, rides: readonly VehicleRide[], surroundings: RideSurroundings, dt: number): void {
  const { road, traffic } = surroundings;
  if (!surroundings.hasPendingPassengers(ride)) {
    ride.phase = "gone";
    return;
  }
  const { model } = ride.vehicle;
  const areAllOut = rides.filter((other) => isOnRoad(other) && other.vehicle.model === model).length >= HIRED[model].count;
  if (areAllOut || countRidesAhead(ride, rides) > 0) return;
  ride.waited += dt;
  if (ride.waited < DISPATCH_DELAY_SEC) return;
  const entryZ = surroundings.findEntryZ();
  const others = [...traffic, ...getPosesOnRoad(rides, road)];
  const isEntryBlocked = others.some(
    (other) =>
      Math.hypot(other.x - road.laneX, other.z - entryZ) <
      ride.vehicle.halfLength + other.halfLength + ENTRY_CLEARANCE,
  );
  if (isEntryBlocked) return;
  ride.waited = 0;
  ride.phase = "arriving";
  ride.z = entryZ;
  ride.speed = Math.min(
    getSpeedLimit(ride, road),
    approachSpeed(gapAhead(ride, road, others)),
  );
}

function travel(ride: VehicleRide, rides: readonly VehicleRide[], surroundings: RideSurroundings, dt: number): void {
  const { road, traffic } = surroundings;
  const laneVehicles = [
    ...traffic.filter((car) => car.sharesPickupLane),
    ...getPosesOnRoad(rides.filter((other) => other !== ride), road),
  ];

  if (ride.phase === "atKerb") {
    if (surroundings.hasPendingPassengers(ride)) {
      ride.waited = 0;
      return;
    }
    ride.waited += dt;
    const mergeBlocked = ride.waited < MAX_YIELD_SEC && isMergeBlocked(ride, road, laneVehicles);
    if (ride.waited >= DEPART_DELAY_SEC && !mergeBlocked) {
      ride.phase = "leaving";
      ride.waited = 0;
    }
    return;
  }

  driveRide(ride, road, traffic, laneVehicles, dt);
  if (ride.phase === "arriving" && ride.z <= road.slotZ[ride.slot]! + 1e-4) {
    ride.phase = "atKerb";
    ride.z = road.slotZ[ride.slot]!;
    ride.speed = 0;
    ride.waited = 0;
  } else if (ride.phase === "leaving" && ride.z <= road.exitZ) {
    ride.phase = "gone";
  }
}

export function stepVehicleRides(rides: VehicleRide[], surroundings: RideSurroundings, dt: number): void {
  for (const ride of rides) {
    if (ride.phase === "queued") {
      dispatch(ride, rides, surroundings, dt);
      continue;
    }
    const { speed } = ride;
    travel(ride, rides, surroundings, dt);
    ride.braking += SPRING * (speed - ride.speed - ride.braking * dt);
  }
}
