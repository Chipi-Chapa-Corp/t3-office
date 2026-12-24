import type { SolidShape } from "@t3-office/protocol";
import { shapesFromTriangles } from "../src/lib/physics/deriveSolids.ts";
import type { Recipes, VenuePack } from "../src/lib/venues/venue.ts";
import { carveRecipes, joinKits, MATTE_CODE, type PackedGeometry, packModel, TO_UNIT } from "../src/lib/world/kitFormat.ts";
import { type Parcel, wrapParcel } from "../src/lib/world/parcel.ts";

function measureSolids({ position, tone, index }: PackedGeometry): SolidShape[] {
  const isLeaf = (vertex: number) => tone[vertex * 4 + 3]! > MATTE_CODE;
  const corners = Array.from({ length: index.length / 3 }, (_, i) => [...index.subarray(i * 3, i * 3 + 3)]).filter((triangle) => !triangle.some(isLeaf)).flat();
  if (corners.length === 0) return [];
  const foot = corners.reduce((least, vertex) => Math.min(least, position[vertex * 4 + 1]!), Infinity) / TO_UNIT;
  const raised = corners.flatMap((vertex) => [position[vertex * 4]! / TO_UNIT, position[vertex * 4 + 1]! / TO_UNIT - foot, position[vertex * 4 + 2]! / TO_UNIT]);
  return shapesFromTriangles(raised, null).map((shape) => ({ ...shape, bottom: shape.bottom + foot, top: shape.top + foot }));
}

export function bakeVenue(recipes: Recipes): Parcel<VenuePack> {
  const models = Object.entries(recipes).map(([name, make]) => [name, make()] as const);
  const shells = new Set(models.filter(([, { isShell }]) => isShell).map(([name]) => name));
  const carved = carveRecipes(Object.fromEntries(models.map(([name, model]) => [name, () => model])));
  return wrapParcel({
    kit: joinKits(carved.map(([name, geometry]) => packModel(name, geometry))),
    solids: Object.fromEntries(carved.filter(([name]) => !name.includes("#")).map(([name, geometry]) => [name, shells.has(name) ? [] : measureSolids(geometry)])),
  });
}
