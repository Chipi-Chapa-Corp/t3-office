import type * as THREE from "three";
import type { MovingPose } from "../driving.ts";
import type { TrafficCar, VehiclePose } from "../vehicleRide.ts";
import { type CityPlan, ROAD_Y, type RoadGate } from "./cityPlan.ts";
import { Delivery } from "./delivery.ts";
import type { Kit } from "./kitMesh.ts";
import type { Placement } from "./plan.ts";
import { seeded } from "./random.ts";
import { type Driven, LiveStreets, type Surroundings } from "./streets/liveStreets.ts";
import { isStanding, lightFor, type Phase } from "./streets/rules.ts";
import { openRoster } from "./streets/services.ts";
import { Streets } from "./streets/streets.ts";
import type { Rehearse, TrafficPlan } from "./streets/trafficPlan.ts";
import { kindOf, PORTER, SIGNAL_LAMPS, TRAM, TRAM_COUPLING, TRAM_SECTION, TRAM_TAIL, TWO_WHEELERS } from "./vehicles/catalog.ts";
import { Fleet, LIGHTS, type MovingRide, type Ride } from "./vehicles/fleet.ts";

const LEAN_PER_ACCELERATION = 0.006;
const ROLL_PER_ACCELERATION = 0.011;
const SPRING = 7;
const GRAVITY = 9.81;
const BRAKES_FROM = 0.7;
const HOLDS_BELOW = 0.15;
const IDLE_SHUDDER = 0.0014;
const IDLE_BEAT = 37;
const STEER_FROM = 0.3;
const STEER_TO = 1.3;
const ASIDE_RATE = 4;
const STEEPEST_DRIFT = 0.3;
const LONGEST_STEP = 0.1;
const BLINK_SECONDS = 0.74;
const GATE_REACH = 7;
const BOLLARD_SINK = 0.95;
const BOLLARD_SPEED = 1.6;
const DOOR_SECONDS = 1.3;
const BELL_EVERY = 3;
const PICKUP_LANE_WITHIN = 1.25;
const TRAFFIC_LIGHT = "traffic_light";

export interface Bell {
  readonly x: number;
  readonly z: number;
}

interface Coach {
  readonly ride: MovingRide;
  readonly ahead: number;
  readonly isTurned: boolean;
}

interface Body {
  readonly driven: Driven;
  readonly softness: number;
  readonly wheelBase: number;
  readonly axle: number;
  readonly isLeaning: boolean;
  readonly coaches: readonly Coach[];
  readonly pose: { x: number; z: number; yaw: number; speed: number; sharesPickupLane: boolean; readonly halfWidth: number; readonly halfLength: number };
  pitch: number;
  roll: number;
  aside: number;
  drift: number;
  doors: number;
  rangAt: number;
}

interface Gate extends RoadGate {
  readonly firstBollard: number;
  sunk: number;
}

const parkedRide = (asset: string): MovingRide => ({
  asset,
  tint: 0xffffff,
  isAway: true,
  isParked: false,
  x: 0,
  y: ROAD_Y,
  z: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  steer: 0,
  travelled: 0,
  lights: LIGHTS.on,
  doors: 0,
});

function assemble(driven: Driven, rnd: () => number): Body {
  const { name, build } = driven;
  const base = {
    driven,
    pose: { x: 0, z: 0, yaw: 0, speed: 0, sharesPickupLane: false, halfWidth: build.halfWidth, halfLength: build.length / 2 },
    pitch: 0,
    roll: 0,
    aside: 0,
    drift: 0,
    doors: 0,
    rangAt: 0,
  };
  if (name === TRAM) {
    const { length } = TRAM_SECTION;
    const coaches = [1, -1].map((end): Coach => ({ ride: parkedRide(end > 0 ? TRAM : TRAM_TAIL), ahead: end * (length / 2 + TRAM_COUPLING), isTurned: end < 0 }));
    return { ...base, softness: 0.25, wheelBase: length, axle: 0, isLeaning: false, coaches };
  }
  const { wheels, paints, softness } = kindOf(name);
  const ride = parkedRide(name);
  ride.tint = paints[Math.floor(rnd() * paints.length)]!;
  const isLeaning = name in TWO_WHEELERS;
  return { ...base, softness, wheelBase: wheels.front.at - wheels.rear.at, axle: wheels.rear.at, isLeaning, coaches: [{ ride, ahead: 0, isTurned: false }] };
}

