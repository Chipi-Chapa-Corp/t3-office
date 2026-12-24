import * as THREE from "three";

export interface DirectLeaf {
  readonly object: THREE.Object3D;
  readonly material: THREE.Material | THREE.Material[] | null;
  readonly castsShadow: boolean;
  readonly drawable: THREE.Object3D;
  node: number;
}

const NO_CHILDREN: readonly THREE.Object3D[] = [];

export function isDrawable(object: THREE.Object3D): boolean {
  return (
    object instanceof THREE.Mesh ||
    object instanceof THREE.Line ||
    object instanceof THREE.Points ||
    object instanceof THREE.Sprite ||
    object instanceof THREE.Light
  );
}

function materialOf(object: THREE.Object3D): THREE.Material | THREE.Material[] | null {
  return object instanceof THREE.Mesh ? (object.material as THREE.Material | THREE.Material[]) : null;
}

export function isCurrentDirect({ object, material }: DirectLeaf): boolean {
  return materialOf(object) === material;
}

export function describeDirect(object: THREE.Object3D, castsShadow: boolean): DirectLeaf {
  const material = materialOf(object);
  for (const surface of [material ?? []].flat()) surface.forceSinglePass = true;
  const drawable =
    object.children.length === 0 && object.castShadow === castsShadow
      ? object
      : (Object.create(object, { children: { value: NO_CHILDREN }, castShadow: { value: castsShadow } }) as THREE.Object3D);
  return { object, material, castsShadow, drawable, node: 0 };
}
