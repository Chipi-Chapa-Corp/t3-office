import * as THREE from "three";
import { KIT_UNIT } from "../world/kitFormat.ts";
import type { Kit } from "../world/kitMesh.ts";
import type { Leaning, ThingSpec } from "./thing.ts";

const CELL = 0.025;
const HALF = 60;
const SIDE = HALF * 2;

const TILT = new THREE.Euler(0, 0, 0, "YXZ");
const outlines = new WeakMap<Leaning, readonly THREE.Vector3[]>();

function trace(kit: Kit, { pieces }: ThingSpec, { toward, rest: { roll, lift, motion } }: Leaning): readonly THREE.Vector3[] {
  const tilt = new THREE.Matrix4().makeRotationFromEuler(TILT.set(0, -toward, roll)).setPosition(0, lift, 0);
  const untilt = tilt.clone().invert();
  const outermost = new Float32Array(SIDE * SIDE).fill(-Infinity);
  const { index, attributes: { position } } = kit.geometry;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const { asset, matrix } of pieces(motion)) {
    if (!matrix) continue;
    const { start, count } = kit.modelOf(asset);
    const place = tilt.clone().multiply(matrix);
    const read = (corner: THREE.Vector3, i: number) => corner.fromBufferAttribute(position!, index!.getX(i)).multiplyScalar(KIT_UNIT).applyMatrix4(place);
    for (let i = start; i < start + count; i += 3) {
      read(a, i);
      read(b, i + 1).sub(a);
      read(c, i + 2).sub(a);
      const steps = Math.max(1, Math.ceil(Math.max(b.length(), c.length(), b.distanceTo(c)) / CELL));
      for (let j = 0; j <= steps; j += 1) {
        for (let k = 0; k <= steps - j; k += 1) {
          const [u, v] = [j / steps, k / steps];
          const cell = (Math.round((a.x + b.x * u + c.x * v) / CELL) + HALF) * SIDE + Math.round((a.y + b.y * u + c.y * v) / CELL);
          const out = a.z + b.z * u + c.z * v;
          if (out > outermost[cell]!) outermost[cell] = out;
        }
      }
    }
  }
  return Array.from(outermost).flatMap((out, cell) =>
    out === -Infinity ? [] : [new THREE.Vector3((Math.floor(cell / SIDE) - HALF) * CELL, (cell % SIDE) * CELL, out).applyMatrix4(untilt)],
  );
}

export function outlineOf(kit: Kit, spec: ThingSpec, way: Leaning): readonly THREE.Vector3[] {
  const known = outlines.get(way);
  if (known) return known;
  const outline = trace(kit, spec, way);
  outlines.set(way, outline);
  return outline;
}
