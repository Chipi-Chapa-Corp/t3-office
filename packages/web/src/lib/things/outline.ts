import * as THREE from "three";
import { KIT_UNIT } from "../world/kitFormat.ts";
import type { Kit } from "../world/kitMesh.ts";
import { CELL, PACKED } from "./surface.ts";
import type { Leaning, ThingSpec } from "./thing.ts";

const HALF = 120;
const SIDE = HALF * 2;
const MARKS_AT_ONCE = 8_000;
const PER_CELL = Math.SQRT2;
const FINE = 2 ** 17;

const TILT = new THREE.Euler(0, 0, 0, "YXZ");
const outlines = new WeakMap<Leaning, Outline>();

export interface Outline {
  readonly columns: readonly number[];
  readonly rows: readonly number[];
  readonly outs: readonly number[];
  readonly span: readonly [first: number, last: number];
}

function* trace(kit: Kit, { pieces }: ThingSpec, { toward, rest: { roll, lift, motion } }: Leaning): Generator<null, Outline> {
  const tilt = new THREE.Matrix4().makeRotationFromEuler(TILT.set(0, -toward, roll)).setPosition(0, lift, 0);
  const outermost = new Float32Array(SIDE * SIDE).fill(-Infinity);
  const { array, itemSize } = kit.geometry.attributes.position!;
  const unit = (KIT_UNIT * PACKED) / CELL;
  const mark = (x: number, y: number, z: number) => {
    const cell = (Math.round(x) + HALF) * SIDE + Math.round(y);
    if (z > outermost[cell]!) outermost[cell] = z;
  };
  let marks = 0;
  for (const { asset, matrix } of pieces(motion)) {
    if (!matrix) continue;
    const { start, count } = kit.modelOf(asset);
    const corners = kit.geometry.index!.array.subarray(start, start + count);
    let [first, last] = [Infinity, 0];
    for (const corner of corners) {
      if (corner < first) first = corner;
      if (corner > last) last = corner;
    }
    yield null;
    const points = new Float32Array((last - first + 1) * 3);
    const { elements: m } = tilt.clone().multiply(matrix);
    for (let to = 0, from = first * itemSize; to < points.length; to += 3, from += itemSize) {
      const x = array[from]! * unit;
      const y = array[from + 1]! * unit;
      const z = array[from + 2]! * unit;
      for (let axis = 0; axis < 3; axis += 1) points[to + axis] = m[axis]! * x + m[axis + 4]! * y + m[axis + 8]! * z + m[axis + 12]! / CELL;
      mark(points[to]!, points[to + 1]!, points[to + 2]!);
    }
    const apart = (i: number, j: number) => Math.sqrt((points[i]! - points[j]!) ** 2 + (points[i + 1]! - points[j + 1]!) ** 2 + (points[i + 2]! - points[j + 2]!) ** 2);
    for (let at = 0; at < count; at += 3) {
      if (marks > MARKS_AT_ONCE) {
        marks = 0;
        yield null;
      }
      let i = (corners[at]! - first) * 3;
      let j = (corners[at + 1]! - first) * 3;
      let k = (corners[at + 2]! - first) * 3;
      let [ij, jk, ki] = [apart(i, j), apart(j, k), apart(k, i)];
      if (ij < jk && ij < ki) [i, j, k, ij, jk, ki] = [k, i, j, ki, ij, jk];
      else if (ki < jk) [i, j, k, ij, jk, ki] = [j, k, i, jk, ki, ij];
      const long = Math.ceil(Math.max(ij, ki) * PER_CELL);
      marks += 1;
      if (long < 2) continue;
      const [x, y, z] = [points[i]!, points[i + 1]!, points[i + 2]!];
      for (let v = 1; v <= long; v += 1) {
        const wide = Math.max(1, Math.ceil((jk * PER_CELL * v) / long));
        for (let w = 0; w <= wide; w += 1) {
          const c = (v * w) / (long * wide);
          const b = v / long - c;
          const a = 1 - b - c;
          mark(a * x + b * points[j]! + c * points[k]!, a * y + b * points[j + 1]! + c * points[k + 1]!, a * z + b * points[j + 2]! + c * points[k + 2]!);
        }
        marks += wide + 1;
      }
    }
  }
  yield null;
  const outermostFirst: number[] = [];
  for (let cell = 0; cell < outermost.length; cell += 1) {
    if (outermost[cell]! > -Infinity) outermostFirst.push(Math.round((SIDE - outermost[cell]!) * FINE) * outermost.length + cell);
  }
  yield null;
  const cells = Array.from(Float64Array.from(outermostFirst).sort(), (key) => key % outermost.length);
  yield null;
  const columns = cells.map((cell) => Math.floor(cell / SIDE) - HALF);
  return { columns, rows: cells.map((cell) => cell % SIDE), outs: cells.map((cell) => outermost[cell]! * CELL), span: [Math.min(...columns), Math.max(...columns)] };
}

export function* outlineOf(kit: Kit, spec: ThingSpec, way: Leaning): Generator<null, Outline> {
  const outline = outlines.get(way) ?? (yield* trace(kit, spec, way));
  outlines.set(way, outline);
  return outline;
}
