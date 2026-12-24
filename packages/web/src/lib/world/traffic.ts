import { measureHalfWidth } from "@t3-office/protocol";
import { canStopBefore, type Driver, drive, type Lead } from "../driving.ts";
import { gapAhead, type TrafficCar, type VehiclePose } from "../vehicleRide.ts";
import { CAR_PAINTS, type CityPlan, type Lane, ROAD_Y, type RoadGate, VEHICLES } from "./cityPlan.ts";
import type { Placement } from "./plan.ts";
import { seeded } from "./random.ts";
import type { Kit } from "./kit.ts";
import { KitBatch } from "./kitBatch.ts";
import { WORLD_SOLIDS } from "./solids.generated.ts";

const PHASE_SECONDS = 9;
const CLEAR_SECONDS = 2.2;
const CARS_PER_LANE = 5;
const LEAN_PER_ACCELERATION = 0.0055;
const GATE_REACH = 7;
const BOLLARD_SINK = 0.95;
const BOLLARD_SPEED = 1.6;

interface Vehicle extends Driver {
  readonly lane: Lane;
  readonly length: number;
  readonly placement: Placement;
  readonly pose: { x: number; z: number; yaw: number; speed: number; readonly halfWidth: number; readonly halfLength: number; readonly sharesPickupLane: boolean };
  at: number;
  lean: number;
}

interface Gate extends RoadGate {
  readonly firstIndex: number;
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
  #batch: KitBatch | null = null;
  #clock = 0;

  constructor(plan: CityPlan) {
    const rnd = seeded(515);
    this.#lanes = plan.lanes.map((lane, laneIndex) => {
      const span = Math.abs(lane.to - lane.from);
      return Array.from({ length: CARS_PER_LANE }, (_, i): Vehicle => {
        const kind = lane.axis === "z" && i === 0 ? VEHICLES[0] : VEHICLES[1 + Math.floor(rnd() * (VEHICLES.length - 1))]!;
        const at = ((i + 0.2 + rnd() * 0.6) / CARS_PER_LANE) * span;
        const tint = CAR_PAINTS[(laneIndex * 3 + i * 2) % CAR_PAINTS.length]!;
        const sharesPickupLane = lane.axis === "z" && lane.direction === -1;
        const pose = { x: 0, z: 0, yaw: 0, speed: kind.speed, halfWidth: measureHalfWidth(WORLD_SOLIDS[kind.asset]), halfLength: kind.length / 2, sharesPickupLane };
        return { lane, pose, length: kind.length, cruise: kind.speed * (0.9 + rnd() * 0.2), at, speed: kind.speed, alarm: 0, lean: 0, placement: { asset: kind.asset, x: 0, y: ROAD_Y, z: 0, rotY: 0, scale: 1, tint, isShadowless: true } };
      });
    });
    this.#cars = this.#lanes.flatMap((vehicles) => vehicles.map((vehicle) => vehicle.pose));
    let firstIndex = this.#cars.length;
    this.#gates = plan.gates.map((gate) => {
      const placed = { ...gate, firstIndex, sunk: 0 };
      firstIndex += gate.bollards.length;
      return placed;
    });
  }

  attach(kit: Kit): KitBatch {
    this.#batch = new KitBatch(kit, [...this.#lanes.flat().map((item) => item.placement), ...this.#gates.flatMap((gate) => gate.bollards)], "street");
    return this.#batch;
  }

  get placements(): readonly Placement[] {
    return this.#lanes.flatMap((vehicles) => vehicles.map(({ placement, pose }) => ({ ...placement, x: pose.x, z: pose.z, rotY: pose.yaw })));
  }

  get cars(): readonly TrafficCar[] {
    return this.#cars;
  }

  step(dt: number, listenerX: number, listenerZ: number, obstacles: readonly VehiclePose[]): number {
    this.#clock += dt;
    let nearest = obstacles.reduce((least, other) => Math.min(least, Math.hypot(other.x - listenerX, other.z - listenerZ)), Infinity);
    let index = 0;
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
        vehicle.pose.speed = vehicle.speed;
        const lean = dt > 0 ? ((before - vehicle.speed) / dt) * LEAN_PER_ACCELERATION : 0;
        vehicle.lean += (lean - vehicle.lean) * Math.min(1, dt * 7);
        vehicle.at = (vehicle.at + vehicle.speed * dt) % span;
        const along = lane.from + lane.direction * vehicle.at;
        const x = lane.axis === "x" ? along : lane.fixed;
        const z = lane.axis === "x" ? lane.fixed : along;
        const rotY = lane.axis === "x" ? (lane.direction * Math.PI) / 2 : lane.direction === 1 ? 0 : Math.PI;
        this.#batch?.move(index, { ...vehicle.placement, x, z, rotY, pitch: vehicle.lean });
        vehicle.pose.x = x;
        vehicle.pose.z = z;
        vehicle.pose.yaw = rotY;
        nearest = Math.min(nearest, Math.hypot(x - listenerX, z - listenerZ));
        index += 1;
      }
    }
    this.#moveGates(dt, obstacles);
    return nearest;
  }

  #moveGates(dt: number, obstacles: readonly VehiclePose[]): void {
    const batch = this.#batch;
    if (!batch) return;
    for (const gate of this.#gates) {
      const isOpen = this.#cars.some((car) => isApproaching(gate, car)) || obstacles.some((other) => isApproaching(gate, other));
      const turn = Math.max(-BOLLARD_SPEED * dt, Math.min(BOLLARD_SPEED * dt, (isOpen ? BOLLARD_SINK : 0) - gate.sunk));
      if (turn === 0) continue;
      gate.sunk += turn;
      gate.bollards.forEach((bollard, i) => batch.move(gate.firstIndex + i, { ...bollard, y: bollard.y - gate.sunk }));
    }
  }
}
