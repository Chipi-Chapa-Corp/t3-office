import { expect, it } from "vitest";
import { findLawn, PATCH } from "./lawn.ts";
import { inQuad, type Quad } from "./plan.ts";
import { seeded } from "./random.ts";

const AREA: Quad = { x0: -31.3, x1: 45.9, z0: 12.4, z1: 70.2 };
const LAWNS: readonly Quad[] = [{ x0: 4, x1: 14, z0: 30, z1: 36 }];
const STEP = 0.1;
const VISIBLE = 0.5;

it("grows grass wherever the ground is open and none under streets that cover a whole patch", () => {
  const random = seeded(5);
  const covered = Array.from({ length: 40 }, (): Quad => {
    const [x0, z0] = [AREA.x0 - 5 + random() * 80, AREA.z0 - 5 + random() * 60];
    return { x0, x1: x0 + 2 + random() * 16, z0, z1: z0 + 2 + random() * 16 };
  });
  const lawn = new Set(findLawn(AREA, covered, LAWNS).map(String));
  const isOpen = (x: number, z: number) => inQuad(AREA, x, z) && (!covered.some((quad) => inQuad(quad, x, z)) || LAWNS.some((quad) => inQuad(quad, x, z)));
  let wasted = 0;
  for (let column = Math.floor(AREA.x0 / PATCH); column * PATCH < AREA.x1; column += 1) {
    for (let row = Math.floor(AREA.z0 / PATCH); row * PATCH < AREA.z1; row += 1) {
      let open = 0;
      for (let x = column * PATCH; x < (column + 1) * PATCH; x += STEP) for (let z = row * PATCH; z < (row + 1) * PATCH; z += STEP) if (isOpen(x, z)) open += STEP * STEP;
      const isLawn = lawn.has(String([column, row]));
      if (open > VISIBLE * PATCH) expect(isLawn, `patch ${column}, ${row} has ${open.toFixed(1)} m² of open ground`).toBe(true);
      if (open === 0 && isLawn) wasted += 1;
    }
  }
  expect(lawn.size).toBeGreaterThan(20);
  expect(wasted).toBe(0);
});
