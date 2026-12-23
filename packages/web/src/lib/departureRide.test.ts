import { describe, expect, it } from "vitest";
import {
  CAB_HALF_LENGTH,
  CAB_HALF_WIDTH,
  CAB_SEATS,
  PICKUP_BAY,
  type DepartureRide,
  type PickupRoad,
  type TrafficCar,
  type VehiclePose,
  createDepartureRide,
  getKerbSpot,
  getPickupBayHalfLength,
  getRidePose,
  layoutPickupSlots,
  stepDepartureRides,
} from "./departureRide.ts";

const DT = 1 / 60;
const road: PickupRoad = {
  laneX: -10.85,
  bayX: -8.45,
  kerbX: -7.1,
  entryZ: 300,
  exitZ: -140,
  ringSouthZ: 123,
  ringNorthZ: 45,
  slotZ: layoutPickupSlots(83, 3),
};

function kerbXAt(z: number): number {
  const intoTaper = Math.abs(z - 83) - getPickupBayHalfLength(road.slotZ.length);
  return road.kerbX - PICKUP_BAY.depth * Math.max(0, Math.min(1, intoTaper / PICKUP_BAY.taper));
}

function corners(pose: VehiclePose, halfWidth: number, halfLength: number) {
  const sin = Math.sin(pose.yaw);
  const cos = Math.cos(pose.yaw);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sz]) => {
    const x = sx! * halfWidth;
    const z = sz! * halfLength;
    return { x: pose.x + x * cos + z * sin, z: pose.z - x * sin + z * cos };
  });
}

function overlaps(a: ReturnType<typeof corners>, b: ReturnType<typeof corners>): boolean {
  return [a, b].every((shape) =>
    [0, 1].every((i) => {
      const axis = { x: shape[i + 1]!.x - shape[i]!.x, z: shape[i + 1]!.z - shape[i]!.z };
      const project = (points: typeof a) => points.map((p) => p.x * axis.x + p.z * axis.z);
      const pa = project(a);
      const pb = project(b);
      return Math.max(...pa) > Math.min(...pb) && Math.max(...pb) > Math.min(...pa);
    }),
  );
}

function runFleet(
  rideCount: number,
  boardingSec: number,
  trafficAt: (timeSec: number) => TrafficCar[] = () => [],
  onStep: (rides: readonly DepartureRide[], timeSec: number) => void = () => {},
): number {
  const rides: DepartureRide[] = [];
  for (let i = 0; i < rideCount; i += 1) rides.push(createDepartureRide(rides, road.slotZ.length));
  const boardedFor = new Map<DepartureRide, number>();
  for (let step = 0; step < 600 / DT; step += 1) {
    const timeSec = step * DT;
    for (const ride of rides) {
      if (ride.phase === "boarding") boardedFor.set(ride, (boardedFor.get(ride) ?? 0) + DT);
    }
    stepDepartureRides(rides, road, trafficAt(timeSec), (ride) => (boardedFor.get(ride) ?? 0) < boardingSec, DT);
    onStep(rides, timeSec);
    if (rides.every((ride) => ride.phase === "gone")) return timeSec;
  }
  throw new Error(`rides never left: ${rides.map((ride) => `${ride.phase}@${ride.z.toFixed(1)}`).join(", ")}`);
}

