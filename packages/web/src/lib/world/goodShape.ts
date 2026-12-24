import * as THREE from "three";
import { gripHeights, isSlicedAcross } from "../things/handling.ts";
import { type GoodShape, type PackedGeometry, TO_UNIT } from "./kitFormat.ts";

const RAISED = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const LAID = RAISED.clone().invert();
const QUARTER = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
const HALF_A_HAND = 0.035;
const box = new THREE.Box3();
const point = new THREE.Vector3();
const [near, far] = [new THREE.Vector3(), new THREE.Vector3()];

function sliceAt(corners: readonly THREE.Vector3[], axis: "y" | "z", at: number): THREE.Box3 {
  const slice = new THREE.Box3();
  for (let i = 0; i < corners.length; i += 3) {
    for (let k = 0; k < 3; k += 1) {
      const [a, b] = [corners[i + k]!, corners[i + ((k + 1) % 3)]!];
      if (a[axis] > at === b[axis] > at) continue;
      slice.expandByPoint(point.lerpVectors(near.copy(a), far.copy(b), (at - a[axis]) / (b[axis] - a[axis])));
    }
  }
  return slice;
}

const widthOf = ({ min, max }: THREE.Box3): number => max.x - min.x;

function bandAround(corners: readonly THREE.Vector3[], axis: "y" | "z", at: number): THREE.Box3 {
  return [-HALF_A_HAND, 0, HALF_A_HAND].map((off) => sliceAt(corners, axis, at + off)).reduce((all, slice) => all.union(slice));
}

export function measureGood({ position, index }: Pick<PackedGeometry, "position" | "index">, start: number, count: number, frame: THREE.Matrix4): GoodShape {
  const turn = RAISED.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(frame)).multiply(LAID);
  const spots = Array.from({ length: count }, (_, i) => new THREE.Vector3().fromArray(position, index[start + i]! * 4).divideScalar(TO_UNIT));
  const inFrame = (): THREE.Vector3[] => {
    const back = turn.clone().invert();
    return spots.map((spot) => spot.clone().applyQuaternion(back));
  };
  let corners = inFrame();
  const size = box.setFromPoints(corners).getSize(new THREE.Vector3());
  if (size.x > size.z) {
    turn.multiply(QUARTER);
    corners = inFrame();
    box.setFromPoints(corners).getSize(size);
  }
  const foot = box.getCenter(new THREE.Vector3()).setY(box.min.y);
  for (const corner of corners) corner.sub(foot);
  const measures = size.toArray();
  const isAcross = isSlicedAcross(measures);
  const slices = (isAcross ? [0] : gripHeights(measures)).map((at) => bandAround(corners, isAcross ? "z" : "y", at)).filter((slice) => !slice.isEmpty());
  const slice = slices.reduce((least, next) => (widthOf(next) < widthOf(least) ? next : least));
  const girth = { at: slice.getCenter(new THREE.Vector3()).toArray(), half: slice.getSize(new THREE.Vector3()).divideScalar(2).toArray() };
  return { foot: foot.applyQuaternion(turn).toArray(), turn: turn.toArray(), size: measures, girth };
}
