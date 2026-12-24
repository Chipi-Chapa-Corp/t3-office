import type { Quad } from "./plan.ts";

const CELL = 0.25;
const TAKEN = 1;
const INDOOR = 2;

export class GroundGrid {
  readonly #x0: number;
  readonly #z0: number;
  readonly #columns: number;
  readonly #rows: number;
  readonly #cells: Uint8Array;

  constructor({ x0, x1, z0, z1 }: Quad) {
    this.#x0 = x0;
    this.#z0 = z0;
    this.#columns = Math.floor((x1 - x0) / CELL);
    this.#rows = Math.floor((z1 - z0) / CELL);
    this.#cells = new Uint8Array(this.#columns * this.#rows);
  }

  take(quad: Quad, pad = 0): void {
    this.#mark(quad, pad, TAKEN);
  }

  build(quad: Quad, clearance: number): void {
    this.#mark(quad, 0, INDOOR);
    this.#mark(quad, clearance, TAKEN);
  }

  takeDisc(x: number, z: number, r: number): void {
    const [cx, cz, reach] = [(x - this.#x0) / CELL - 0.5, (z - this.#z0) / CELL - 0.5, r / CELL + 0.5];
    const [from, to] = [Math.max(0, Math.ceil(cz - reach)), Math.min(this.#rows - 1, Math.floor(cz + reach))];
    for (let row = from; row <= to; row += 1) {
      const half = Math.sqrt(reach * reach - (row - cz) * (row - cz));
      this.#markRow(row, Math.ceil(cx - half), Math.floor(cx + half), TAKEN);
    }
  }

  isFree(x: number, z: number, r: number): boolean {
    const [left, right] = [Math.floor((x - r - this.#x0) / CELL), Math.floor((x + r - this.#x0) / CELL)];
    const [top, bottom] = [Math.floor((z - r - this.#z0) / CELL), Math.floor((z + r - this.#z0) / CELL)];
    if (left < 0 || top < 0 || right >= this.#columns || bottom >= this.#rows) return false;
    for (let row = top; row <= bottom; row += 1) {
      for (let at = row * this.#columns + left, end = at + right - left; at <= end; at += 1) if (this.#cells[at] !== 0) return false;
    }
    return true;
  }

  isIndoor(x: number, z: number): boolean {
    const [column, row] = [Math.floor((x - this.#x0) / CELL), Math.floor((z - this.#z0) / CELL)];
    return column >= 0 && row >= 0 && column < this.#columns && row < this.#rows && (this.#cells[row * this.#columns + column]! & INDOOR) !== 0;
  }

  #mark({ x0, x1, z0, z1 }: Quad, pad: number, bit: number): void {
    const [from, to] = [Math.max(0, Math.floor((z0 - pad - this.#z0) / CELL)), Math.min(this.#rows - 1, Math.floor((z1 + pad - this.#z0) / CELL))];
    for (let row = from; row <= to; row += 1) this.#markRow(row, Math.floor((x0 - pad - this.#x0) / CELL), Math.floor((x1 + pad - this.#x0) / CELL), bit);
  }

  #markRow(row: number, left: number, right: number, bit: number): void {
    const start = row * this.#columns;
    const end = start + Math.min(this.#columns - 1, right);
    for (let at = start + Math.max(0, left); at <= end; at += 1) this.#cells[at]! |= bit;
  }
}
