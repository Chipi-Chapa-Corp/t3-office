import type { Collider, OfficeLayout } from "@t3-office/protocol";
import { WORLD_SCALE } from "@t3-office/protocol";
import { resolveCircleCollisions } from "../collisions.ts";
import { turnBetween } from "../gait3d.ts";
import { type MapPoint, movePlayer } from "../playerMotion.ts";

export const FULL_SPEED = 16;
export const TIGHTEST_TURN = 1.15;
const PUSH_OFF = 9;
const BRAKES = 20;
const ROLLING_DRAG = 2.4;
const GRIP = 15;
const WALKING_PACE = 3;
const EAGERNESS = 7;
const WHEEL_REACH = 0.56 / WORLD_SCALE;
const WHEEL_RADIUS = 0.28 / WORLD_SCALE;

export interface Cycling {
  readonly angle: number;
  readonly speed: number;
}

export function pedal({ angle, speed }: Cycling, heading: number | null, topSpeed: number, dt: number): Cycling {
  if (heading === null) return { angle, speed: Math.max(0, speed - ROLLING_DRAG * dt) };
  const off = turnBetween(angle, heading);
  const wanted = Math.max(WALKING_PACE, topSpeed * Math.max(0, Math.cos(off)) ** 2);
  const next = speed + Math.max(-BRAKES * dt, Math.min(PUSH_OFF * dt, wanted - speed));
  const fastestTurn = Math.min(next / TIGHTEST_TURN, GRIP / Math.max(0.1, next));
  return { speed: next, angle: angle + Math.max(-fastestTurn, Math.min(fastestTurn, off * EAGERNESS)) * dt };
}

export function rollBicycle(from: MapPoint, to: MapPoint, angle: number, colliders: readonly Collider[], layout: OfficeLayout, elevation: number) {
  const moved = movePlayer(from, to, colliders, layout, elevation);
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const [front, rear] = [WHEEL_REACH, -WHEEL_REACH].map((reach) => {
    const wheel = { x: moved.x + sin * reach, y: moved.y + cos * reach };
    const freed = resolveCircleCollisions(wheel.x, wheel.y, WHEEL_RADIUS, colliders, elevation);
    return { x: freed.x - wheel.x, y: freed.y - wheel.y };
  });
  const push = { x: front!.x + rear!.x, y: front!.y + rear!.y };
  if (push.x === 0 && push.y === 0) return { ...moved, angle };
  const twist = ((front!.x - rear!.x) * cos - (front!.y - rear!.y) * sin) / (2 * WHEEL_REACH);
  return { ...movePlayer(moved, { x: moved.x + push.x, y: moved.y + push.y }, colliders, layout, elevation), angle: angle + twist };
}
