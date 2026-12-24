import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const HANDSET = { half: 0.082, thick: 0.0135 } as const;

const BAKELITE = 0x1d1b1e;

function cup(side: -1 | 1): THREE.BufferGeometry {
  const profile = [[0, -0.036], [0.021, -0.036], [0.0265, -0.032], [0.0275, -0.02], [0.023, -0.006], [0.0125, 0.006], [0, 0.009]] as const;
  return new THREE.LatheGeometry(profile.map(([radius, up]) => new THREE.Vector2(radius, up)), 26).rotateZ(-side * 0.16).translate(side * HANDSET.half, 0.002, 0);
}

export function buildHandset(): THREE.Mesh {
  const spine = new THREE.CatmullRomCurve3([-1, -0.72, 0, 0.72, 1].map((share) => new THREE.Vector3(share * HANDSET.half, 0.016 - 0.012 * share ** 2, 0)));
  const grip = new THREE.TubeGeometry(spine, 24, HANDSET.thick, 14);
  return new THREE.Mesh(mergeGeometries([grip, cup(-1), cup(1)]), new THREE.MeshStandardMaterial({ color: BAKELITE, roughness: 0.28, metalness: 0.08 }));
}
