import { type VehiclePose, gapAhead } from "./vehicleRide.ts";

const BUMPER_GAP = 0.9;
const HEADWAY_SECONDS = 0.9;
const ACCELERATION = 3.4;
const COMFORT_BRAKING = 4.5;
const HARD_BRAKING = 11;
const REACTION_SECONDS = 0.35;

export interface Lead {
  readonly room: number;
  readonly speed: number;
}

export interface Driver {
  readonly cruise: number;
  speed: number;
  alarm: number;
}

export interface MovingPose extends VehiclePose {
  readonly speed: number;
}

export interface RoadVehicle extends MovingPose {
  readonly halfWidth: number;
}

export function findLeads(self: VehiclePose, others: readonly MovingPose[]): Lead[] {
  return others
    .map((other) => ({ room: gapAhead(self, [other]), speed: other.speed }))
    .filter(({ room }) => room < Infinity);
}

function brakingShare(speed: number, lead: Lead): number {
  const closing = (speed * (speed - lead.speed)) / (2 * Math.sqrt(ACCELERATION * COMFORT_BRAKING));
  return (Math.max(0, speed * HEADWAY_SECONDS + closing) + BUMPER_GAP) / Math.max(0.05, lead.room);
}

export function drive(driver: Driver, leads: readonly Lead[], dt: number): void {
  const { speed, cruise } = driver;
  const held = leads.reduce((most, lead) => Math.max(most, brakingShare(speed, lead)), 0);
  const change = ACCELERATION * (1 - (speed / cruise) ** 4 - held * held);
  driver.alarm = change < -COMFORT_BRAKING ? driver.alarm + dt : 0;
  const strongestBraking = driver.alarm > REACTION_SECONDS ? HARD_BRAKING : COMFORT_BRAKING;
  driver.speed = Math.max(0, speed + Math.max(-strongestBraking, change) * dt);
}

export function canStopBefore(speed: number, room: number): boolean {
  return room > (speed * speed) / (2 * HARD_BRAKING);
}
