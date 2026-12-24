import { type Collider, distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import type { Quad } from "../../world/plan.ts";

const CELL = 0.2;
export const BODY = 0.4;

export type Spot = readonly [across: number, out: number];

export class Reach {
  readonly #blocked: Uint8Array;
  readonly #columns: number;
  readonly #rows: number;

  constructor(
    readonly quad: Quad,
    colliders: readonly Collider[],
  ) {
    this.#columns = Math.ceil((quad.x1 - quad.x0) / CELL);
    this.#rows = Math.ceil((quad.z1 - quad.z0) / CELL);
    this.#blocked = new Uint8Array(this.#columns * this.#rows);
    for (const cell of this.#under(colliders)) this.#blocked[cell] = 1;
  }

  put(colliders: readonly Collider[]): () => void {
    const taken = this.#under(colliders).filter((cell) => this.#blocked[cell] === 0);
    for (const cell of taken) this.#blocked[cell] = 1;
    return () => {
      for (const cell of taken) this.#blocked[cell] = 0;
    };
  }

  connects([start, ...others]: readonly Spot[]): boolean {
    const steps = this.stepsFrom(start!);
    return others.every((spot) => steps[this.#cellAt(spot)]! >= 0);
  }

  stepsFrom(start: Spot): Int32Array {
    const steps = new Int32Array(this.#blocked.length).fill(-1);
    const first = this.#cellAt(start);
    if (this.#blocked[first]) return steps;
    steps[first] = 0;
    const queue = [first];
    for (const cell of queue) {
      for (let side = 0; side < 4; side += 1) {
        const next = this.#beside(cell, side);
        if (next < 0 || steps[next] !== -1 || this.#blocked[next]) continue;
        steps[next] = steps[cell]! + 1;
        queue.push(next);
      }
    }
    return steps;
  }

  wayTo(goal: Spot, start: Spot): Spot[] {
    const steps = this.stepsFrom(goal);
    const way: Spot[] = [];
    let cell = this.#cellAt(start);
    if (steps[cell]! < 0) return way;
    while (steps[cell]! > 0) {
      cell = [0, 1, 2, 3].map((side) => this.#beside(cell, side)).find((next) => next >= 0 && steps[next] === steps[cell]! - 1)!;
      way.push(this.#spotOf(cell));
    }
    return way;
  }

  #cellAt([across, out]: Spot): number {
    return Math.floor((out - this.quad.z0) / CELL) * this.#columns + Math.floor((across - this.quad.x0) / CELL);
  }

  #spotOf(cell: number): Spot {
    return [this.quad.x0 + ((cell % this.#columns) + 0.5) * CELL, this.quad.z0 + (Math.floor(cell / this.#columns) + 0.5) * CELL];
  }

  #beside(cell: number, side: number): number {
    const column = cell % this.#columns;
    if (side === 0) return column > 0 ? cell - 1 : -1;
    if (side === 1) return column < this.#columns - 1 ? cell + 1 : -1;
    const next = side === 2 ? cell - this.#columns : cell + this.#columns;
    return next < this.#blocked.length ? next : -1;
  }

  #under(colliders: readonly Collider[]): number[] {
    const cells: number[] = [];
    for (const collider of colliders) {
      const [x, z] = [collider.x * WORLD_SCALE, collider.y * WORLD_SCALE];
      const [reachX, reachZ] = [collider.reachX * WORLD_SCALE + BODY, collider.reachY * WORLD_SCALE + BODY];
      const columns = [Math.max(0, Math.floor((x - reachX - this.quad.x0) / CELL)), Math.min(this.#columns - 1, Math.floor((x + reachX - this.quad.x0) / CELL))] as const;
      const rows = [Math.max(0, Math.floor((z - reachZ - this.quad.z0) / CELL)), Math.min(this.#rows - 1, Math.floor((z + reachZ - this.quad.z0) / CELL))] as const;
      for (let row = rows[0]; row <= rows[1]; row += 1) {
        for (let column = columns[0]; column <= columns[1]; column += 1) {
          const cell = row * this.#columns + column;
          const [across, out] = this.#spotOf(cell);
          if (distanceToCollider(collider, across / WORLD_SCALE, out / WORLD_SCALE) * WORLD_SCALE < BODY) cells.push(cell);
        }
      }
    }
    return cells;
  }
}
