import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  type DepartingAgent,
  getBoardingSpot,
  getWalkBudgetSec,
  getWalkerLimbs,
  stepBoarding,
  takeCabSeat,
} from "./agentDeparture3d.ts";
import { type DepartureRide, type PickupRoad, getRidePose, layoutPickupSlots } from "./departureRide.ts";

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

function takeSeats(count: number) {
  const rides: DepartureRide[] = [];
  const party = new Set<DepartureRide>();
  const seats = Array.from({ length: count }, () => takeCabSeat(rides, party, road.slotZ.length));
  return { rides, seats };
}

describe("agent boarding", () => {
  it("shares a cab between agents leaving together and never sells one seat twice", () => {
    const { rides, seats } = takeSeats(9);
    expect(rides).toHaveLength(3);
    expect(new Set(rides.map((ride) => ride.slot)).size).toBe(3);
    expect(new Set(seats.map(({ ride, seat }) => `${rides.indexOf(ride)}:${seat.x}:${seat.z}`)).size).toBe(9);
  });

  it("does not put a later departure into a cab that belongs to an earlier one", () => {
    const { rides } = takeSeats(1);
    const { ride } = takeCabSeat(rides, new Set(), road.slotZ.length);
    expect(ride).not.toBe(rides[0]);
    expect(ride.slot).not.toBe(rides[0]!.slot);
  });

  it("waits for the cab, hops in without teleporting and then rides along with it", () => {
    const { rides, seats } = takeSeats(1);
    const { ride, seat } = seats[0]!;
    const mesh = new THREE.Group();
    const agent: DepartingAgent = {
      ...getWalkerLimbs(mesh),
      groupId: "room",
      zoneId: "desk",
      mesh,
      ride,
      seat,
      boarding: { phase: "walking" },
      waypoints: [],
      walkBudgetSec: 0,
      doorWaypointIndex: 0,
      waypointIdx: 0,
      exitedRoom: true,
      delay: 0,
      desk: { x: 0, z: 0, top: 0.5, yaw: 0, standX: 0 },
      seatedShare: 0,
      yaw: 0,
      speed: 3.6,
      stuckTime: 0,
      bypassSide: 1,
    };
    const spot = getBoardingSpot(agent, road, rides);
    mesh.position.set(spot.x, 0, spot.z);
    const cab = { group: new THREE.Group(), wheels: [], beam: new THREE.Mesh(), tailGlow: new THREE.Mesh() };
    const step = () => stepBoarding(agent, spot, cab, true, 0, 1 / 60);

    ride.phase = "arriving";
    for (let i = 0; i < 120; i += 1) step();
    expect(agent.boarding.phase).toBe("walking");

    ride.phase = "boarding";
    ride.z = road.slotZ[ride.slot]!;
    const pose = getRidePose(ride, road);
    cab.group.position.set(pose.x, 0, pose.z);
    cab.group.rotation.y = pose.yaw;
    cab.group.updateMatrixWorld();
    const previous = mesh.getWorldPosition(new THREE.Vector3());
    const current = new THREE.Vector3();
    for (let i = 0; i < 120; i += 1) {
      step();
      cab.group.updateMatrixWorld();
      expect(mesh.getWorldPosition(current).distanceTo(previous)).toBeLessThan(0.15);
      previous.copy(current);
    }
    expect(agent.boarding.phase).toBe("seated");

    cab.group.position.z -= 100;
    cab.group.updateMatrixWorld();
    expect(mesh.getWorldPosition(current).z).toBeCloseTo(previous.z - 100, 5);
  });

  it("gives a long walk proportionally more time before the agent stops minding obstacles", () => {
    const start = { x: 0, z: 0 };
    const walk = (length: number) => getWalkBudgetSec(start, [{ x: length, z: 0 }], 3.6);
    expect(walk(200)).toBeGreaterThan(200 / 3.6);
    expect(walk(200)).toBeGreaterThan(walk(20) * 2);
  });
});
