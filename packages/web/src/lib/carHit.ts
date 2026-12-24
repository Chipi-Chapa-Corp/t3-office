import type { RoadVehicle } from "./driving.ts";

const PERSON_RADIUS = 0.36;
const KNOCKDOWN_SPEED = 2.2;
const NOSE_DEPTH = 0.9;
const PUSH_SHARE = 0.95;
const SIDE_PUSH = 2.4;
const LIFT = 2;
const LIFT_SHARE = 0.45;
const SLIDE_FRICTION = 9;

export const CLEARS_CAR_AT = 0.9;

export interface Push {
  readonly vx: number;
  readonly vz: number;
  readonly up: number;
}

export interface Impact extends Push {
  readonly yaw: number;
  readonly aside: number;
}

export function findImpact(
  vehicles: readonly RoadVehicle[],
  person: { readonly x: number; readonly z: number },
  dt: number,
): Impact | null {
  for (const { x, z, yaw, halfLength, halfWidth, speed } of vehicles) {
    if (speed < KNOCKDOWN_SPEED) continue;
    const forwardX = Math.sin(yaw);
    const forwardZ = Math.cos(yaw);
    const dx = person.x - x;
    const dz = person.z - z;
    const pastNose = dx * forwardX + dz * forwardZ - halfLength;
    const aside = dx * forwardZ - dz * forwardX;
    if (Math.abs(aside) > halfWidth + PERSON_RADIUS) continue;
    if (pastNose > PERSON_RADIUS + speed * dt || pastNose < -NOSE_DEPTH) continue;
    const sideways = aside * SIDE_PUSH;
    return {
      vx: forwardX * speed * PUSH_SHARE + forwardZ * sideways,
      vz: forwardZ * speed * PUSH_SHARE - forwardX * sideways,
      up: LIFT + speed * LIFT_SHARE,
      yaw,
      aside,
    };
  }
  return null;
}

export function getSlideShare(speed: number, dt: number): number {
  return speed > 0 ? Math.max(0, 1 - (SLIDE_FRICTION * dt) / speed) : 0;
}
