import * as THREE from "three";
import type { GoodKind } from "../things/goodKinds.ts";
import { CLOSES_AROUND, gripHeights, isSlicedAcross, trayGrip } from "../things/handling.ts";
import { type GoodShape, type PackedGeometry, TO_UNIT } from "./kitFormat.ts";

const RAISED = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const LAID = RAISED.clone().invert();
const QUARTER = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
const HALF_A_HAND = 0.035;
const WRIST_OUT = 0.06;
const ROUNDED_OFF = 0.02;
const TOWARDS_THE_MIDDLE = [0, 0.25, 0.5, 0.75, 1] as const;
const box = new THREE.Box3();
const point = new THREE.Vector3();

function sliceAt(corners: readonly THREE.Vector3[], axis: "y" | "z", at: number): THREE.Vector3[] {
  const cuts: THREE.Vector3[] = [];
  for (let i = 0; i < corners.length; i += 3) {
    for (let k = 0; k < 3; k += 1) {
      const [a, b] = [corners[i + k]!, corners[i + ((k + 1) % 3)]!];
      if (a[axis] > at !== b[axis] > at) cuts.push(new THREE.Vector3().lerpVectors(a, b, (at - a[axis]) / (b[axis] - a[axis])));
    }
  }
  return cuts;
}

const bandAround = (corners: readonly THREE.Vector3[], axis: "y" | "z", at: number): THREE.Box3 => new THREE.Box3().setFromPoints([-HALF_A_HAND, 0, HALF_A_HAND].flatMap((off) => sliceAt(corners, axis, at + off)));
const widthOf = ({ min, max }: THREE.Box3): number => max.x - min.x;

function underAHand(corners: readonly THREE.Vector3[], cut: "y" | "z", at: number, axis: "x" | "z", middle: number): THREE.Box3 {
  const cuts = [-HALF_A_HAND, 0, HALF_A_HAND].flatMap((off) => sliceAt(corners, cut, at + off));
  const [from, to] = [middle - HALF_A_HAND, middle + HALF_A_HAND];
  const touched = new THREE.Box3();
  for (let i = 0; i < cuts.length; i += 2) {
    const [a, b] = cuts[i]![axis] < cuts[i + 1]![axis] ? [cuts[i]!, cuts[i + 1]!] : [cuts[i + 1]!, cuts[i]!];
    if (b[axis] < from || a[axis] > to || a[axis] === b[axis]) continue;
    for (const edge of [Math.max(from, a[axis]), Math.min(to, b[axis])]) touched.expandByPoint(point.lerpVectors(a, b, (edge - a[axis]) / (b[axis] - a[axis])));
  }
  return touched;
}

export function measureGood(kind: GoodKind, { position, index }: Pick<PackedGeometry, "position" | "index">, start: number, count: number, frame: THREE.Matrix4): GoodShape {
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
  const slices = (isAcross ? [0] : gripHeights(kind, measures)).map((at) => bandAround(corners, isAcross ? "z" : "y", at)).filter((slice) => !slice.isEmpty());
  const narrowest = slices.reduce((least, next) => (widthOf(next) < widthOf(least) ? next : least));
  const slice = widthOf(narrowest) / 2 < CLOSES_AROUND ? narrowest : slices[0]!;
  const at = slice.getCenter(new THREE.Vector3()).toArray();
  const half = slice.getSize(new THREE.Vector3()).divideScalar(2).toArray();
  const [back, front] = [slice.min.z + Math.min(half[2], WRIST_OUT), slice.max.x - Math.min(half[0], WRIST_OUT)];
  const besideAHand = (axis: "x" | "z", middle: number) => [underAHand(corners, "y", at[1], axis, middle), slice].find((touched) => !touched.isEmpty())!;
  const isFlat = ({ min, max }: THREE.Box3) => max.z - min.z > half[2] * 2 - ROUNDED_OFF;
  const near = TOWARDS_THE_MIDDLE.map((share) => THREE.MathUtils.lerp(front, at[0], share)).find((x) => isFlat(besideAHand("x", x))) ?? at[0];
  const [behind, beside, sole] = [besideAHand("z", back), besideAHand("x", near), underAHand(corners, "z", trayGrip(measures), "x", 0)];
  const girth: GoodShape["girth"] = { at, half, outside: [behind.min.x, at[1], back], under: [0, sole.isEmpty() ? 0 : sole.min.y, trayGrip(measures)], ends: [[near, at[1], beside.min.z], [near, at[1], beside.max.z]] };
  return { foot: foot.applyQuaternion(turn).toArray(), turn: turn.toArray(), size: measures, girth };
}
