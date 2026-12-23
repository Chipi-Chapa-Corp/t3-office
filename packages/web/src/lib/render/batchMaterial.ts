import * as THREE from "three";
import {
  createBacksideInkOutlineMaterial,
  createInkOutlineMaterial,
  getBacksideInkOutlineMaterial,
  getInkOutlineMaterial,
} from "../stylizedToon.ts";
import type { ArenaAttributes } from "./geometryArena.ts";
import type { TextureShelves } from "./textureShelf.ts";

export const SURFACE_TEXELS = 4;
export const RECEIVES_SHADOW = 8;
const MAX_EXPANDED_INSTANCES = 256;

export interface BatchRecipe {
  readonly key: string;
  readonly attributes: ArenaAttributes;
  readonly castsShadow: boolean;
  readonly surface: SurfaceMaterial | null;
  readonly renderOrder: number;
  createMaterial(surfaces: { value: THREE.DataTexture }): THREE.Material;
}

export type SurfaceMaterial = THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;

export const TEXTURE_SLOTS = [
  { name: "map", value: 12, layer: "vTextureLayers.x" },
  { name: "normalMap", value: 13, layer: "vTextureLayers.y" },
  { name: "roughnessMap", value: 14, layer: "vTextureLayers.z" },
  { name: "metalnessMap", value: 15, layer: "vTextureLayers.w" },
  { name: "emissiveMap", value: 9, layer: "vSurfaceTraits.y" },
] as const;

const SURFACE_VARYINGS = `
flat varying vec4 vSurfaceColor;
flat varying vec4 vSurfaceEmissive;
flat varying vec4 vSurfaceTraits;
flat varying vec4 vTextureLayers;`;

const SURFACE_VERTEX = `
{
  int surfaceSize = textureSize( surfaceTexture, 0 ).x;
  int surfaceTexel = int( getIndirectIndex( gl_DrawID ) ) * ${SURFACE_TEXELS};
  ivec2 surfaceCoord = ivec2( surfaceTexel % surfaceSize, surfaceTexel / surfaceSize );
  vSurfaceColor = texelFetch( surfaceTexture, surfaceCoord, 0 );
  vSurfaceEmissive = texelFetch( surfaceTexture, surfaceCoord + ivec2( 1, 0 ), 0 );
  vSurfaceTraits = texelFetch( surfaceTexture, surfaceCoord + ivec2( 2, 0 ), 0 );
  vTextureLayers = texelFetch( surfaceTexture, surfaceCoord + ivec2( 3, 0 ), 0 );
}`;

const PLAIN_COLOR = "vec4 diffuseColor = vec4( diffuse, opacity );";
const SURFACE_COLOR = "vec4 diffuseColor = vec4( vSurfaceColor.rgb, 1.0 );";

type Shader = THREE.WebGLProgramParametersWithUniforms;

function readSurfaceInVertexShader(shader: Shader, surfaces: { value: THREE.DataTexture }): void {
  shader.uniforms.surfaceTexture = surfaces;
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <batching_pars_vertex>",
      `#include <batching_pars_vertex>\nuniform highp sampler2D surfaceTexture;${SURFACE_VARYINGS}`,
    )
    .replace("#include <batching_vertex>", `#include <batching_vertex>${SURFACE_VERTEX}`);
}

function sampleShelves(fragmentShader: string): string {
  return TEXTURE_SLOTS.reduce(
    (shader, { name, layer }) =>
      shader
        .replace(`uniform sampler2D ${name};`, `uniform highp sampler2DArray ${name};`)
        .replace(new RegExp(`texture2D\\( ${name}, (\\w+) \\)`, "g"), `texture( ${name}, vec3( $1, ${layer} ) )`),
    fragmentShader.replace(
      /#include <(map|normalmap|roughnessmap|metalnessmap|emissivemap)_pars_fragment>|#include <(map_fragment|normal_fragment_maps|roughnessmap_fragment|metalnessmap_fragment|emissivemap_fragment)>/g,
      (_, declaration?: string, use?: string) =>
        THREE.ShaderChunk[(use ?? `${declaration}_pars_fragment`) as keyof typeof THREE.ShaderChunk],
    ),
  );
}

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

