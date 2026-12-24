import type * as THREE from "three";
import { canStopBefore, type Driver, drive, type Lead } from "../driving.ts";
import { gapAhead, type TrafficCar, type VehiclePose } from "../vehicleRide.ts";
import { type CityPlan, type Lane, ROAD_Y, type RoadGate } from "./cityPlan.ts";
import type { Placement } from "./plan.ts";
import { seeded } from "./random.ts";
import type { Kit } from "./kitMesh.ts";
import { type CarName, CARS, FLEET, TRAM, TRAM_SECTION, TRAM_SPEED, TRAM_TAIL, type Undercarriage } from "./vehicles/catalog.ts";
import { Fleet, LIGHTS, type Ride } from "./vehicles/fleet.ts";

const PHASE_SECONDS = 9;
const CLEAR_SECONDS = 2.2;
const CARS_PER_LANE = 5;
const LEAN_PER_ACCELERATION = 0.006;
const BRAKES_FROM = 0.7;
const HOLDS_BELOW = 0.15;
const COUPLING = 0.16;
const IDLE_SHUDDER = 0.0014;
const IDLE_BEAT = 37;
const GATE_REACH = 7;
const BOLLARD_SINK = 0.95;
const BOLLARD_SPEED = 1.6;

type MovingRide = { -readonly [Key in keyof Ride]: Ride[Key] };

interface Coach {
  readonly ride: MovingRide;
  readonly ahead: number;
  readonly isTurned: boolean;
}

interface Vehicle extends Driver {
  readonly lane: Lane;
  readonly length: number;
  readonly softness: number;
  readonly coaches: readonly Coach[];
  readonly pose: { x: number; z: number; yaw: number; speed: number; readonly halfWidth: number; readonly halfLength: number; readonly sharesPickupLane: boolean };
  at: number;
  lean: number;
}

const parkedRide = (asset: string, wheels: Undercarriage, tint: number): MovingRide => ({
  asset,
  tint,
  wheels,
  x: 0,
  y: ROAD_Y,
  z: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  steer: 0,
  travelled: 0,
  lights: LIGHTS.on,
});

function assembleTram(): Pick<Vehicle, "length" | "softness" | "coaches"> & { readonly speed: number; readonly halfWidth: number } {
  const { length, halfWidth, wheels } = TRAM_SECTION;
  const coaches = [1, -1].map((end): Coach => ({ ride: parkedRide(end > 0 ? TRAM : TRAM_TAIL, wheels, 0xffffff), ahead: end * (length / 2 + COUPLING), isTurned: end < 0 }));
  return { length: (length + COUPLING) * 2, softness: 0.25, coaches, speed: TRAM_SPEED, halfWidth };
}

function assembleCar(name: CarName, rnd: () => number): ReturnType<typeof assembleTram> {
  const { length, halfWidth, speed, softness, wheels, paints } = FLEET[name];
  return { length, softness, speed, halfWidth, coaches: [{ ride: parkedRide(name, wheels, paints[Math.floor(rnd() * paints.length)]!), ahead: 0, isTurned: false }] };
}

interface Gate extends RoadGate {
  readonly firstBollard: number;
  sunk: number;
}

function isApproaching(gate: RoadGate, pose: VehiclePose): boolean {
  const along = gate.axis === "x" ? pose.x : pose.z;
  const across = gate.axis === "x" ? pose.z : pose.x;
  return across > gate.from && across < gate.to && Math.abs(along - gate.at) < pose.halfLength + GATE_REACH;
}

export function isGreen(axis: Lane["axis"], timeSec: number): boolean {
  const cycle = timeSec % (PHASE_SECONDS * 2);
  const isAvenueTurn = cycle < PHASE_SECONDS;
  return isAvenueTurn === (axis === "z") && cycle % PHASE_SECONDS < PHASE_SECONDS - CLEAR_SECONDS;
}

export class Traffic {
  readonly #lanes: readonly (readonly Vehicle[])[];
  readonly #cars: readonly TrafficCar[];
  readonly #gates: readonly Gate[];
  readonly rides: readonly Ride[];
  readonly #parked: readonly Ride[];
  #fleet: Fleet | null = null;
  #clock = 0;

