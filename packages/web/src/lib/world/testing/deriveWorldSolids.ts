import type * as THREE from "three";
import { BODY_SLAB, type SolidShape } from "@t3-office/protocol";
import { shapesFromTriangles } from "../../physics/deriveSolids.ts";
import type { KitModels } from "./kitModels.ts";
import { KIT_UNIT, MATTE_CODE } from "../kitFormat.ts";
import { DOOR_LEAVES, OVERHEAD_PROPS, SOFT_PROPS } from "../solids.ts";
import { FAR } from "../vehicles/catalog.ts";

const TREES: ReadonlySet<string> = new Set(["grand_oak", "oak_a", "oak_b", "maple", "cherry", "birch", "birch_gold", "poplar", "willow", "pine_a", "pine_b"]);
const POTTED: ReadonlySet<string> = new Set(["window_plants", "flower_steps", "palm_pot", "till_counter", "cafe_table", "tea_table"]);
const ROUND_VOLUMES: ReadonlySet<string> = new Set(["bush_a", "bush_b", "topiary", "small_plant", "fountain", "windmill", "hydrant"]);
const SQUARE_VOLUMES: ReadonlySet<string> = new Set(["hedge", "pavement_menu"]);
const BRANCHES_FROM = 0.9 / KIT_UNIT;

export function solidTriangles(name: string, geometry: THREE.BufferGeometry): number[] {
  const isTree = TREES.has(name);
  const position = geometry.getAttribute("position");
  const tone = geometry.getAttribute("tone");
  const index = geometry.getIndex()!;
  const isFoliage = (vertex: number) => {
    const code = Math.round(tone.getW(vertex) * 255);
    return code > MATTE_CODE && code <= MATTE_CODE + 15;
  };
  const triangles = Array.from({ length: index.count / 3 }, (_, i) => [0, 1, 2].map((corner) => index.getX(i * 3 + corner)));
  return triangles
    .filter((corners) => !(isTree || POTTED.has(name)) || !corners.some(isFoliage))
    .filter((corners) => !isTree || Math.min(...corners.map((vertex) => position.getY(vertex))) < BRANCHES_FROM)
    .flatMap((corners) => corners.flatMap((v) => [position.getX(v), position.getY(v), position.getZ(v)].map((value) => value * KIT_UNIT)));
}

function measureVolume(points: readonly number[], isRound: boolean): SolidShape {
  const inSlab = Array.from({ length: points.length / 3 }, (_, i) => points.slice(i * 3, i * 3 + 3)).filter(([, y]) => y! < BODY_SLAB.to);
  const spread = (measure: (point: readonly number[]) => number) => Math.max(...inSlab.map(measure));
  const [halfW, halfD] = isRound ? [0, 0] : [spread((p) => Math.abs(p[0]!)), spread((p) => Math.abs(p[2]!))];
  const round = isRound ? spread((p) => Math.hypot(p[0]!, p[2]!)) : 0;
  return { x: 0, z: 0, halfW, halfD, round, bottom: 0, top: spread((p) => p[1]!) };
}

function solidShapes(name: string, geometry: THREE.BufferGeometry): SolidShape[] {
  const isRound = ROUND_VOLUMES.has(name);
  const triangles = solidTriangles(name, geometry);
  if (isRound || SQUARE_VOLUMES.has(name)) return [measureVolume(triangles, isRound)];
  return shapesFromTriangles(triangles, null).filter(({ bottom, top }) => bottom < BODY_SLAB.to && top > BODY_SLAB.from);
}

function describeShape(shape: SolidShape): string {
  const sides = (["x", "z", "halfW", "halfD", "round", "bottom", "top"] as const).map((side) => `${side}: ${Math.round(shape[side] * 1000) / 1000}`);
  return `    { ${sides.join(", ")} },\n`;
}

export function writeWorldSolids(kit: KitModels): string {
  const rows = [...kit]
    .filter(([name]) => !name.includes("#") && !SOFT_PROPS.has(name) && !OVERHEAD_PROPS.has(name) && !DOOR_LEAVES.has(name))
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, geometry]) => `  ${name}: [\n${solidShapes(name, kit.get(name + FAR) ?? geometry).map(describeShape).join("")}  ],\n`);
  return `import type { SolidShape } from "@t3-office/protocol";

export const WORLD_SOLIDS = {
${rows.join("")}} as const satisfies Readonly<Record<string, readonly SolidShape[]>>;

export type SolidProp = keyof typeof WORLD_SOLIDS;
`;
}