function describePhysicalLayers(material: THREE.MeshStandardMaterial): string | null {
  if (!(material instanceof THREE.MeshPhysicalMaterial)) return "";
  const { clearcoat, ior, specularIntensity, specularColor } = material;
  if (material.sheen > 0 || material.transmission > 0 || material.iridescence > 0 || material.anisotropy > 0) return null;
  if (material.clearcoatMap || material.clearcoatNormalMap || material.clearcoatRoughnessMap) return null;
  if (material.specularColorMap || material.specularIntensityMap) return null;
  const isDielectric = ior === 1.5 && specularIntensity === 1 && specularColor.getHex() === 0xffffff;
  if (clearcoat === 0 && isDielectric) return "";
  return [clearcoat > 0, ior, specularIntensity, specularColor.getHexString()].join(",");
}

function describeStandardMaterial(
  mesh: THREE.Mesh,
  material: THREE.MeshStandardMaterial,
  shelves: TextureShelves,
): BatchRecipe | null {
  const { geometry } = mesh;
  const merged = geometry.hasAttribute("aMatProps");
  const plain = material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
  const layers = describePhysicalLayers(material);
  if ((!plain && !merged) || layers === null) return null;
  if (material.envMap || material.lightMap || material.alphaMap || material.aoMap || material.bumpMap) return null;
  if (material.displacementMap || material.wireframe || !material.fog) return null;
  const attributes: Record<string, number> = { position: 3, normal: 3 };
  const textures = TEXTURE_SLOTS.flatMap(({ name }) => {
    const texture = material[name];
    return texture ? [{ name, array: shelves.shelfFor(texture)?.array }] : [];
  });
  if (textures.length > 0) {
    if (textures.some(({ array }) => array === undefined) || !geometry.hasAttribute("uv")) return null;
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
    ...textures.map(({ name, array }) => `${name}:${array!.id}`),
    material.normalMap ? material.normalScale.toArray().join(",") : "",
  ].join("|");
  return {
    key,
    attributes,
    castsShadow: false,
    surface: material,
    renderOrder: 0,
    createMaterial(surfaces) {
      const batched = layers === "" ? new THREE.MeshStandardMaterial().copy(material) : material.clone();
      batched.color.set(0xffffff);
      batched.emissive.set(0xffffff);
      batched.emissiveIntensity = 1;
      batched.roughness = 1;
      batched.metalness = 1;
      batched.vertexColors = !ignoresColor;
      for (const { name, array } of textures) batched[name] = array!;
      batched.customProgramCacheKey = () => "batched_standard";
      batched.onBeforeCompile = (shader) => {
        readSurfaceInVertexShader(shader, surfaces);
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nattribute vec2 aMatProps;\nvarying vec2 vMatProps;")
          .replace("#include <batching_vertex>", "#include <batching_vertex>\nvMatProps = aMatProps;");
        shader.fragmentShader = sampleShelves(
          shader.fragmentShader
            .replace("#include <common>", `#include <common>${SURFACE_VARYINGS}\nvarying vec2 vMatProps;`)
            .replace(
              "#include <lights_pars_begin>",
              THREE.ShaderChunk.lights_pars_begin.replace(
                "uniform bool receiveShadow;",
                "#define receiveShadow ( vSurfaceTraits.x > 0.5 )",
              ),
            )
            .replace(PLAIN_COLOR, SURFACE_COLOR)
            .replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = vSurfaceEmissive.rgb;")
            .replace(
              "#include <roughnessmap_fragment>",
              "#include <roughnessmap_fragment>\nroughnessFactor *= vSurfaceColor.a * vMatProps.x;",
            )
            .replace(
              "#include <metalnessmap_fragment>",
              "#include <metalnessmap_fragment>\nmetalnessFactor *= vSurfaceEmissive.a * vMatProps.y;",
            )
            .replace(
              "#include <lights_physical_fragment>",
              THREE.ShaderChunk.lights_physical_fragment
                .replace("material.clearcoat = clearcoat;", "material.clearcoat = vSurfaceTraits.z;")
                .replace(
                  "material.clearcoatRoughness = clearcoatRoughness;",
                  "material.clearcoatRoughness = vSurfaceTraits.w;",
                ),
            ),
        );
      };
      return batched;
    },
  };
}

