export interface PickupRoad {
  readonly laneX: number;
  readonly bayX: number;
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
}

export interface TrafficCar extends VehiclePose {
  readonly sharesPickupLane: boolean;
}

export type DepartureRidePhase = "queued" | "arriving" | "boarding" | "leaving" | "gone";

export interface DepartureRide {
  readonly slot: number;
  phase: DepartureRidePhase;
  z: number;
  speed: number;
  waited: number;
  seatsTaken: number;
}

export interface CabSeat {
  readonly x: number;
  readonly z: number;
}

export const CAB_SEATS: readonly CabSeat[] = [
  { x: 0.42, z: 0.18 },
  { x: 0.42, z: -0.9 },
  { x: -0.42, z: 0.18 },
  { x: -0.42, z: -0.9 },
];
export const CAB_SEAT_HEIGHT = 0.67;
export const CAB_HALF_LENGTH = 1.99;
export const CAB_HALF_WIDTH = 1.05;
export const PICKUP_SLOT_PITCH = 8.1;
const PICKUP_LANE_CHANGE_LENGTH = 4.1;

export const PICKUP_BAY = { depth: 2.3, taper: 2.6, runOut: 3.4 } as const;

const CAB_AXLE_OFFSET = 1.22;
const CRUISE_SPEED = 23;
const TOWN_SPEED = 9;
const ACCELERATION = 5;
const COMFORT_BRAKING = 5;
const HARD_BRAKING = 14;
const VEHICLE_GAP = 4.4;
const FOLLOW_RANGE = 26;
const LANE_HALF_WIDTH = 1.25;
const JUNCTION_DEPTH = 9.5;
const JUNCTION_REACH_EAST = 9;
const JUNCTION_REACH_WEST = 4.5;
const DEPART_DELAY_SEC = 0.6;
const MAX_YIELD_SEC = 6;
const YIELD_STANDOFF = 0.5;
const YIELD_RELEASED_SPEED = 3;

export function getPickupBayHalfLength(slotCount: number): number {
  return ((slotCount - 1) * PICKUP_SLOT_PITCH) / 2 + CAB_HALF_LENGTH + PICKUP_BAY.runOut;
}

export function layoutPickupSlots(centerZ: number, slotCount: number): number[] {
  return Array.from({ length: slotCount }, (_, i) => centerZ + (i - (slotCount - 1) / 2) * PICKUP_SLOT_PITCH).sort(
    (a, b) => Math.abs(a - centerZ) - Math.abs(b - centerZ),
  );
}

export function approachSpeed(distance: number): number {
  return Math.sqrt(2 * COMFORT_BRAKING * Math.max(0, distance));
}

export function gapAhead(self: VehiclePose, others: Iterable<VehiclePose>): number {
  const forwardX = Math.sin(self.yaw);
  const forwardZ = Math.cos(self.yaw);
  let gap = Infinity;
  for (const other of others) {
    const dx = other.x - self.x;
    const dz = other.z - self.z;
    const ahead = dx * forwardX + dz * forwardZ;
    const lateral = Math.abs(dx * forwardZ - dz * forwardX);
    if (ahead > 0.01 && ahead < FOLLOW_RANGE && lateral < LANE_HALF_WIDTH) {
      gap = Math.min(gap, ahead - VEHICLE_GAP);
    }
  }
  return gap;
}

function easeInOut(progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  return t * t * (3 - 2 * t);
}

function axleX(ride: DepartureRide, road: PickupRoad, axleZ: number): number {
  const slotZ = road.slotZ[ride.slot]!;
  const bayShare =
    ride.phase === "leaving"
      ? 1 - easeInOut((slotZ - CAB_AXLE_OFFSET - axleZ) / PICKUP_LANE_CHANGE_LENGTH)
      : easeInOut((slotZ + CAB_AXLE_OFFSET + PICKUP_LANE_CHANGE_LENGTH - axleZ) / PICKUP_LANE_CHANGE_LENGTH);
  return road.laneX + (road.bayX - road.laneX) * bayShare;
}

export function getRidePose(ride: DepartureRide, road: PickupRoad): VehiclePose {
  const frontX = axleX(ride, road, ride.z - CAB_AXLE_OFFSET);
  const rearX = axleX(ride, road, ride.z + CAB_AXLE_OFFSET);
  return {
    x: (frontX + rearX) / 2,
    z: ride.z,
    yaw: Math.atan2(frontX - rearX, -2 * CAB_AXLE_OFFSET),
  };
}

export function getKerbSpot(road: PickupRoad, ride: DepartureRide, seat: CabSeat, ridesAhead: number): VehiclePose {
  return {
    x: road.kerbX + 0.5 + (seat.x > 0 ? 0 : 0.8) + ridesAhead * 1.7,
    z: road.slotZ[ride.slot]! - seat.z,
    yaw: -Math.PI / 2,
  };
}

function isAtOrBeforeKerb(ride: DepartureRide): boolean {
  return ride.phase === "queued" || ride.phase === "arriving" || ride.phase === "boarding";
}

export function countRidesAhead(ride: DepartureRide, rides: readonly DepartureRide[]): number {
  let ahead = 0;
  for (const other of rides) {
    if (other === ride) return ahead;
    if (other.slot === ride.slot && isAtOrBeforeKerb(other)) ahead += 1;
  }
  return ahead;
}

