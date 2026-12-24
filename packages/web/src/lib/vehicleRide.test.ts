import { describe, expect, it } from "vitest";
import { HIRED } from "./world/vehicles/catalog.ts";
import {
  BUS,
  CAB,
  PICKUP_BAY,
  type VehicleRide,
  type PickupRoad,
  type RoadUser,
  type VehiclePose,
  type VehicleSpec,
  createVehicleRide,
  describeRide,
  findHiddenEntryZ,
  getKerbSpot,
  getPickupBayHalfLength,
  getRidePose,
  layoutPickupSlots,
  planVehicles,
  stepVehicleRides,
} from "./vehicleRide.ts";

const DT = 1 / 60;
const road: PickupRoad = {
  laneX: -10.85,
  kerbX: -7.1,
  entryZ: 300,
  exitZ: -140,
  ringSouthZ: 123,
  ringNorthZ: 45,
  slotZ: layoutPickupSlots(83, 3),
};

const tinyRoad: PickupRoad = { ...road, slotZ: layoutPickupSlots(83, 1) };

function kerbXAt(road: PickupRoad, z: number): number {
  const intoTaper = Math.abs(z - 83) - getPickupBayHalfLength(road.slotZ.length);
  return road.kerbX - PICKUP_BAY.depth * Math.max(0, Math.min(1, intoTaper / PICKUP_BAY.taper));
}

