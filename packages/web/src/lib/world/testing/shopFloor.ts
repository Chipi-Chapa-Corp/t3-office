import { type Collider, distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { toWorldSpot } from "../plan.ts";
import type { Shop } from "../shopPlan.ts";

const STRIDE = 0.12;
const BODY = PLAYER_COLLISION_RADIUS * WORLD_SCALE;

export interface Step {
  readonly x: number;
  readonly z: number;
  readonly out: number;
}

export function stepsInside(shop: Shop, colliders: readonly Collider[]): Step[] {
  const reach = shop.building.w + shop.building.d;
  const near = colliders.filter(({ x, y }) => Math.hypot(x * WORLD_SCALE - shop.x, y * WORLD_SCALE - shop.z) < reach);
  const seen = new Set<string>();
  const queue = Array.from({ length: 17 }, (_, i): [number, number] => [i - 8, 0]);
  const steps: Step[] = [];
  for (const [column, row] of queue) {
    const [across, out] = [shop.doorX + column * STRIDE, 0.8 - row * STRIDE];
    if (seen.has(`${column}:${row}`) || out > 0.8 || Math.abs(across) > shop.building.w / 2) continue;
    seen.add(`${column}:${row}`);
    const { x, z } = toWorldSpot(shop, across, out);
    if (near.some((collider) => distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE < BODY)) continue;
    steps.push({ x, z, out });
    queue.push([column + 1, row], [column - 1, row], [column, row + 1], [column, row - 1]);
  }
  return steps;
}
