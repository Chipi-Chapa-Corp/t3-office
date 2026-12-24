import * as THREE from "three";
import type { UniformValue } from "./uniforms.ts";

type AnyMaterial = THREE.MeshPhysicalMaterial & THREE.PointsMaterial & THREE.SpriteMaterial;
type Reader = (material: AnyMaterial) => UniformValue;

const scratchColor = new THREE.Color();
const scratchScale = new THREE.Vector2();

function mirrored(scale: THREE.Vector2, side: THREE.Side): THREE.Vector2 {
  return side === THREE.BackSide ? scratchScale.copy(scale).negate() : scale;
}

function transformOf(texture: THREE.Texture): THREE.Matrix3 {
  if (texture.matrixAutoUpdate) texture.updateMatrix();
  return texture.matrix;
}

const VALUE_READERS: Readonly<Record<string, Reader>> = {
  diffuse: ({ color }) => color,
  opacity: ({ opacity }) => opacity,
  emissive: ({ emissive, emissiveIntensity }) => scratchColor.copy(emissive).multiplyScalar(emissiveIntensity),
  roughness: ({ roughness }) => roughness,
  metalness: ({ metalness }) => metalness,
  alphaTest: ({ alphaTest }) => alphaTest,
  normalScale: ({ normalScale, side }) => mirrored(normalScale, side),
  bumpScale: ({ bumpScale, side }) => (side === THREE.BackSide ? -bumpScale : bumpScale),
  displacementScale: ({ displacementScale }) => displacementScale,
  displacementBias: ({ displacementBias }) => displacementBias,
  aoMapIntensity: ({ aoMapIntensity }) => aoMapIntensity,
  lightMapIntensity: ({ lightMapIntensity }) => lightMapIntensity,
  ior: ({ ior }) => ior,
  reflectivity: ({ reflectivity }) => reflectivity,
  specularIntensity: ({ specularIntensity }) => specularIntensity,
  specularColor: ({ specularColor }) => specularColor,
  clearcoat: ({ clearcoat }) => clearcoat,
  clearcoatRoughness: ({ clearcoatRoughness }) => clearcoatRoughness,
  clearcoatNormalScale: ({ clearcoatNormalScale, side }) => mirrored(clearcoatNormalScale, side),
  sheenColor: ({ sheenColor, sheen }) => scratchColor.copy(sheenColor).multiplyScalar(sheen),
  sheenRoughness: ({ sheenRoughness }) => sheenRoughness,
  iridescence: ({ iridescence }) => iridescence,
  iridescenceIOR: ({ iridescenceIOR }) => iridescenceIOR,
  iridescenceThicknessMinimum: ({ iridescenceThicknessRange }) => iridescenceThicknessRange[0],
  iridescenceThicknessMaximum: ({ iridescenceThicknessRange }) => iridescenceThicknessRange[1],
  anisotropyVector: ({ anisotropy, anisotropyRotation }) =>
    scratchScale.set(anisotropy * Math.cos(anisotropyRotation), anisotropy * Math.sin(anisotropyRotation)),
  rotation: ({ rotation }) => rotation,
  uvTransform: ({ map }) => transformOf(map!),
};

const TRANSFORM = /^(\w+)Transform$/;

export function readerOf(name: string): Reader | null {
  const reader = VALUE_READERS[name];
  if (reader) return reader;
  const map = TRANSFORM.exec(name)?.[1] as "map" | undefined;
  return map ? (material) => transformOf(material[map]!) : null;
}
