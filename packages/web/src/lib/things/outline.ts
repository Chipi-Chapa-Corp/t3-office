import * as THREE from "three";
import { KIT_UNIT } from "../world/kitFormat.ts";
import type { Kit } from "../world/kitMesh.ts";
import { CELL, PACKED } from "./surface.ts";
import type { Leaning, ThingSpec } from "./thing.ts";

const HALF = 120;
const SIDE = HALF * 2;

const TILT = new THREE.Euler(0, 0, 0, "YXZ");
const outlines = new WeakMap<Leaning, Outline>();

export interface Outline {
  readonly columns: readonly number[];
  readonly rows: readonly number[];
  readonly outs: readonly number[];
  readonly span: readonly [first: number, last: number];
}

function trace(kit: Kit, { pieces }: ThingSpec, { toward, rest: { roll, lift, motion } }: Leaning): Outline {
  const tilt = new THREE.Matrix4().makeRotationFromEuler(TILT.set(0, -toward, roll)).setPosition(0, lift, 0);
  const outermost = new Float32Array(SIDE * SIDE).fill(-Infinity);
  const { array, itemSize } = kit.geometry.attributes.position!;
  const unit = (KIT_UNIT * PACKED) / CELL;
  const mark = (x: number, y: number, z: number) => {
    const cell = (Math.round(x) + HALF) * SIDE + Math.round(y);
    if (z > outermost[cell]!) outermost[cell] = z;
  };
  for (const { asset, matrix } of pieces(motion)) {
    if (!matrix) continue;
    const { start, count } = kit.modelOf(asset);
    const corners = kit.geometry.index!.array.subarray(start, start + count);
    let [first, last] = [Infinity, 0];
    for (const corner of corners) [first, last] = [Math.min(first, corner), Math.max(last, corner)];
    const points = new Float32Array((last - first + 1) * 3);
    const { elements: m } = tilt.clone().multiply(matrix);
    for (let to = 0, from = first * itemSize; to < points.length; to += 3, from += itemSize) {
      const x = array[from]! * unit;
      const y = array[from + 1]! * unit;
      const z = array[from + 2]! * unit;
      for (let axis = 0; axis < 3; axis += 1) points[to + axis] = m[axis]! * x + m[axis + 4]! * y + m[axis + 8]! * z + m[axis + 12]! / CELL;
      mark(points[to]!, points[to + 1]!, points[to + 2]!);
    }
    for (let at = 0; at < count; at += 3) {
      const i = (corners[at]! - first) * 3;
      const j = (corners[at + 1]! - first) * 3;
      const k = (corners[at + 2]! - first) * 3;
      const [x, y, z] = [points[i]!, points[i + 1]!, points[i + 2]!];
      const [bx, by, bz] = [points[j]! - x, points[j + 1]! - y, points[j + 2]! - z];
      const [cx, cy, cz] = [points[k]! - x, points[k + 1]! - y, points[k + 2]! - z];
      const steps = Math.ceil(Math.sqrt(Math.max(bx * bx + by * by + bz * bz, cx * cx + cy * cy + cz * cz, (bx - cx) ** 2 + (by - cy) ** 2 + (bz - cz) ** 2)));
      if (steps < 2) continue;
      for (let v = 0; v <= steps; v += 1) for (let w = 0; w <= steps - v; w += 1) mark(x + (bx * v + cx * w) / steps, y + (by * v + cy * w) / steps, z + (bz * v + cz * w) / steps);
    }
  }
  const cells = Array.from(outermost.keys()).filter((cell) => outermost[cell]! > -Infinity).sort((a, b) => outermost[b]! - outermost[a]!);
  const columns = cells.map((cell) => Math.floor(cell / SIDE) - HALF);
  return { columns, rows: cells.map((cell) => cell % SIDE), outs: cells.map((cell) => outermost[cell]! * CELL), span: [Math.min(...columns), Math.max(...columns)] };
}

export function outlineOf(kit: Kit, spec: ThingSpec, way: Leaning): Outline {
  const known = outlines.get(way);
  if (known) return known;
  const outline = trace(kit, spec, way);
  outlines.set(way, outline);
  return outline;
}