function isApproaching(gate: RoadGate, pose: VehiclePose): boolean {
  const along = gate.axis === "x" ? pose.x : pose.z;
  const across = gate.axis === "x" ? pose.z : pose.x;
  return across > gate.from && across < gate.to && Math.abs(along - gate.at) < pose.halfLength + GATE_REACH;
}

export class Traffic {
  readonly rides: readonly Ride[];
  readonly #streets: LiveStreets;
  readonly #bodies: readonly Body[];
  readonly #shown: readonly Ride[];
  readonly #signals: readonly Placement[];
  readonly #porter = parkedRide(PORTER);
  readonly #delivery: Delivery;
  readonly #gates: readonly Gate[];
  readonly #laneX: number;
  #fleet: Fleet | null = null;
  #clock = 0;
  #cars: readonly Body["pose"][] = [];
  #shownPhases: Phase[] = [];
  #bells: Bell[] = [];

  constructor(plan: CityPlan, { conflicts, roster }: TrafficPlan, rehearse: Rehearse) {
    const rnd = seeded(77);
    this.#streets = new LiveStreets(new Streets(plan.streets, conflicts), plan.roads, openRoster(roster), rehearse);
    this.#bodies = this.#streets.driven.map((driven) => assemble(driven, rnd));
    this.#laneX = plan.pickupRoad.laneX;
    this.rides = this.#bodies.flatMap(({ coaches }) => coaches.map(({ ride }) => ride));
    const parked = plan.parked.map(({ asset, x, y, z, rotY, tint }): Ride => ({ ...parkedRide(asset), isAway: false, isParked: true, tint, x, y, z, yaw: rotY, lights: 0 }));
    this.#shown = [...this.rides, ...parked, this.#porter];
    this.#delivery = new Delivery(plan.streets);
    this.#signals = plan.placements.filter(({ asset }) => asset === TRAFFIC_LIGHT).map((post) => ({ ...post, asset: SIGNAL_LAMPS.stop }));
    let firstBollard = this.#signals.length + this.#delivery.crates.length;
    this.#gates = plan.gates.map((gate) => {
      const placed = { ...gate, firstBollard, sunk: 0 };
      firstBollard += gate.bollards.length;
      return placed;
    });
  }

  attach(kit: Kit): Fleet {
    this.#fleet = new Fleet(kit, this.#shown, [...this.#signals, ...this.#delivery.crates, ...this.#gates.flatMap((gate) => gate.bollards)]);
    this.#shownPhases = [];
    return this.#fleet;
  }

  draw(eye: THREE.Vector3): void {
    const fleet = this.#fleet;
    if (!fleet) return;
    const crates = this.#delivery.update(this.#streets, this.#porter);
    this.#delivery.crates.forEach((_, i) => fleet.showExtra(this.#signals.length + i, i < crates));
    fleet.draw(this.#shown, eye);
    this.#signals.forEach(({ rotY }, i) => {
      const phase = lightFor(Math.abs(Math.sin(rotY)) > 0.5 ? "x" : "z", this.#clock);
      if (this.#shownPhases[i] === phase) return;
      this.#shownPhases[i] = phase;
      fleet.reshapeExtra(i, SIGNAL_LAMPS[phase]);
    });
  }

  get placements(): readonly Placement[] {
    return this.rides.flatMap(({ asset, isAway, x, y, z, yaw }) => (isAway ? [] : [{ asset, x, y, z, rotY: yaw, scale: 1 }]));
  }

  get cars(): readonly (TrafficCar & MovingPose)[] {
    return this.#cars;
  }

  takeBells(): readonly Bell[] {
    const bells = this.#bells;
    this.#bells = [];
    return bells;
  }

  step(clockSec: number, listener: { readonly x: number; readonly z: number }, surroundings: Surroundings): number {
    const dt = Math.min(LONGEST_STEP, Math.max(0, clockSec - this.#clock));
    this.#clock = clockSec;
    this.#streets.follow(clockSec, surroundings);
    const { vehicles } = surroundings;
    for (const body of this.#bodies) this.#place(body, dt);
    this.#cars = this.#bodies.flatMap(({ driven, pose }) => (driven.mover ? [pose] : []));
    this.#moveGates(dt, vehicles);
    return [...this.#cars, ...vehicles].reduce((least, { x, z }) => Math.min(least, Math.hypot(x - listener.x, z - listener.z)), Infinity);
  }

  #place(body: Body, dt: number): void {
    const { driven, softness, wheelBase, axle, isLeaning, coaches, pose } = body;
    const { mover, braking } = driven;
    if (coaches[0]!.ride.isAway) body.aside = driven.aside;
    for (const { ride } of coaches) ride.isAway = mover === null;
    if (!mover) return;
    const { at, speed, route } = mover;
    const { path } = route;
    const ease = Math.min(1, dt * SPRING);
    const bend = (path.yawAt(at + axle + STEER_TO) - path.yawAt(at + axle - STEER_FROM)) / (STEER_TO + STEER_FROM);
    const sideways = speed * speed * bend;
    const heave = isLeaning ? -Math.atan(sideways / GRAVITY) : sideways * ROLL_PER_ACCELERATION * softness;
    body.pitch += (braking * LEAN_PER_ACCELERATION * softness - body.pitch) * ease;
    body.roll += (heave - body.roll) * ease;
    const furthest = speed * dt * STEEPEST_DRIFT;
    const shift = Math.max(-furthest, Math.min(furthest, (driven.aside - body.aside) * Math.min(1, dt * ASIDE_RATE)));
    body.aside += shift;
    body.drift += ((furthest > 0 ? Math.atan(shift / dt / speed) : 0) - body.drift) * ease;
    const isStopped = isStanding(mover);
    const isAtHalt = isStopped && coaches.length > 1 && mover.stood < route.calls[mover.called]!.hold - DOOR_SECONDS * 2;
    body.doors += Math.max(-dt / DOOR_SECONDS, Math.min(dt / DOOR_SECONDS, (isAtHalt ? 1 : 0) - body.doors));
    if (coaches.length > 1) this.#ring(body, isStopped && !isAtHalt);

    const signal = route.signals.find(({ from, to }) => at >= from && at < to);
    const isBlinking = signal !== undefined && this.#clock % BLINK_SECONDS < BLINK_SECONDS / 2;
    const isHeld = braking > BRAKES_FROM || speed < HOLDS_BELOW;
    const lights = LIGHTS.on + (isHeld && coaches.length === 1 ? LIGHTS.brake : 0) + (isBlinking ? LIGHTS[signal.side] : 0);
    for (const { ride, ahead, isTurned } of coaches) {
      const rear = path.pointAt(at + ahead + axle);
      const facing = isTurned ? -1 : 1;
      const [sin, cos] = [Math.sin(rear.yaw), Math.cos(rear.yaw)];
      ride.x = rear.x - sin * axle + cos * body.aside;
      ride.z = rear.z - cos * axle - sin * body.aside;
      ride.yaw = rear.yaw + body.drift + (isTurned ? Math.PI : 0);
      ride.pitch = body.pitch * facing;
      ride.roll = body.roll * facing + (speed < HOLDS_BELOW && !isLeaning && !isStopped ? Math.sin(this.#clock * IDLE_BEAT + at) * IDLE_SHUDDER * softness : 0);
      ride.steer = Math.atan(wheelBase * bend);
      ride.travelled = at * facing;
      ride.lights = isTurned ? LIGHTS.brake : lights;
      ride.doors = body.doors;
    }
    const middle = path.pointAt(at + axle);
    pose.x = middle.x - Math.sin(middle.yaw) * axle + Math.cos(middle.yaw) * body.aside;
    pose.z = middle.z - Math.cos(middle.yaw) * axle - Math.sin(middle.yaw) * body.aside;
    pose.yaw = middle.yaw;
    pose.speed = speed;
    pose.sharesPickupLane = Math.cos(middle.yaw) < -0.7 && Math.abs(pose.x - this.#laneX) < PICKUP_LANE_WITHIN;
  }

  #ring(body: Body, isLeaving: boolean): void {
    const { driven, pose } = body;
    const isScolding = driven.isLate && driven.braking > BRAKES_FROM;
    if ((!isLeaving && !isScolding) || this.#clock - body.rangAt < BELL_EVERY) return;
    body.rangAt = this.#clock;
    this.#bells.push({ x: pose.x, z: pose.z });
  }

  #moveGates(dt: number, vehicles: readonly VehiclePose[]): void {
    const fleet = this.#fleet;
    if (!fleet) return;
    for (const gate of this.#gates) {
      const isOpen = this.#cars.some((car) => isApproaching(gate, car)) || vehicles.some((other) => isApproaching(gate, other));
      const turn = Math.max(-BOLLARD_SPEED * dt, Math.min(BOLLARD_SPEED * dt, (isOpen ? BOLLARD_SINK : 0) - gate.sunk));
      if (turn === 0) continue;
      gate.sunk += turn;
      gate.bollards.forEach((bollard, i) => fleet.moveExtra(gate.firstBollard + i, { ...bollard, y: bollard.y - gate.sunk }));
    }
  }
}
