import * as THREE from "three";
import {
  createBacksideInkOutlineMaterial,
  createInkOutlineMaterial,
  getBacksideInkOutlineMaterial,
  getInkOutlineMaterial,
} from "../stylizedToon.ts";
import type { ArenaAttributes } from "./geometryArena.ts";

export const SURFACE_TEXELS = 3;
export const SURFACE_VALUES = 8;
const MAX_EXPANDED_INSTANCES = 256;

export interface BatchRecipe {
  readonly key: string;
  readonly attributes: ArenaAttributes;
  createMaterial(surfaces: { value: THREE.DataTexture }): THREE.Material;
}

const SURFACE_VERTEX_DECLARATION = `
uniform highp sampler2D surfaceTexture;
flat varying vec4 vSurfaceColor;
flat varying vec4 vSurfaceEmissive;
flat varying float vReceivesShadow;
attribute vec2 aMatProps;
varying vec2 vMatProps;`;

const SURFACE_FRAGMENT_DECLARATION = `
flat varying vec4 vSurfaceColor;
flat varying vec4 vSurfaceEmissive;
flat varying float vReceivesShadow;
varying vec2 vMatProps;`;

const SURFACE_VERTEX = `
{
  int surfaceSize = textureSize( surfaceTexture, 0 ).x;
  int surfaceTexel = int( getIndirectIndex( gl_DrawID ) ) * ${SURFACE_TEXELS};
  ivec2 surfaceCoord = ivec2( surfaceTexel % surfaceSize, surfaceTexel / surfaceSize );
  vSurfaceColor = texelFetch( surfaceTexture, surfaceCoord, 0 );
  vSurfaceEmissive = texelFetch( surfaceTexture, surfaceCoord + ivec2( 1, 0 ), 0 );
  vReceivesShadow = texelFetch( surfaceTexture, surfaceCoord + ivec2( 2, 0 ), 0 ).r;
  vMatProps = aMatProps;
}`;

function hasPlainState(material: THREE.Material): boolean {
  return (
    material.visible &&
    !material.transparent &&
    material.alphaTest === 0 &&
    !material.alphaHash &&
    !material.alphaToCoverage &&
    material.blending === THREE.NormalBlending &&
    material.depthTest &&
    material.depthWrite &&
    material.depthFunc === THREE.LessEqualDepth &&
    material.colorWrite &&
    material.toneMapped &&
    !material.stencilWrite &&
    !material.polygonOffset &&
    !material.dithering &&
    material.clippingPlanes === null
  );
}

function hasDrawableShape(mesh: THREE.Mesh): boolean {
  const { geometry } = mesh;
  return (
    !(mesh instanceof THREE.InstancedMesh && (mesh.instanceColor !== null || mesh.count > MAX_EXPANDED_INSTANCES)) &&
    !(mesh instanceof THREE.BatchedMesh) &&
    !(mesh instanceof THREE.SkinnedMesh) &&
    mesh.renderOrder === 0 &&
    mesh.frustumCulled &&
    mesh.layers.mask === 1 &&
    mesh.customDepthMaterial === undefined &&
    geometry.hasAttribute("position") &&
    geometry.hasAttribute("normal") &&
    Object.keys(geometry.morphAttributes).length === 0 &&
    geometry.drawRange.start === 0 &&
    geometry.drawRange.count === Infinity &&
    mesh.matrixWorld.determinant() > 0
  );
}

const TEXTURE_SLOTS = ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap", "bumpMap"] as const;

function describePhysicalLayers(material: THREE.MeshStandardMaterial): string | null {
  if (!(material instanceof THREE.MeshPhysicalMaterial)) return "";
  const { clearcoat, clearcoatRoughness, ior, specularIntensity, specularColor } = material;
  if (material.sheen > 0 || material.transmission > 0 || material.iridescence > 0 || material.anisotropy > 0) return null;
  if (material.clearcoatMap || material.clearcoatNormalMap || material.clearcoatRoughnessMap) return null;
  if (material.specularColorMap || material.specularIntensityMap) return null;
  const isDielectric = ior === 1.5 && specularIntensity === 1 && specularColor.getHex() === 0xffffff;
  if (clearcoat === 0 && isDielectric) return "";
  return [clearcoat, clearcoatRoughness, ior, specularIntensity, specularColor.getHexString()].join(",");
}

