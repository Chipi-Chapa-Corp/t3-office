import type { Disc } from "../world/plan.ts";
import { POND } from "../world/parkLayout.ts";

const SWIMS_WITHIN = 0.78;
const PADDLE = 0.24;
const RUSH = 1.15;
const TURN = 2.4;
const BODY = 0.55;
const EATS_WITHIN = 0.3;
const ISLAND = { x: 0.5, z: 0.5, r: 0.95 } as const;

export interface Duck {
  x: number;
  z: number;
  yaw: number;
  dip: number;
}

type Point = Pick<Disc, "x" | "z">;

export function keepInPond(pond: Point, { x, z }: Point, share = SWIMS_WITHIN): Point {
  const [dx, dz] = [(x - pond.x) / POND.halfLength, (z - pond.z) / POND.halfWidth];
  const out = Math.max(1, Math.hypot(dx, dz) / share);
  return { x: pond.x + (dx / out) * POND.halfLength, z: pond.z + (dz / out) * POND.halfWidth };
}

export class DuckFlock {
  readonly ducks: readonly Duck[];
  readonly #pond: Point;

  constructor(pond: Point, count: number, seconds: number) {
    this.#pond = pond;
    this.ducks = Array.from({ length: count }, (_, i) => ({ ...this.#stroll(i, seconds), yaw: i * 2.3, dip: 0 }));
  }

  step(dt: number, seconds: number, food: Point | null): void {
    for (const [i, duck] of this.ducks.entries()) {
      const goal = food ? keepInPond(this.#pond, { x: food.x + Math.cos(i * 2.1) * 0.22, z: food.z + Math.sin(i * 2.1) * 0.22 }) : this.#stroll(i, seconds);
      const [dx, dz] = [goal.x - duck.x, goal.z - duck.z];
      const away = Math.hypot(dx, dz);
      const isThere = away < EATS_WITHIN;
      if (!isThere) {
        const turn = Math.atan2(Math.sin(Math.atan2(dx, dz) - duck.yaw), Math.cos(Math.atan2(dx, dz) - duck.yaw));
        duck.yaw += Math.sign(turn) * Math.min(Math.abs(turn), TURN * dt * (food ? 1.8 : 1));
        const stroke = Math.min(away, (food ? RUSH : PADDLE) * dt * Math.max(0.15, Math.cos(turn)));
        duck.x += Math.sin(duck.yaw) * stroke;
        duck.z += Math.cos(duck.yaw) * stroke;
      }
      duck.dip += ((food && isThere ? 0.35 + 0.35 * Math.sin(seconds * 9 + i * 2) : 0) - duck.dip) * Math.min(1, dt * 8);
    }
    this.#keepApart();
  }

  #stroll(i: number, seconds: number): Point {
    const angle = i * 1.9 + seconds * 0.05 * (i % 2 === 0 ? 1 : -1) + Math.sin(seconds * 0.11 + i * 4) * 0.5;
    const share = 0.62 + 0.12 * Math.sin(seconds * 0.07 + i * 2.6);
    return { x: this.#pond.x + Math.cos(angle) * POND.halfLength * share, z: this.#pond.z + Math.sin(angle) * POND.halfWidth * share };
  }

  #keepApart(): void {
    const island = { x: this.#pond.x + ISLAND.x, z: this.#pond.z + ISLAND.z };
    for (const [i, duck] of this.ducks.entries()) {
      for (const other of this.ducks.slice(0, i)) push(duck, other, BODY);
      push(duck, island, ISLAND.r);
      Object.assign(duck, keepInPond(this.#pond, duck, 0.86));
    }
  }
}

function push(duck: Duck, from: Point, room: number): void {
  const [dx, dz] = [duck.x - from.x, duck.z - from.z];
  const away = Math.hypot(dx, dz) || 0.01;
  if (away >= room) return;
  duck.x += (dx / away) * (room - away);
  duck.z += (dz / away) * (room - away);
}