describe("departure rides", () => {
  it("drives in from beyond the map, stops at the kerb for boarding and leaves beyond the opposite edge", () => {
    const seen: string[] = [];
    let firstZ = 0;
    let lastZ = 0;
    let boardingPose: VehiclePose | null = null;
    runFleet(1, 2, undefined, ([ride]) => {
      if (seen.at(-1) !== ride!.phase) seen.push(ride!.phase);
      if (ride!.phase === "arriving") firstZ ||= ride!.z;
      if (ride!.phase === "boarding") boardingPose = getRidePose(ride!, road);
      if (ride!.phase !== "queued") lastZ = ride!.z;
    });
    expect(seen).toEqual(["arriving", "boarding", "leaving", "gone"]);
    expect(firstZ).toBe(road.entryZ);
    expect(lastZ).toBeLessThanOrEqual(road.exitZ);
    expect(boardingPose).toMatchObject({ x: road.bayX });
    expect(Math.abs(boardingPose!.yaw)).toBeCloseTo(Math.PI, 5);
  });

  it("never lets cabs touch each other or cross the kerb while many of them come and go at once", () => {
    let closestToKerb = Infinity;
    runFleet(10, 3, undefined, (rides) => {
      const bodies = rides
        .filter((ride) => ride.phase !== "queued" && ride.phase !== "gone")
        .map((ride) => corners(getRidePose(ride, road), CAB_HALF_WIDTH + 0.08, CAB_HALF_LENGTH + 0.08));
      for (const [i, body] of bodies.entries()) {
        for (const other of bodies.slice(i + 1)) expect(overlaps(body, other)).toBe(false);
        for (const corner of body) closestToKerb = Math.min(closestToKerb, kerbXAt(corner.z) - corner.x);
      }
    });
    expect(closestToKerb).toBeGreaterThan(0);
  });

  it("moves without jumps, so a cab can never blink across the map", () => {
    let previous: VehiclePose | null = null;
    runFleet(1, 1, undefined, ([ride]) => {
      if (ride!.phase === "gone") return;
      const pose = getRidePose(ride!, road);
      if (previous) expect(Math.hypot(pose.x - previous.x, pose.z - previous.z)).toBeLessThan(0.5);
      previous = pose;
    });
  });

  it("stays put until everyone has boarded and still leaves when the passengers changed their mind", () => {
    const ride = createDepartureRide([], road.slotZ.length);
    const rides = [ride];
    const advance = (seconds: number, hasPassengers: boolean) => {
      for (let t = 0; t < seconds; t += DT) stepDepartureRides(rides, road, [], () => hasPassengers, DT);
    };
    advance(90, true);
    expect(ride.phase).toBe("boarding");
    advance(2, false);
    expect(ride.phase).toBe("leaving");

    const cancelled = createDepartureRide([], road.slotZ.length);
    stepDepartureRides([cancelled], road, [], () => false, DT);
    expect(cancelled.phase).toBe("gone");
  });

  it("gives way to crossing traffic but is never held back forever by a car stuck on the junction", () => {
    const stuck: TrafficCar = { x: road.laneX + 4, z: road.ringSouthZ - 3, yaw: -Math.PI / 2, sharesPickupLane: false };
    let stoppedBeforeJunction = false;
    const blockedTime = runFleet(1, 1, () => [stuck], ([ride]) => {
      if (ride!.phase === "arriving" && ride!.speed < 0.1 && ride!.z - CAB_HALF_LENGTH > road.ringSouthZ) {
        stoppedBeforeJunction = true;
      }
    });
    expect(stoppedBeforeJunction).toBe(true);
    expect(blockedTime).toBeLessThan(runFleet(1, 1) + 15);
  });

  it("follows a slower car in its lane without hitting it", () => {
    const leaderAt = (timeSec: number): TrafficCar => ({
      x: road.laneX,
      z: 118 - timeSec * 3,
      yaw: Math.PI,
      sharesPickupLane: true,
    });
    runFleet(1, 1, (timeSec) => [leaderAt(timeSec)], ([ride], timeSec) => {
      const cab = corners(getRidePose(ride!, road), CAB_HALF_WIDTH, CAB_HALF_LENGTH);
      if (ride!.phase !== "queued") expect(overlaps(cab, corners(leaderAt(timeSec), 0.64, 1.38))).toBe(false);
    });
  });

  it("gives every passenger of a waiting crowd their own place on the pavement", () => {
    const ride = createDepartureRide([], road.slotZ.length);
    const spots = [0, 1, 2].flatMap((ridesAhead) =>
      CAB_SEATS.map((seat) => getKerbSpot(road, ride, seat, ridesAhead)),
    );
    for (const [i, spot] of spots.entries()) {
      expect(spot.x).toBeGreaterThan(road.kerbX);
      for (const other of spots.slice(i + 1)) {
        expect(Math.hypot(spot.x - other.x, spot.z - other.z)).toBeGreaterThan(0.75);
      }
    }
  });
});
