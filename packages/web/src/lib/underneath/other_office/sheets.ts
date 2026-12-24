import { FurnitureKindSchema, MODEL_SOLIDS, type SolidModel, type SolidShape } from "@t3-office/protocol";
import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";

const [CLOTH, SHADE] = [0xa9a496, 0x5f5c55] as const;
const CELL = 0.11;
const HEM = 0.16;
const STEEP = 5.5;
const FOLDS = { every: 11, deep: 0.028 } as const;
const SHEET = "sheet_";

const MODELS_UNDER = ["desk", "ergo-chair", ...FurnitureKindSchema.options.map((kind) => `furniture/${kind}` as const)] satisfies readonly SolidModel[];
export type Covered = (typeof MODELS_UNDER)[number];

export const sheetOver = (model: Covered): string => SHEET + model.replace("furniture/", "").replace("-", "_");
export const SHEET_SOLIDS: Readonly<Record<string, readonly SolidShape[]>> = Object.fromEntries(MODELS_UNDER.map((model) => [sheetOver(model), MODEL_SOLIDS[model].map((shape: SolidShape) => ({ ...shape, round: shape.round + HEM }))]));

function distanceTo({ x, z, halfW, halfD, round }: SolidShape, px: number, pz: number): number {
  return Math.max(0, Math.hypot(Math.max(0, Math.abs(px - x) - halfW), Math.max(0, Math.abs(pz - z) - halfD)) - round);
}

function drape(model: Covered, seed: number): Carver {
  const shapes = MODEL_SOLIDS[model];
  const a = new Carver(seed, 0.35);
  const reach = (axis: "x" | "z", half: "halfW" | "halfD", side: number) => Math.max(...shapes.map((shape) => side * shape[axis] + shape[half] + shape.round)) + HEM;
  const [x0, x1, z0, z1] = [-reach("x", "halfW", -1), reach("x", "halfW", 1), -reach("z", "halfD", -1), reach("z", "halfD", 1)];
  const [columns, rows] = [Math.ceil((x1 - x0) / CELL), Math.ceil((z1 - z0) / CELL)];
  const heightAt = (x: number, z: number) => Math.max(0, ...shapes.map((shape) => shape.top + 0.015 - STEEP * distanceTo(shape, x, z)));
  const grid = Array.from({ length: rows + 1 }, (_, row) =>
    Array.from({ length: columns + 1 }, (__, column): Vec => {
      const [x, z] = [x0 + ((x1 - x0) * column) / columns, z0 + ((z1 - z0) * row) / rows];
      const up = heightAt(x, z);
      const isHanging = heightAt(x + 0.05, z) !== up || heightAt(x, z + 0.05) !== up;
      const fold = isHanging ? Math.sin((x + z * 1.3) * FOLDS.every + seed) * FOLDS.deep : 0;
      return [x + fold, -z + fold, Math.max(0.004, up - Math.abs(fold) * 0.6)];
    }),
  );
  a.sheet(grid, [(x0 + x1) / 2, -(z0 + z1) / 2, -4], (row, column) => {
    const corners = [grid[row]![column]!, grid[row]![column + 1]!, grid[row + 1]![column]!, grid[row + 1]![column + 1]!];
    const heights = corners.map(([, , up]) => up);
    if (Math.max(...heights) < 0.02) return null;
    return { color: blend(CLOTH, SHADE, Math.min(1, (Math.max(...heights) - Math.min(...heights)) * 1.1 + (((row * 7 + column * 3) % 5) / 5) * 0.12)) };
  }, 75);
  return a;
}

export const SHEETS: Recipes = Object.fromEntries(MODELS_UNDER.map((model, i) => [sheetOver(model), () => drape(model, 4300 + i).standAs(SHEET_SOLIDS[sheetOver(model)]!)]));