export function createDepartureRide(rides: readonly DepartureRide[], slotCount: number): DepartureRide {
  const load = Array.from({ length: slotCount }, () => 0);
  for (const ride of rides) {
    if (isAtOrBeforeKerb(ride)) load[ride.slot]! += 1;
  }
  return {
    slot: load.indexOf(Math.min(...load)),
    phase: "queued",
    z: 0,
    speed: 0,
    waited: 0,
    seatsTaken: 0,
  };
}

function isJunctionBusy(road: PickupRoad, minZ: number, maxZ: number, traffic: readonly TrafficCar[]): boolean {
  return traffic.some(
    (car) =>
      car.x > road.laneX - JUNCTION_REACH_WEST &&
      car.x < road.laneX + JUNCTION_REACH_EAST &&
      car.z > minZ &&
      car.z < maxZ,
  );
}

function distanceToYieldLine(ride: DepartureRide, road: PickupRoad, traffic: readonly TrafficCar[]): number {
  const nose = ride.z - CAB_HALF_LENGTH;
  if (ride.phase === "arriving") {
    const line = road.ringSouthZ + 1;
    return nose > line && isJunctionBusy(road, road.ringSouthZ - JUNCTION_DEPTH, road.ringSouthZ + 1, traffic)
      ? nose - line
      : Infinity;
  }
  const line = road.ringNorthZ + JUNCTION_DEPTH;
  return nose > line && isJunctionBusy(road, road.ringNorthZ - 1, line, traffic) ? nose - line : Infinity;
}

function isMergeBlocked(ride: DepartureRide, road: PickupRoad, others: readonly VehiclePose[]): boolean {
  return others.some(
    (other) =>
      Math.abs(other.x - road.laneX) < LANE_HALF_WIDTH &&
      other.z > ride.z - PICKUP_SLOT_PITCH &&
      other.z < ride.z + PICKUP_SLOT_PITCH * 1.6,
  );
}

function driveRide(
  ride: DepartureRide,
  road: PickupRoad,
  traffic: readonly TrafficCar[],
  laneVehicles: readonly VehiclePose[],
  dt: number,
): void {
  const distanceToTown =
    ride.phase === "arriving"
      ? ride.z - (road.ringSouthZ + JUNCTION_DEPTH)
      : ride.z > road.ringNorthZ
        ? 0
        : Infinity;
  const yieldDistance = ride.waited < MAX_YIELD_SEC ? distanceToYieldLine(ride, road, traffic) : Infinity;
  const distanceToStop = ride.phase === "arriving" ? ride.z - road.slotZ[ride.slot]! : Infinity;
  const targetSpeed = Math.min(
    CRUISE_SPEED,
    Math.hypot(TOWN_SPEED, approachSpeed(distanceToTown)),
    approachSpeed(yieldDistance - YIELD_STANDOFF),
    approachSpeed(gapAhead(getRidePose(ride, road), laneVehicles)),
    Math.max(0.4, approachSpeed(distanceToStop)),
  );
  ride.speed += Math.max(-HARD_BRAKING * dt, Math.min(ACCELERATION * dt, targetSpeed - ride.speed));
  if (ride.speed < 0.3) ride.waited += dt;
  else if (ride.speed > YIELD_RELEASED_SPEED) ride.waited = 0;
  ride.z -= Math.min(ride.speed * dt, distanceToStop);
}

export function stepDepartureRides(
  rides: DepartureRide[],
  road: PickupRoad,
  traffic: readonly TrafficCar[],
  hasPendingPassengers: (ride: DepartureRide) => boolean,
  dt: number,
): void {
  for (const ride of rides) {
    if (ride.phase === "queued") {
      const entryBlocked = rides.some(
        (other) => other.phase === "arriving" && other.z > road.entryZ - PICKUP_SLOT_PITCH * 2,
      );
      if (!hasPendingPassengers(ride)) {
        ride.phase = "gone";
      } else if (countRidesAhead(ride, rides) === 0 && !entryBlocked) {
        ride.phase = "arriving";
        ride.z = road.entryZ;
        ride.speed = CRUISE_SPEED;
      }
      continue;
    }

    const otherRides: VehiclePose[] = [];
    for (const other of rides) {
      if (other !== ride && other.phase !== "queued" && other.phase !== "gone") {
        otherRides.push(getRidePose(other, road));
      }
    }
    const laneVehicles = [...traffic.filter((car) => car.sharesPickupLane), ...otherRides];

    if (ride.phase === "boarding") {
      if (hasPendingPassengers(ride)) {
        ride.waited = 0;
        continue;
      }
      ride.waited += dt;
      const mergeBlocked = ride.waited < MAX_YIELD_SEC && isMergeBlocked(ride, road, laneVehicles);
      if (ride.waited >= DEPART_DELAY_SEC && !mergeBlocked) {
        ride.phase = "leaving";
        ride.waited = 0;
      }
      continue;
    }

    driveRide(ride, road, traffic, laneVehicles, dt);
    if (ride.phase === "arriving" && ride.z <= road.slotZ[ride.slot]! + 1e-4) {
      ride.phase = "boarding";
      ride.z = road.slotZ[ride.slot]!;
      ride.speed = 0;
      ride.waited = 0;
    } else if (ride.phase === "leaving" && ride.z <= road.exitZ) {
      ride.phase = "gone";
    }
  }
}
