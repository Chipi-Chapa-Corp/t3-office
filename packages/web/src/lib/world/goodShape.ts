import * as THREE from "three";
import { type GoodShape, KIT_UNIT, type PackedGeometry } from "./kitFormat.ts";

const FULL_REACH = 32767;
const UPRIGHT = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
const box = new THREE.Box3();
const point = new THREE.Vector3();
const size = new THREE.Vector3();
const axes = new THREE.Matrix4();

export function measureGood({ position, index }: Pick<PackedGeometry, "position" | "index">, start: number, count: number, frame: THREE.Matrix4): GoodShape {
  const turn = new THREE.Quaternion().setFromRotationMatrix(axes.extractRotation(frame).premultiply(UPRIGHT).multiply(new THREE.Matrix4().copy(UPRIGHT).invert()));
  const back = turn.clone().invert();
  box.makeEmpty();
  for (let i = start; i < start + count; i += 1) {
    const at = index[i]! * 4;
    box.expandByPoint(point.set(position[at]!, position[at + 1]!, position[at + 2]!).multiplyScalar(KIT_UNIT / FULL_REACH).applyQuaternion(back));
  }
  box.getSize(size);
  const foot = box.getCenter(point).setY(box.min.y).applyQuaternion(turn);
  return { foot: foot.toArray(), turn: turn.toArray(), size: size.toArray() };
}
