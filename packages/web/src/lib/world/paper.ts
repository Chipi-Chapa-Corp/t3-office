import type { Carver } from "./carver.ts";
import type { Skin } from "./mesh.ts";
import { cross, unit, type Vec } from "./sculptor.ts";

const THICK = 0.0025;

const between = (a: Vec, b: Vec): Vec => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];

export function paper(a: Carver, rows: readonly (readonly Vec[])[], skinOf: (row: number, column: number) => Skin, smooth = 80): void {
  const [last, end] = [rows.length - 1, rows[0]!.length - 1];
  const behind = rows.map((points, row) =>
    points.map(([x, y, z], column): Vec => {
      const along = between(points[Math.max(0, column - 1)]!, points[Math.min(end, column + 1)]!);
      const up = between(rows[Math.max(0, row - 1)]![column]!, rows[Math.min(last, row + 1)]![column]!);
      const [nx, ny, nz] = unit(cross(along, up));
      return [x - nx * THICK, y - ny * THICK, z - nz * THICK];
    }),
  );
  a.sheet(rows, null, skinOf, smooth);
  a.sheet(behind.map((points) => points.toReversed()), null, (row, column) => skinOf(row, end - 1 - column), smooth);
}
