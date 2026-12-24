import * as THREE from "three";
import { FIGURE_UNIT, type PackedFigure } from "../../people/form.ts";
import { CAT_BONES, type CatBone, JOINTS } from "../anatomy.ts";
import { type Beast, CAT } from "../beast.ts";
import { type Pose, Rig } from "../rig.ts";

function* pointsOf({ position, skin }: PackedFigure, pose: Pose): Generator<readonly [CatBone, THREE.Vector3]> {
  const rig = new Rig(CAT);
  rig.bend(pose);
  const joint = new THREE.Vector3();
  for (let at = 0; at < position.length; at += 4) {
    const by = (bone: CatBone) => new THREE.Vector3().fromArray(position, at).multiplyScalar(FIGURE_UNIT / 32767).sub(joint.fromArray(JOINTS[bone])).applyMatrix4(rig.bones[bone]);
    const [from, to] = [CAT_BONES[skin[at]!]!, CAT_BONES[skin[at + 1]!]!];
    yield [from, by(from).lerp(by(to), skin[at + 2]! / 255)];
  }
}

export function lowestOf(figure: PackedFigure, pose: Pose): ReadonlyMap<CatBone, number> {
  const lowest = new Map<CatBone, number>();
  for (const [bone, { y }] of pointsOf(figure, pose)) lowest.set(bone, Math.min(lowest.get(bone) ?? Infinity, y));
  return lowest;
}

export function trianglesOf(figure: PackedFigure, pose: Pose): Float32Array {
  const surface = Array.from(pointsOf(figure, pose), ([, point]) => point.toArray());
  return Float32Array.from(Array.from(figure.index).flatMap((v) => surface[v]!));
}

const surfaces = new WeakMap<Pose, readonly THREE.Vector3[]>();

export function heightAt(figure: PackedFigure, pose: Pose, x: number, z: number): number {
  const surface = surfaces.get(pose) ?? Array.from(pointsOf(figure, pose), ([, point]) => point);
  surfaces.set(pose, surface);
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 1, z), new THREE.Vector3(0, -1, 0));
  const [a, b, c, hit] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let height = 0;
  for (let i = 0; i < figure.index.length; i += 3) {
    [a, b, c].forEach((corner, k) => corner.copy(surface[figure.index[i + k]!]!));
    if (ray.ray.intersectTriangle(a, b, c, false, hit)) height = Math.max(height, hit.y);
  }
  return height;
}

export function soleOf(beast: Beast, pose: Pose, paw: "leftFore" | "rightFore" | "leftHind" | "rightHind"): number {
  const rig = new Rig(beast);
  rig.bend(pose);
  const [flank, isFore] = [paw.startsWith("left") ? "left" : "right", paw.endsWith("Fore")] as const;
  const joint: CatBone = isFore ? `${flank}Paw` : `${flank}Toes`;
  const [x, , z] = beast.sole[isFore ? "fore" : "hind"];
  const rest = new THREE.Vector3(flank === "left" ? x : -x, 0, z).sub(new THREE.Vector3(...beast.joints[joint]));
  return rest.applyMatrix4(rig.bones[joint]).distanceTo(new THREE.Vector3(...(pose[paw] as [number, number, number])));
}