function corners(pose: VehiclePose, halfWidth: number, margin = 0) {
  const sin = Math.sin(pose.yaw);
  const cos = Math.cos(pose.yaw);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sz]) => {
    const x = sx! * (halfWidth + margin);
    const z = sz! * (pose.halfLength + margin);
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

function step(
  rides: VehicleRide[],
  hasPendingPassengers: (ride: VehicleRide) => boolean,
  traffic: readonly RoadUser[] = [],
  on: PickupRoad = road,
): void {
  stepVehicleRides(rides, { road: on, traffic, hasPendingPassengers, findEntryZ: () => road.entryZ }, DT);
}

function runFleet(
  vehicles: readonly VehicleSpec[],
  boardingSec: number,
  trafficAt: (timeSec: number) => RoadUser[] = () => [],
  onStep: (rides: readonly VehicleRide[], timeSec: number) => void = () => {},
  on: PickupRoad = road,
): number {
  const rides: VehicleRide[] = [];
  for (const vehicle of vehicles) rides.push(createVehicleRide(vehicle, rides, on.slotZ.length));
  const boardedFor = new Map<VehicleRide, number>();
  for (let tick = 0; tick < 600 / DT; tick += 1) {
    const timeSec = tick * DT;
    for (const ride of rides) {
      if (ride.phase === "atKerb") boardedFor.set(ride, (boardedFor.get(ride) ?? 0) + DT);
    }
    step(rides, (ride) => (boardedFor.get(ride) ?? 0) < boardingSec, trafficAt(timeSec), on);
    onStep(rides, timeSec);
    if (rides.every((ride) => ride.phase === "gone")) return timeSec;
  }
  throw new Error(`rides never left: ${rides.map((ride) => `${ride.phase}@${ride.z.toFixed(1)}`).join(", ")}`);
}

describe("vehicle rides", () => {
  it("drives in from beyond the map, stops at the kerb for boarding and leaves beyond the opposite edge", () => {
    const seen: string[] = [];
    let firstZ = 0;
    let lastZ = 0;
    let kerbPose: VehiclePose | null = null;
    runFleet([CAB], 2, undefined, ([ride]) => {
      if (seen.at(-1) !== ride!.phase) seen.push(ride!.phase);
      if (ride!.phase === "arriving") firstZ ||= ride!.z;
      if (ride!.phase === "atKerb") kerbPose = getRidePose(ride!, road);
      if (ride!.phase !== "queued") lastZ = ride!.z;
    });
    expect(seen).toEqual(["queued", "arriving", "atKerb", "leaving", "gone"]);
    expect(firstZ).toBe(road.entryZ);
    expect(lastZ).toBeLessThanOrEqual(road.exitZ);
    expect(road.kerbX - kerbPose!.x - CAB.halfWidth).toBeCloseTo(0.3, 5);
    expect(Math.abs(kerbPose!.yaw)).toBeCloseTo(Math.PI, 5);
  });

  it.each([
    ["cabs", road, Array.from({ length: 10 }, () => CAB)],
    ["buses among cabs", road, [CAB, BUS, CAB, CAB, BUS, BUS, CAB]],
    ["vehicles of a tiny office", tinyRoad, [CAB, BUS, BUS, CAB, CAB]],
  ])("never lets %s touch each other or cross the kerb while many come and go at once", (_, on, vehicles) => {
    let closestToKerb = Infinity;
    runFleet(vehicles, 3, undefined, (rides) => {
      const bodies = rides
        .filter((ride) => ride.phase !== "queued" && ride.phase !== "gone")
        .map((ride) => corners(getRidePose(ride, on), ride.vehicle.halfWidth, 0.08));
      for (const [i, body] of bodies.entries()) {
        for (const other of bodies.slice(i + 1)) expect(overlaps(body, other)).toBe(false);
        for (const corner of body) closestToKerb = Math.min(closestToKerb, kerbXAt(on, corner.z) - corner.x);
      }
    }, on);
    expect(closestToKerb).toBeGreaterThan(0);
  });

  it("moves without jumps, so a cab can never blink across the map", () => {
    let previous: VehiclePose | null = null;
    runFleet([CAB], 1, undefined, ([ride]) => {
      if (ride!.phase === "queued" || ride!.phase === "gone") return;
      const pose = getRidePose(ride!, road);
      if (previous) expect(Math.hypot(pose.x - previous.x, pose.z - previous.z)).toBeLessThan(0.5);
      previous = pose;
    });
  });

  it.each([CAB, BUS])("lets the $model signal, steer and dive like a car while it pulls in and out", (vehicle) => {
    const seen = { arriving: new Set<string | null>(), leaving: new Set<string | null>() };
    let [dive, last] = [0, null as ReturnType<typeof describeRide> | null];
    runFleet([vehicle], 1, undefined, ([ride]) => {
      if (ride!.phase === "queued" || ride!.phase === "gone") return;
      const now = describeRide(ride!, road);
      if (ride!.phase !== "atKerb") seen[ride!.phase].add(now.signal);
      dive = Math.max(dive, now.pitch);
      if (last && now.travelled > last.travelled) {
        const [from, to] = [last, now].map(({ x, z, yaw }) => ({ x: x + Math.sin(yaw) * vehicle.trackOffset, z: z + Math.cos(yaw) * vehicle.trackOffset }));
        const rolls = Math.atan2(to!.x - from!.x, to!.z - from!.z) - (now.yaw + now.steer);
        expect(Math.cos(rolls)).toBeGreaterThan(0.98);
        expect(now.travelled - last.travelled).toBeCloseTo(last.z - now.z, 6);
      }
      expect(Math.abs(now.steer)).toBeLessThan(0.7);
      last = now;
    });
    expect(seen).toEqual({ arriving: new Set([null, "right"]), leaving: new Set(["left", null]) });
    expect(dive).toBeGreaterThan(0.02);
    expect(dive).toBeLessThan(0.15);
  });

  it("never sends more vehicles than the garage has, the others wait for one to come back", () => {
    const long: PickupRoad = { ...road, entryZ: 900, slotZ: layoutPickupSlots(83, 14) };
    let most = 0;
    runFleet(Array.from({ length: 14 }, () => CAB), 20, undefined, (rides) => {
      most = Math.max(most, rides.filter(({ phase }) => phase !== "queued" && phase !== "gone").length);
    }, long);
    expect(most).toBe(HIRED.robot_cab.count);
  });

  it("stays put until everyone has boarded and still leaves when the passengers changed their mind", () => {
    const ride = createVehicleRide(CAB, [], road.slotZ.length);
    const rides = [ride];
    const advance = (seconds: number, hasPassengers: boolean) => {
      for (let t = 0; t < seconds; t += DT) step(rides, () => hasPassengers);
    };
    advance(90, true);
    expect(ride.phase).toBe("atKerb");
    advance(2, false);
    expect(ride.phase).toBe("leaving");

    const cancelled = createVehicleRide(CAB, [], road.slotZ.length);
    step([cancelled], () => false);
    expect(cancelled.phase).toBe("gone");
  });

  it("gives way to crossing traffic but is never held back forever by a car stuck on the junction", () => {
    const stuck: RoadUser = { x: road.laneX + 4, z: road.ringSouthZ - 3, yaw: -Math.PI / 2, halfLength: 1.38, sharesPickupLane: false };
    let stoppedBeforeJunction = false;
    const blockedTime = runFleet([CAB], 1, () => [stuck], ([ride]) => {
      if (ride!.phase === "arriving" && ride!.speed < 0.1 && ride!.z - CAB.halfLength > road.ringSouthZ) {
        stoppedBeforeJunction = true;
      }
    });
    expect(stoppedBeforeJunction).toBe(true);
    expect(blockedTime).toBeLessThan(runFleet([CAB], 1) + 15);
  });

  it.each([CAB, BUS])("lets the $model pull in right beside the passengers who wait at the kerb, but not over somebody in the bay", (vehicle) => {
    const stopFor = (people: readonly { readonly x: number; readonly z: number }[]) => {
      const ride = createVehicleRide(vehicle, [], road.slotZ.length);
      const walkers = people.map((spot): RoadUser => ({ ...spot, yaw: 0, halfLength: 0.3, sharesPickupLane: true }));
      for (let t = 0; t < 60; t += DT) step([ride], () => true, walkers);
      return ride;
    };
    const waiting = vehicle.seats.map((seat) => getKerbSpot(road, createVehicleRide(vehicle, [], road.slotZ.length), seat, 0));
    expect(stopFor(waiting).phase).toBe("atKerb");
    const inTheBay = { x: road.kerbX - 1.5, z: road.slotZ[0]! };
    const held = stopFor([inTheBay]);
    expect(held.phase).toBe("arriving");
    expect(held.z - vehicle.halfLength).toBeGreaterThan(inTheBay.z + 0.3);
  });

  it("follows a slower car in its lane without hitting it", () => {
    const leaderAt = (timeSec: number): RoadUser => ({
      x: road.laneX,
      z: 118 - timeSec * 3,
      yaw: Math.PI,
      halfLength: 1.38,
      sharesPickupLane: true,
    });
    runFleet([CAB], 1, (timeSec) => [leaderAt(timeSec)], ([ride], timeSec) => {
      const cab = corners(getRidePose(ride!, road), CAB.halfWidth);
      if (ride!.phase !== "queued") expect(overlaps(cab, corners(leaderAt(timeSec), 0.64))).toBe(false);
    });
  });

  it.each([CAB, BUS])("gives every passenger waiting for $model their own place on the pavement", (vehicle) => {
    const ride = createVehicleRide(vehicle, [], road.slotZ.length);
    const spots = [0, 1, 2].flatMap((ridesAhead) =>
      vehicle.seats.map((seat) => getKerbSpot(road, ride, seat, ridesAhead)),
    );
    for (const [i, spot] of spots.entries()) {
      expect(spot.x).toBeGreaterThan(road.kerbX);
      for (const other of spots.slice(i + 1)) {
        expect(Math.hypot(spot.x - other.x, spot.z - other.z)).toBeGreaterThan(0.75);
      }
    }
  });

  it("sends cabs for a few passengers and buses for a crowd, always with a seat for everyone", () => {
    expect(planVehicles(4)).toEqual([CAB]);
    expect(planVehicles(8)).toEqual([CAB, CAB]);
    expect(planVehicles(9)).toEqual([BUS]);
    for (let count = 1; count <= 80; count += 1) {
      const seats = planVehicles(count).reduce((total, vehicle) => total + vehicle.seats.length, 0);
      expect(seats).toBeGreaterThanOrEqual(count);
    }
  });

  it("starts just outside the picture instead of driving from the far edge of the map", () => {
    const hiddenBeyond = (edgeZ: number) => findHiddenEntryZ(road, (_, z) => z < edgeZ);
    expect(hiddenBeyond(150)).toBeGreaterThanOrEqual(150);
    expect(hiddenBeyond(150)).toBeLessThan(155);
    expect(hiddenBeyond(Infinity)).toBe(road.entryZ);
    expect(hiddenBeyond(-Infinity)).toBeGreaterThan(Math.max(...road.slotZ) + BUS.halfLength * 2);
  });
});
