import * as THREE from "three";
import { decodeLook } from "@t3-office/protocol";
import type { GaitBody } from "../../gait3d.ts";
import { shapeBody } from "../anatomy.ts";
import { BONES, FIGURE_UNIT } from "../form.ts";
import { sewFigure } from "../sew.ts";
import { createSkeleton, gaitBodyOf } from "../skeleton.ts";

export function createWalker(lookCode: string): { readonly root: THREE.Object3D; readonly body: GaitBody } {
  const skeleton = createSkeleton(lookCode);
  const look = decodeLook(lookCode);
  const rest = shapeBody(look);
  const { position, skin } = sewFigure(look);
  for (const side of ["leftAnkle", "rightAnkle"] as const) {
    const [bone, joint] = [BONES.indexOf(side), rest.joint(side)];
    const shoe: number[] = [];
    for (let at = 0; at < position.length; at += 4) {
      const share = skin[at + 2]! / 255;
      if ((skin[at] === bone ? 1 - share : 0) + (skin[at + 1] === bone ? share : 0) < 1) continue;
      for (let axis = 0; axis < 3; axis += 1) shoe.push((position[at + axis]! / 32767) * FIGURE_UNIT - joint[axis]!);
    }
    skeleton[side].add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(shoe, 3))));
  }
  const root = new THREE.Group();
  root.add(skeleton.root);
  return { root, body: gaitBodyOf(root, skeleton) };
}
