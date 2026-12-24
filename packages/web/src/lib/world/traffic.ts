import type * as THREE from "three";
import type { MovingPose } from "../driving.ts";
import type { TrafficCar, VehiclePose } from "../vehicleRide.ts";
import { type CityPlan, ROAD_Y, type RoadGate } from "./cityPlan.ts";
import type { Kit } from "./kit.ts";
import type { Placement } from "./plan.ts";
import { seeded } from "./random.ts";
import { type Driven, LiveStreets } from "./streets/liveStreets.ts";
import { isStanding, lightFor } from "./streets/rules.ts";
import { Streets } from "./streets/streets.ts";
import { FLEET, TRAM, TRAM_COUPLING, TRAM_SECTION, TRAM_TAIL, TWO_WHEELERS } from "./vehicles/catalog.ts";
import { Fleet, LIGHTS, type Ride } from "./vehicles/fleet.ts";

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
const ASIDE_RATE = 1.4;
const BLINK_SECONDS = 0.74;
const GATE_REACH = 7;
const BOLLARD_SINK = 0.95;
const BOLLARD_SPEED = 1.6;
const DOOR_SECONDS = 1.3;
const BELL_EVERY = 3;
const PICKUP_LANE_WITHIN = 1.25;

export interface Bell {
  readonly x: number;
  readonly z: number;
}

type MovingRide = { -readonly [Key in keyof Ride]: Ride[Key] };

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
  doors: number;
  rangAt: number;
}

interface Gate extends RoadGate {
  readonly firstBollard: number;
  sunk: number;
}
