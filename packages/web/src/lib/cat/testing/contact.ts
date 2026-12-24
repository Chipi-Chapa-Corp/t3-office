import * as THREE from "three";
import { FIGURE_UNIT, type PackedFigure } from "../../people/form.ts";
import { CAT_BONES, type CatBone, JOINTS, SOLE } from "../anatomy.ts";
import { type Pose, bendCat, createBones } from "../rig.ts";

export function lowestOf({ position, skin }: PackedFigure, pose: Pose): ReadonlyMap<CatBone, number> {
  const bones = createBones();
  bendCat(bones, pose);
  const lowest = new Map<CatBone, number>();
  const [point, joint] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let at = 0; at < position.length; at += 4) {
    const heightBy = (bone: CatBone) => {
      const [x, y, z] = JOINTS[bone];
      return point.fromArray(position, at).multiplyScalar(FIGURE_UNIT / 32767).sub(joint.set(x, y, z)).applyMatrix4(bones[bone]).y;
    };
    const [from, to] = [CAT_BONES[skin[at]!]!, CAT_BONES[skin[at + 1]!]!];
    const height = THREE.MathUtils.lerp(heightBy(from), heightBy(to), skin[at + 2]! / 255);
    lowest.set(from, Math.min(lowest.get(from) ?? Infinity, height));
  }
  return lowest;
}

export function soleOf(pose: Pose, paw: "leftFore" | "rightFore" | "leftHind" | "rightHind"): number {
  const bones = createBones();
  bendCat(bones, pose);
  const [flank, isFore] = [paw.startsWith("left") ? "left" : "right", paw.endsWith("Fore")] as const;
  const joint: CatBone = isFore ? `${flank}Paw` : `${flank}Toes`;
  const [x, , z] = SOLE[isFore ? "fore" : "hind"];
  const rest = new THREE.Vector3(flank === "left" ? x : -x, 0, z).sub(new THREE.Vector3(...JOINTS[joint]));
  return rest.applyMatrix4(bones[joint]).distanceTo(new THREE.Vector3(...(pose[paw] as [number, number, number])));
}
