import * as THREE from "three";
import { BODY_SLAB, type SolidShape } from "@t3-office/protocol";
import { shapesFromTriangles } from "../../physics/deriveSolids.ts";
import { usesOf } from "../../things/uses.ts";
import { HALLWAY_PROPS } from "../houses/open/hallwayProps.ts";
import { YARD_PROPS } from "../houses/open/yardProps.ts";
import type { KitModels } from "./kitModels.ts";
import { KIT_UNIT, MATTE_CODE } from "../kitFormat.ts";
import { SHRUBS } from "../plan.ts";
import { COLLIDED_BY_THE_LAYOUT, DOOR_LEAVES, OVERHEAD_PROPS, SOFT_PROPS } from "../solids.ts";
import { TREE_FORMS } from "../trees.ts";
import { FAR } from "../vehicles/catalog.ts";

type Point = readonly [x: number, y: number, z: number];
type Polygon = readonly Point[];

function clip(polygon: Polygon, axis: 0 | 1 | 2, limit: number, keepsAbove: boolean): Polygon {
  const clipped: Point[] = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const isInsideA = keepsAbove ? a[axis] >= limit : a[axis] <= limit;
    const isInsideB = keepsAbove ? b[axis] >= limit : b[axis] <= limit;
    if (isInsideA) clipped.push(a);
    if (isInsideA !== isInsideB) {
      const share = (limit - a[axis]) / (b[axis] - a[axis]);
      clipped.push([a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share]);
    }
  }
  return clipped;
}

const TREES: ReadonlySet<string> = new Set([...Object.keys(TREE_FORMS), "street_tree"]);
const POTTED: ReadonlySet<string> = new Set(["window_plants", "flower_steps", "palm_pot", "till_counter", "cafe_table"]);
const SQUARE_VOLUMES: ReadonlySet<string> = new Set(["hedge", "pavement_menu"]);
const ROUND_VOLUMES: ReadonlySet<string> = new Set([...[...SHRUBS].filter((name) => !SQUARE_VOLUMES.has(name)), "topiary", "small_plant", "fountain", "windmill", "hydrant"]);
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

function measureTrunk(triangles: readonly number[]): SolidShape {
  const corner = (at: number): Point => [triangles[at]!, triangles[at + 1]!, triangles[at + 2]!];
  const points = Array.from({ length: triangles.length / 9 }, (_, i) => [corner(i * 9), corner(i * 9 + 3), corner(i * 9 + 6)])
    .flatMap((triangle) => clip(clip(triangle, 1, BODY_SLAB.from, true), 1, BODY_SLAB.to, false));
  const middle = (axis: 0 | 2) => (Math.max(...points.map((p) => p[axis])) + Math.min(...points.map((p) => p[axis]))) / 2;
  const [x, z] = [middle(0), middle(2)];
  return { x, z, halfW: 0, halfD: 0, round: Math.max(...points.map((p) => Math.hypot(p[0] - x, p[2] - z))), bottom: 0, top: BODY_SLAB.to };
}

function partsAtRest(name: string, kit: KitModels): number[] {
  return usesOf(name).flatMap(({ moves }) => (moves?.parts ?? []).flatMap(({ asset, at, pose }) => {
    const { shift = [0, 0, 0], turn = [0, 0, 0] } = pose({ state: 0, seconds: moves!.lasts, clock: 0, hour: 0 });
    const resting = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(new THREE.Vector3(...at).add(new THREE.Vector3(...shift)));
    const triangles = solidTriangles(asset, kit.get(asset)!);
    return Array.from({ length: triangles.length / 3 }, (_, i) => new THREE.Vector3().fromArray(triangles, i * 3).applyMatrix4(resting).toArray()).flat();
  }));
}

function solidShapes(name: string, geometry: THREE.BufferGeometry, kit: KitModels): SolidShape[] {
  const isRound = ROUND_VOLUMES.has(name);
  const triangles = [...solidTriangles(name, geometry), ...partsAtRest(name, kit)];
  if (TREES.has(name)) return [measureTrunk(triangles)];
  if (isRound || SQUARE_VOLUMES.has(name)) return [measureVolume(triangles, isRound)];
  return shapesFromTriangles(triangles, null).filter(({ bottom, top }) => bottom < BODY_SLAB.to && top > BODY_SLAB.from);
}

function describeShape(shape: SolidShape): string {
  const sides = (["x", "z", "halfW", "halfD", "round", "bottom", "top"] as const).map((side) => `${side}: ${Math.round(shape[side] * 1000) / 1000}`);
  return `    { ${sides.join(", ")} },\n`;
}

export function writeWorldSolids(kit: KitModels): string {
  const rows = [...kit]
    .filter(([name]) => !name.includes("#") && !(name in HALLWAY_PROPS) && !(name in YARD_PROPS) && !SOFT_PROPS.has(name) && !OVERHEAD_PROPS.has(name) && !DOOR_LEAVES.has(name) && !COLLIDED_BY_THE_LAYOUT.has(name))
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, geometry]) => `  ${name}: [\n${solidShapes(name, kit.get(name + FAR) ?? geometry, kit).map(describeShape).join("")}  ],\n`);
  return `import type { SolidShape } from "@t3-office/protocol";

export const WORLD_SOLIDS = {
${rows.join("")}} as const satisfies Readonly<Record<string, readonly SolidShape[]>>;

export type SolidProp = keyof typeof WORLD_SOLIDS;
`;
}
