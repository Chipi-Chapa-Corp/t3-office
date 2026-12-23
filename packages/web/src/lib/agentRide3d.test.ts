import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  type Passenger,
  bookSeat,
  getDeskSeatPose,
  getWaitingSpot,
  shareQueuedVehicles,
  stepAlighting,
  stepBoarding,
  stepDeskHop,
} from "./agentRide3d.ts";
import { getWalkerLimbs } from "./agentWalk3d.ts";
import { BUS, CAB, type PickupRoad, type VehicleRide, getRidePose, layoutPickupSlots } from "./vehicleRide.ts";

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

function book(rides: VehicleRide[], count: number, phase: "walking" | "seated"): Passenger[] {
  return Array.from({ length: count }, () => {
    const mesh = new THREE.Group();
    return {
      ...getWalkerLimbs(mesh),
      ...bookSeat(rides, road.slotZ.length),
      mesh,
      boarding: { phase },
      yaw: 0,
      waypoints: [],
      waypointIdx: 0,
      speed: 4,
      pace: 0,
      stride: 0,
    };
  });
}

function parkAtKerb(ride: VehicleRide) {
  ride.phase = "atKerb";
  ride.z = road.slotZ[ride.slot]!;
  const pose = getRidePose(ride, road);
  const vehicle = { group: new THREE.Group(), wheels: [], beam: new THREE.Mesh(), tailGlow: new THREE.Mesh() };
  vehicle.group.position.set(pose.x, 0, pose.z);
  vehicle.group.rotation.y = pose.yaw;
  new THREE.Scene().add(vehicle.group);
  vehicle.group.updateMatrixWorld();
  return vehicle;
}

function trackSteps(agents: readonly Passenger[]) {
  const previous = agents.map(({ mesh }) => mesh.getWorldPosition(new THREE.Vector3()));
  const current = new THREE.Vector3();
  return () => {
    for (const [i, { mesh }] of agents.entries()) {
      mesh.getWorldPosition(current);
      expect(current.distanceTo(previous[i]!)).toBeLessThan(0.2);
      previous[i]!.copy(current);
    }
  };
}

describe("sharing vehicles", () => {
  it.each([
    [1, [CAB]],
    [6, [CAB, CAB]],
    [14, [BUS]],
    [20, [BUS, CAB]],
  ])("puts %i agents that ask one by one into shared vehicles without selling a seat twice", (count, vehicles) => {
    const booked: VehicleRide[] = [];
    const agents = book(booked, count, "walking");
    const rides = shareQueuedVehicles(booked, agents, road.slotZ.length, false);
    expect(rides.map((ride) => ride.vehicle)).toEqual(vehicles);
    expect(new Set(agents.map(({ ride, seat }) => `${rides.indexOf(ride)}:${seat.x}:${seat.z}`)).size).toBe(count);
    for (const { ride, seat } of agents) {
      expect(rides).toContain(ride);
      expect(ride.vehicle.seats).toContain(seat);
    }
  });

  it("never moves passengers out of a vehicle that is already on its way", () => {
    const booked: VehicleRide[] = [];
    const early = book(booked, 2, "walking");
    let rides = shareQueuedVehicles(booked, early, road.slotZ.length, false);
    const { ride } = early[0]!;
    ride.phase = "arriving";
    const late = book(rides, 12, "walking");
    rides = shareQueuedVehicles(rides, [...early, ...late], road.slotZ.length, false);
    expect(early.every((agent) => agent.ride === ride)).toBe(true);
    expect(rides.map(({ vehicle }) => vehicle)).toEqual([CAB, BUS]);
  });

  it("lets newcomers in before vehicles that are still waiting to pick somebody up", () => {
    const booked: VehicleRide[] = [];
    const leavers = book(booked, 1, "walking");
    const queued = shareQueuedVehicles(booked, leavers, road.slotZ.length, false);
    const newcomers = book(queued, 1, "seated");
    const rides = shareQueuedVehicles(queued, newcomers, road.slotZ.length, true);
    expect(rides).toHaveLength(2);
    expect(rides[0]).toBe(newcomers[0]!.ride);
    expect(rides[1]).toBe(leavers[0]!.ride);
  });
});

