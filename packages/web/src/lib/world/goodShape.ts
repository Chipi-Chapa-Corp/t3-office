import * as THREE from "three";
import { type GoodShape, type PackedGeometry, TO_UNIT } from "./kitFormat.ts";

const RAISED = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const LAID = RAISED.clone().invert();
const QUARTER = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
const box = new THREE.Box3();
const point = new THREE.Vector3();

export function measureGood({ position, index }: Pick<PackedGeometry, "position" | "index">, start: number, count: number, frame: THREE.Matrix4): GoodShape {
  const turn = RAISED.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(frame)).multiply(LAID);
  const around = (): THREE.Vector3 => {
    const back = turn.clone().invert();
    box.makeEmpty();
    for (let i = start; i < start + count; i += 1) box.expandByPoint(point.fromArray(position, index[i]! * 4).divideScalar(TO_UNIT).applyQuaternion(back));
    return box.getSize(new THREE.Vector3());
  };
  let size = around();
  if (size.x > size.z) {
    turn.multiply(QUARTER);
    size = around();
  }
  const foot = box.getCenter(point).setY(box.min.y).applyQuaternion(turn);
  return { foot: foot.toArray(), turn: turn.toArray(), size: size.toArray() };
}