  constructor(plan: CityPlan) {
    const rnd = seeded(515);
    this.#lanes = plan.lanes.map((lane, laneIndex) => {
      const span = Math.abs(lane.to - lane.from);
      return Array.from({ length: CARS_PER_LANE }, (_, i): Vehicle => {
        const { speed, halfWidth, ...vehicle } = lane.axis === "z" && i === 0 ? assembleTram() : assembleCar(CARS[(laneIndex * 4 + i * 2) % CARS.length]!, rnd);
        const at = ((i + 0.2 + rnd() * 0.6) / CARS_PER_LANE) * span;
        const pose = { x: 0, z: 0, yaw: 0, speed, halfWidth, halfLength: vehicle.length / 2, sharesPickupLane: lane.axis === "z" && lane.direction === -1 };
        return { ...vehicle, lane, pose, cruise: speed * (0.9 + rnd() * 0.2), at, speed, alarm: 0, lean: 0 };
      });
    });
    this.#cars = this.#lanes.flatMap((vehicles) => vehicles.map((vehicle) => vehicle.pose));
    this.rides = this.#lanes.flatMap((vehicles) => vehicles.flatMap(({ coaches }) => coaches.map(({ ride }) => ride)));
    this.#parked = plan.parked.map(({ asset, x, y, z, rotY, tint }) => ({ ...parkedRide(asset, FLEET[asset].wheels, tint), x, y, z, yaw: rotY, lights: 0 }));
    let firstBollard = 0;
    this.#gates = plan.gates.map((gate) => {
      const placed = { ...gate, firstBollard, sunk: 0 };
      firstBollard += gate.bollards.length;
      return placed;
    });
  }

  attach(kit: Kit): Fleet {
    this.#fleet = new Fleet(kit, [...this.rides, ...this.#parked], this.#gates.flatMap((gate) => gate.bollards));
    return this.#fleet;
  }

  draw(eye: THREE.Vector3): void {
    this.#fleet?.draw([...this.rides, ...this.#parked], eye);
  }

  get placements(): readonly Placement[] {
    return this.rides.map(({ asset, x, y, z, yaw }) => ({ asset, x, y, z, rotY: yaw, scale: 1 }));
  }

  get cars(): readonly TrafficCar[] {
    return this.#cars;
  }

  step(dt: number, listenerX: number, listenerZ: number, obstacles: readonly VehiclePose[]): number {
    this.#clock += dt;
    let nearest = obstacles.reduce((least, other) => Math.min(least, Math.hypot(other.x - listenerX, other.z - listenerZ)), Infinity);
    for (const vehicles of this.#lanes) {
      for (const vehicle of vehicles) {
        const { lane } = vehicle;
        const span = Math.abs(lane.to - lane.from);
        const nose = vehicle.at + vehicle.length / 2;
        const leads: Lead[] = [];
        for (const other of vehicles) {
          if (other === vehicle) continue;
          const ahead = (other.at - vehicle.at + span) % span;
          leads.push({ room: ahead - (other.length + vehicle.length) / 2, speed: other.speed });
        }
        leads.push({ room: gapAhead(vehicle.pose, obstacles), speed: 0 });
        if (!isGreen(lane.axis, this.#clock)) {
          for (const stop of lane.stops) {
            const ahead = Math.abs(stop - lane.from) - nose;
            if (ahead > 0 && canStopBefore(vehicle.speed, ahead)) leads.push({ room: ahead, speed: 0 });
          }
        }
        const before = vehicle.speed;
        drive(vehicle, leads, dt);
        const braking = dt > 0 ? (before - vehicle.speed) / dt : 0;
        vehicle.lean += (braking * LEAN_PER_ACCELERATION * vehicle.softness - vehicle.lean) * Math.min(1, dt * 7);
        const step = vehicle.speed * dt;
        vehicle.at = (vehicle.at + step) % span;
        const along = lane.from + lane.direction * vehicle.at;
        const x = lane.axis === "x" ? along : lane.fixed;
        const z = lane.axis === "x" ? lane.fixed : along;
        const yaw = lane.axis === "x" ? (lane.direction * Math.PI) / 2 : lane.direction === 1 ? 0 : Math.PI;
        Object.assign(vehicle.pose, { x, z, yaw, speed: vehicle.speed });
        const isHeld = braking > BRAKES_FROM || vehicle.speed < HOLDS_BELOW;
        const isTrain = vehicle.coaches.length > 1;
        for (const { ride, ahead, isTurned } of vehicle.coaches) {
          const facing = isTurned ? -1 : 1;
          Object.assign(ride, {
            x: x + Math.sin(yaw) * ahead,
            z: z + Math.cos(yaw) * ahead,
            yaw: isTurned ? yaw + Math.PI : yaw,
            pitch: vehicle.lean * facing,
            roll: vehicle.speed < HOLDS_BELOW ? Math.sin(this.#clock * IDLE_BEAT + vehicle.at) * IDLE_SHUDDER * vehicle.softness : 0,
            travelled: ride.travelled + step * facing,
            lights: isTurned ? LIGHTS.brake : LIGHTS.on + (isHeld && !isTrain ? LIGHTS.brake : 0),
          });
        }
        nearest = Math.min(nearest, Math.hypot(x - listenerX, z - listenerZ));
      }
    }
    this.#moveGates(dt, obstacles);
    return nearest;
  }

  #moveGates(dt: number, obstacles: readonly VehiclePose[]): void {
    const fleet = this.#fleet;
    if (!fleet) return;
    for (const gate of this.#gates) {
      const isOpen = this.#cars.some((car) => isApproaching(gate, car)) || obstacles.some((other) => isApproaching(gate, other));
      const turn = Math.max(-BOLLARD_SPEED * dt, Math.min(BOLLARD_SPEED * dt, (isOpen ? BOLLARD_SINK : 0) - gate.sunk));
      if (turn === 0) continue;
      gate.sunk += turn;
      gate.bollards.forEach((bollard, i) => fleet.moveExtra(gate.firstBollard + i, { ...bollard, y: bollard.y - gate.sunk }));
    }
  }
}