describe("getting in and out", () => {
  it("waits for the cab, hops in without teleporting and then rides along with it", () => {
    const rides: VehicleRide[] = [];
    const [agent] = book(rides, 1, "walking") as [Passenger];
    const spot = getWaitingSpot(agent, road, rides);
    agent.mesh.position.set(spot.x, 0, spot.z);
    for (let i = 0; i < 120; i += 1) stepBoarding(agent, spot, undefined, [agent], 0, 0, DT);
    expect(agent.boarding.phase).toBe("walking");

    const vehicle = parkAtKerb(agent.ride);
    const expectSmoothStep = trackSteps([agent]);
    for (let i = 0; i < 120; i += 1) {
      stepBoarding(agent, spot, vehicle, [agent], 0, 0, DT);
      expectSmoothStep();
    }
    expect(agent.boarding.phase).toBe("seated");

    const before = agent.mesh.getWorldPosition(new THREE.Vector3());
    vehicle.group.position.z -= 100;
    vehicle.group.updateMatrixWorld();
    expect(agent.mesh.getWorldPosition(new THREE.Vector3()).z).toBeCloseTo(before.z - 100, 5);
  });

  it("empties a full bus onto the pavement within a few seconds, nobody jumping over a seated neighbour", () => {
    const booked: VehicleRide[] = [];
    const agents = book(booked, BUS.seats.length, "seated");
    shareQueuedVehicles(booked, agents, road.slotZ.length, true);
    const { ride } = agents[0]!;
    const vehicle = parkAtKerb(ride);
    const landings = agents.map((agent) => {
      const { x, z } = getWaitingSpot(agent, road, []);
      return new THREE.Vector3(x, 0.1, z);
    });
    const stepAll = () => {
      for (const [i, agent] of agents.entries()) stepAlighting(agent, landings[i]!, vehicle, agents, DT);
    };
    ride.phase = "arriving";
    stepAll();
    expect(agents.every(({ mesh }) => mesh.parent === vehicle.group)).toBe(true);

    ride.phase = "atKerb";
    const expectSmoothStep = trackSteps(agents);
    for (let time = 0; time < 3.5; time += DT) {
      stepAll();
      expectSmoothStep();
      for (const agent of agents.filter(({ boarding }) => boarding.phase === "hoppingOut")) {
        const isBlocked = agents.some(
          ({ seat, boarding }) => boarding.phase === "seated" && seat.z === agent.seat.z && seat.x < agent.seat.x,
        );
        expect(isBlocked).toBe(false);
      }
    }
    for (const [i, { boarding, mesh }] of agents.entries()) {
      expect(boarding.phase).toBe("walking");
      expect(mesh.position.distanceTo(landings[i]!)).toBeLessThan(1e-6);
      expect(mesh.parent).toBe(vehicle.group.parent);
    }
  });

  it("hops off the chair and back onto it without passing through the seat", () => {
    const [agent] = book([], 1, "walking") as [Passenger];
    const desk = getDeskSeatPose(new THREE.Vector3(0, 0.04, 0), Math.PI);
    const ground = new THREE.Vector3(1.2, 0.04, 0.4);
    agent.mesh.position.copy(desk.position);
    const expectSmoothStep = trackSteps([agent]);
    for (const phase of ["standingUp", "sittingDown"] as const) {
      agent.boarding = { phase, ground, groundYaw: 1, progress: 0 };
      let highest = 0;
      while (!stepDeskHop(agent, desk, DT)) {
        expectSmoothStep();
        highest = Math.max(highest, agent.mesh.position.y);
      }
      expect(highest).toBeGreaterThan(0.5);
      expect(agent.mesh.position.distanceTo(phase === "standingUp" ? ground : desk.position)).toBeLessThan(1e-6);
    }
  });
});