function describeStandardMaterial(mesh: THREE.Mesh, material: THREE.MeshStandardMaterial): BatchRecipe | null {
  const { geometry } = mesh;
  const merged = geometry.hasAttribute("aMatProps");
  const plain = material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
  const layers = describePhysicalLayers(material);
  if ((!plain && !merged) || layers === null) return null;
  if (material.envMap || material.lightMap || material.alphaMap || material.displacementMap || material.wireframe || !material.fog) {
    return null;
  }
  const attributes: Record<string, number> = { position: 3, normal: 3 };
  const textures = TEXTURE_SLOTS.map((slot) => material[slot]);
  if (textures.some((texture) => texture !== null)) {
    if (textures.some((texture) => texture !== null && texture.channel !== 0) || !geometry.hasAttribute("uv")) return null;
    attributes.uv = 2;
    if (material.normalMap && geometry.hasAttribute("tangent")) attributes.tangent = 4;
  }
  if (material.vertexColors && !geometry.hasAttribute("color")) return null;
  const ignoresColor = !material.vertexColors && geometry.hasAttribute("color");
  if (!ignoresColor) attributes.color = 3;
  attributes.aMatProps = 2;
  const key = [
    "standard",
    layers,
    Object.keys(attributes).join("+"),
    material.side,
    material.shadowSide,
    material.flatShading,
    ...textures.map((texture) => texture?.id ?? "-"),
    material.normalMap ? material.normalScale.toArray().join(",") : "",
    material.aoMap ? material.aoMapIntensity : "",
    material.bumpMap ? material.bumpScale : "",
  ].join("|");
  return {
    key,
    attributes,
    createMaterial(surfaces) {
      const batched = layers === "" ? new THREE.MeshStandardMaterial().copy(material) : material.clone();
      batched.color.set(0xffffff);
      batched.emissive.set(0xffffff);
      batched.emissiveIntensity = 1;
      batched.roughness = 1;
      batched.metalness = 1;
      batched.vertexColors = !ignoresColor;
      batched.customProgramCacheKey = () => "batched_standard";
      batched.onBeforeCompile = (shader) => {
        shader.uniforms.surfaceTexture = surfaces;
        shader.vertexShader = shader.vertexShader
          .replace("#include <batching_pars_vertex>", `#include <batching_pars_vertex>${SURFACE_VERTEX_DECLARATION}`)
          .replace("#include <batching_vertex>", `#include <batching_vertex>${SURFACE_VERTEX}`);
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>${SURFACE_FRAGMENT_DECLARATION}`)
          .replace(
            "#include <lights_pars_begin>",
            THREE.ShaderChunk.lights_pars_begin.replace(
              "uniform bool receiveShadow;",
              "#define receiveShadow ( vReceivesShadow > 0.5 )",
            ),
          )
          .replace("vec4 diffuseColor = vec4( diffuse, opacity );", "vec4 diffuseColor = vec4( vSurfaceColor.rgb, 1.0 );")
          .replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = vSurfaceEmissive.rgb;")
          .replace(
            "#include <roughnessmap_fragment>",
            "#include <roughnessmap_fragment>\nroughnessFactor *= vSurfaceColor.a * vMatProps.x;",
          )
          .replace(
            "#include <metalnessmap_fragment>",
            "#include <metalnessmap_fragment>\nmetalnessFactor *= vSurfaceEmissive.a * vMatProps.y;",
          );
      };
      return batched;
    },
  };
}

const FRONT_INK_RECIPE: BatchRecipe = {
  key: "front-ink",
  attributes: { position: 3, normal: 3 },
  createMaterial: () => createInkOutlineMaterial(),
};

const BACK_INK_RECIPE: BatchRecipe = {
  key: "back-ink",
  attributes: { position: 3, normal: 3, aOutlineThickness: 1 },
  createMaterial: () => createBacksideInkOutlineMaterial(),
};

export function describeBatch(mesh: THREE.Mesh): BatchRecipe | null {
  const { material } = mesh;
  if (Array.isArray(material) || !hasPlainState(material) || !hasDrawableShape(mesh)) return null;
  if (material === getInkOutlineMaterial()) return FRONT_INK_RECIPE;
  if (material === getBacksideInkOutlineMaterial()) return BACK_INK_RECIPE;
  if (material instanceof THREE.MeshStandardMaterial) {
    return describeStandardMaterial(mesh, material);
  }
  return null;
}
