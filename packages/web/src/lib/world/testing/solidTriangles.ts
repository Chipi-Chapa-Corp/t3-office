import type * as THREE from "three";
import { KIT_UNIT, MATTE_CODE } from "../kitBatch.ts";

const TREES: ReadonlySet<string> = new Set(["grand_oak", "oak_a", "oak_b", "maple", "cherry", "birch", "birch_gold", "poplar", "willow", "pine_a", "pine_b"]);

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
    .filter((corners) => !isTree || (!corners.some(isFoliage) && Math.min(...corners.map((vertex) => position.getY(vertex))) < BRANCHES_FROM))
    .flatMap((corners) => corners.flatMap((v) => [position.getX(v), position.getY(v), position.getZ(v)].map((value) => value * KIT_UNIT)));
}
