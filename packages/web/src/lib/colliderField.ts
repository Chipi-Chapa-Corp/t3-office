import type { Collider } from "@t3-office/protocol";
import type { MapPoint } from "./playerMotion.ts";

const CELL = 64;
const ROWS = 2 ** 20;
export const FIELD_REACH = 96;
export const LONGEST_STEP = 32;

function touches(middle: number, reach: number, cell: number): boolean {
  const gap = reach + FIELD_REACH;
  return Math.floor((middle - gap) / CELL) <= cell && cell <= Math.floor((middle + gap) / CELL);
}

export class ColliderField {
  readonly #columns = new Map<number, readonly Collider[]>();
  readonly #cells = new Map<number, readonly Collider[]>();

  constructor(readonly all: readonly Collider[]) {}

  around(x: number, y: number): readonly Collider[] {
    const [column, row] = [Math.floor(x / CELL), Math.floor(y / CELL)];
    const key = column * ROWS + row;
    let cell = this.#cells.get(key);
    if (!cell) this.#cells.set(key, (cell = this.#standingIn(column).filter((collider) => touches(collider.y, collider.reachY, row))));
    return cell;
  }

  #standingIn(column: number): readonly Collider[] {
    let standing = this.#columns.get(column);
    if (!standing) this.#columns.set(column, (standing = this.all.filter((collider) => touches(collider.x, collider.reachX, column))));
    return standing;
  }

  along(from: MapPoint, to: MapPoint): readonly Collider[] {
    return Math.hypot(to.x - from.x, to.y - from.y) > LONGEST_STEP ? this.all : this.around(from.x, from.y);
  }
}