function describeBasicMaterial(material: THREE.MeshBasicMaterial): BatchRecipe | null {
  if (material.map || material.alphaMap || material.aoMap || material.envMap || material.lightMap || material.specularMap) {
    return null;
  }
  if (material.vertexColors || material.wireframe || !material.fog) return null;
  if (material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return null;
  return {
    key: `basic|${material.side}`,
    attributes: { position: 3 },
    castsShadow: false,
    surface: material,
    renderOrder: 0,
    createMaterial(surfaces) {
      const batched = new THREE.MeshBasicMaterial({ side: material.side });
      batched.customProgramCacheKey = () => "batched_basic";
      batched.onBeforeCompile = (shader) => {
        readSurfaceInVertexShader(shader, surfaces);
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>${SURFACE_VARYINGS}`)
          .replace(PLAIN_COLOR, SURFACE_COLOR);
      };
      return batched;
    },
  };
}

function describeFloorDecal(material: THREE.MeshBasicMaterial, shelves: TextureShelves): BatchRecipe | null {
  const array = material.map && shelves.shelfFor(material.map)?.array;
  if (array === undefined) return null;
  return {
    key: `decal|${array?.id}`,
    attributes: array ? { position: 3, uv: 2, color: 4 } : { position: 3, color: 4 },
    castsShadow: false,
    surface: material,
    renderOrder: array ? -2 : -1,
    createMaterial(surfaces) {
      const batched = new THREE.MeshBasicMaterial({
        map: array,
        transparent: true,
        depthWrite: false,
        vertexColors: true,
        side: THREE.DoubleSide,
        forceSinglePass: true,
      });
      batched.customProgramCacheKey = () => "batched_decal";
      batched.onBeforeCompile = (shader) => {
        readSurfaceInVertexShader(shader, surfaces);
        shader.fragmentShader = sampleShelves(
          shader.fragmentShader
            .replace("#include <common>", `#include <common>${SURFACE_VARYINGS}`)
            .replace(PLAIN_COLOR, "vec4 diffuseColor = vSurfaceColor;"),
        );
      };
      return batched;
    },
  };
}

const FRONT_INK_RECIPE: BatchRecipe = {
  key: "front-ink",
  attributes: { position: 3, normal: 3 },
  castsShadow: false,
  surface: null,
  renderOrder: 0,
  createMaterial: () => createInkOutlineMaterial(),
};

const BACK_INK_RECIPE: BatchRecipe = {
  key: "back-ink",
  attributes: { position: 3, normal: 3, aOutlineThickness: 1 },
  castsShadow: false,
  surface: null,
  renderOrder: 0,
  createMaterial: () => createBacksideInkOutlineMaterial(),
};

const SHADOW_SIDES: Record<THREE.Side, THREE.Side> = {
  [THREE.FrontSide]: THREE.BackSide,
  [THREE.BackSide]: THREE.FrontSide,
  [THREE.DoubleSide]: THREE.DoubleSide,
};

export function describeShadow(mesh: THREE.Mesh): BatchRecipe | null {
  if (!mesh.castShadow || Array.isArray(mesh.material) || !hasDrawableShape(mesh)) return null;
  const { side, shadowSide, visible, alphaTest, alphaHash } = mesh.material;
  if (!visible || alphaTest > 0 || alphaHash) return null;
  const drawnSide = shadowSide ?? SHADOW_SIDES[side];
  return {
    key: `shadow|${drawnSide}`,
    attributes: { position: 3 },
    castsShadow: true,
    surface: null,
    renderOrder: 0,
    createMaterial: () => new THREE.MeshBasicMaterial({ shadowSide: drawnSide }),
  };
}

export function describeBatch(mesh: THREE.Mesh, shelves: TextureShelves): BatchRecipe | null {
  const { material } = mesh;
  if (mesh.userData.floorDecal === true) return describeFloorDecal(material as THREE.MeshBasicMaterial, shelves);
  if (Array.isArray(material) || !hasPlainState(material) || !hasDrawableShape(mesh)) return null;
  if (material === getInkOutlineMaterial()) return FRONT_INK_RECIPE;
  if (material === getBacksideInkOutlineMaterial()) return BACK_INK_RECIPE;
  if (material instanceof THREE.MeshStandardMaterial) return describeStandardMaterial(mesh, material, shelves);
  if (material instanceof THREE.MeshBasicMaterial) return describeBasicMaterial(material);
  return null;
}
