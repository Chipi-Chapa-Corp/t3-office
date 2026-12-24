import type { Collider, OfficeLayout } from "@t3-office/protocol";
import { WORLD_SCALE } from "@t3-office/protocol";
import { resolveCircleCollisions } from "../collisions.ts";
import { turnBetween } from "../gait3d.ts";
import { type MapPoint, movePlayer } from "../playerMotion.ts";
import type { ThingSpec } from "./thing.ts";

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
const TYRE = 0.05 / WORLD_SCALE;
const LOOKS_AHEAD = 1.6 / WORLD_SCALE;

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

export interface PushedAlong {
  readonly offset: readonly [side: number, ahead: number];
  readonly halfLength: number;
}

export function pushedAlong({ carry, body }: ThingSpec): PushedAlong | null {
  return carry.type === "beside" && body.type === "rigid" ? { offset: carry.offset, halfLength: body.size[2] / 2 } : null;
}

export function walkWith({ offset: [side, ahead], halfLength }: PushedAlong, from: MapPoint, to: MapPoint, angle: number, colliders: readonly Collider[], layout: OfficeLayout, elevation: number): ReturnType<typeof movePlayer> {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const shifted = ({ x, y }: MapPoint, across: number, along: number): MapPoint => ({ x: x + across * cos + along * sin, y: y - across * sin + along * cos });
  const move = (start: MapPoint, end: MapPoint) => movePlayer(start, end, colliders, layout, elevation);
  const isReachable = (start: MapPoint, end: MapPoint) => {
    const { x, y } = move(start, end);
    return Math.hypot(x - end.x, y - end.y) < 1;
  };
  const isClear = (at: MapPoint) => isReachable(at, shifted(at, 0, LOOKS_AHEAD));
  const moved = move(from, to);
  const reach = halfLength / WORLD_SCALE + TYRE - WHEEL_RADIUS;
  let freed: MapPoint = moved;
  for (const along of [ahead / WORLD_SCALE + reach, ahead / WORLD_SCALE - reach]) {
    const wheel = shifted(freed, side / WORLD_SCALE, along);
    const { x, y } = resolveCircleCollisions(wheel.x, wheel.y, WHEEL_RADIUS, colliders, elevation);
    freed = { x: freed.x + x - wheel.x, y: freed.y + y - wheel.y };
  }
  if (freed.x === moved.x && freed.y === moved.y) return moved;
  const forward = ({ x, y }: MapPoint, start: MapPoint) => (x - start.x) * sin + (y - start.y) * cos;
  const settled = move(moved, freed);
  const isPassable = isClear(moved);
  if (isPassable && !isClear(settled)) return moved;
  if (forward(settled, from) >= forward(moved, from) / 2) return settled;
  const aside = shifted(moved, -side / WORLD_SCALE - Math.sign(side) * WHEEL_RADIUS, 0);
  if (isReachable(moved, aside) && isClear(aside)) return move(settled, shifted(settled, Math.sign(side) * forward(freed, moved), 0));
  return isPassable ? moved : settled;
}
