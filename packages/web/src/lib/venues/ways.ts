import type { Quad } from "../world/plan.ts";

export type Spot = readonly [across: number, out: number];

const CELL = 0.15;
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const apart = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export class Ways {
  readonly #isFree: (spot: Spot) => boolean;
  readonly #x0: number;
  readonly #z0: number;
  readonly #columns: number;
  readonly #rows: number;
  readonly #known = new Map<number, boolean>();
  #connected: ReadonlyMap<number, number> | null = null;

  constructor(parts: readonly Quad[], isFree: (spot: Spot) => boolean) {
    const isInside = ([x, z]: Spot) => parts.some(({ x0, x1, z0, z1 }) => x > x0 && x < x1 && z > z0 && z < z1);
    this.#isFree = (spot) => isInside(spot) && isFree(spot);
    this.#x0 = Math.min(...parts.map(({ x0 }) => x0));
    this.#z0 = Math.min(...parts.map(({ z0 }) => z0));
    this.#columns = Math.ceil((Math.max(...parts.map(({ x1 }) => x1)) - this.#x0) / CELL) + 1;
    this.#rows = Math.ceil((Math.max(...parts.map(({ z1 }) => z1)) - this.#z0) / CELL) + 1;
  }

  between(from: Spot, to: Spot): Spot[] {
    const [start, last] = [this.#nearestTo(from), this.#nearestTo(to)];
    const cameFrom = this.#flood(start);
    const cells = [last];
    while (cells[0] !== start) cells.unshift(cameFrom.get(cells[0]!)!);
    const goal = this.#floor.has(this.#cellOf(to)) && this.#isFree(to) ? [to] : [];
    return this.#straighten(from, [...cells.map((cell) => this.#middleOf(cell)), ...goal]);
  }

  get #floor(): ReadonlyMap<number, number> {
    if (this.#connected) return this.#connected;
    const seen = new Set<number>();
    let largest: ReadonlyMap<number, number> = new Map();
    for (let cell = 0; cell < this.#columns * this.#rows; cell += 1) {
      if (seen.has(cell) || !this.#isOpen(cell)) continue;
      const area = this.#flood(cell);
      for (const reached of area.keys()) seen.add(reached);
      if (area.size > largest.size) largest = area;
    }
    this.#connected = largest;
    return largest;
  }

  #flood(start: number): Map<number, number> {
    const cameFrom = new Map([[start, start]]);
    for (const cell of cameFrom.keys()) {
      for (const [dx, dz] of NEIGHBOURS) {
        const next = cell + dx + dz * this.#columns;
        if (!cameFrom.has(next) && this.#isOpen(next)) cameFrom.set(next, cell);
      }
    }
    return cameFrom;
  }

  #nearestTo(spot: Spot): number {
    return [...this.#floor.keys()].reduce((best, cell) => (apart(this.#middleOf(cell), spot) < apart(this.#middleOf(best), spot) ? cell : best));
  }

  #straighten(from: Spot, spots: readonly Spot[]): Spot[] {
    const kept: Spot[] = [];
    let here = from;
    for (let i = 0; i < spots.length; ) {
      const ahead = spots.findLastIndex((spot, at) => at >= i && this.#sees(here, spot));
      const at = Math.max(ahead, i);
      here = spots[at]!;
      kept.push(here);
      i = at + 1;
    }
    return kept;
  }

  #sees(a: Spot, b: Spot): boolean {
    const steps = Math.ceil(apart(a, b) / (CELL / 2));
    return Array.from({ length: steps }, (_, i) => (i + 1) / steps).every((share) => this.#isOpen(this.#cellOf([a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share])));
  }

  #isOpen(cell: number): boolean {
    const known = this.#known.get(cell);
    if (known !== undefined) return known;
    const isOpen = this.#isFree(this.#middleOf(cell));
    this.#known.set(cell, isOpen);
    return isOpen;
  }

  #cellOf([x, z]: Spot): number {
    return Math.floor((x - this.#x0) / CELL) + Math.floor((z - this.#z0) / CELL) * this.#columns;
  }

  #middleOf(cell: number): Spot {
    return [this.#x0 + ((cell % this.#columns) + 0.5) * CELL, this.#z0 + (Math.floor(cell / this.#columns) + 0.5) * CELL];
  }
}
