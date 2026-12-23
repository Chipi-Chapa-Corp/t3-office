import * as THREE from "three";

export interface DirectLeaf {
  readonly object: THREE.Object3D;
  readonly material: THREE.Material | THREE.Material[] | null;
  readonly castsShadow: boolean;
  readonly drawables: readonly THREE.Object3D[];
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

function needsTwoPasses(material: THREE.Material | THREE.Material[] | null): material is THREE.Material {
  return (
    material !== null &&
    !Array.isArray(material) &&
    material.transparent &&
    material.side === THREE.DoubleSide &&
    !material.forceSinglePass
  );
}

export function isCurrentDirect({ object, material, drawables }: DirectLeaf): boolean {
  return materialOf(object) === material && drawables.length === (needsTwoPasses(material) ? 2 : 1);
}

export function describeDirect(object: THREE.Object3D, castsShadow: boolean): DirectLeaf {
  const view = { children: { value: NO_CHILDREN }, castShadow: { value: castsShadow } };
  const material = materialOf(object);
  if (needsTwoPasses(material)) {
    const drawables = [THREE.BackSide, THREE.FrontSide].map((side) => {
      const oneSided = Object.create(material, { side: { value: side } }) as THREE.Material;
      return Object.create(object, { ...view, material: { value: oneSided } }) as THREE.Object3D;
    });
    return { object, material, castsShadow, drawables, node: 0 };
  }
  const drawable =
    object.children.length === 0 && object.castShadow === castsShadow
      ? object
      : (Object.create(object, view) as THREE.Object3D);
  return { object, material, castsShadow, drawables: [drawable], node: 0 };
}
