import * as THREE from "three";
import type { Vec } from "../../world/sculptor.ts";

const heading = new THREE.Vector3();
const from = new THREE.Vector3();
const turned = new THREE.Quaternion();
const size = new THREE.Vector3();

export function pointed(axis: Vec, at: Vec, to: Vec, ahead: number, scale: Vec = [1, 1, 1]): THREE.Matrix4 {
  heading.set(to[0] - at[0], to[1] - at[1], to[2] - at[2]).normalize();
  turned.setFromUnitVectors(from.set(...axis), heading);
  return new THREE.Matrix4().compose(heading.multiplyScalar(ahead).add(from.set(...at)), turned, size.set(...scale));
}
