import type { Collider } from "@t3-office/protocol";

const CELL = 64;
export const FIELD_REACH = 32;
const NOTHING: readonly Collider[] = [];

export class ColliderField {
  readonly #cells = new Map<number, Map<number, Collider[]>>();

  constructor(readonly all: readonly Collider[]) {
    for (const collider of all) {
      const lastColumn = Math.floor((collider.x + collider.reachX + FIELD_REACH) / CELL);
      const lastRow = Math.floor((collider.y + collider.reachY + FIELD_REACH) / CELL);
      for (let column = Math.floor((collider.x - collider.reachX - FIELD_REACH) / CELL); column <= lastColumn; column += 1) {
        for (let row = Math.floor((collider.y - collider.reachY - FIELD_REACH) / CELL); row <= lastRow; row += 1) {
          this.#cellAt(column, row).push(collider);
        }
      }
    }
  }

  around(x: number, y: number): readonly Collider[] {
    return this.#cells.get(Math.floor(x / CELL))?.get(Math.floor(y / CELL)) ?? NOTHING;
  }

  #cellAt(column: number, row: number): Collider[] {
    let rows = this.#cells.get(column);
    if (!rows) {
      rows = new Map();
      this.#cells.set(column, rows);
    }
    let cell = rows.get(row);
    if (!cell) {
      cell = [];
      rows.set(row, cell);
    }
    return cell;
  }
}
