import * as THREE from "three";
import { DrawBatch } from "../drawBatch.ts";
import { TABLES_VERTEX } from "../sceneTables.ts";
import { describeFrameBlock, dropBlockUniforms, type LightCounts } from "./frameBlock.ts";
import { LIGHT_CHUNKS } from "./lightChunks.ts";

export interface RawShader {
  readonly vertexShader: string;
  readonly fragmentShader: string;
}

export interface AssembledShader extends RawShader {
  readonly plainFragmentShader: string;
}

export interface ShaderTraits {
  readonly type: string;
  readonly material: THREE.Material;
  readonly geometry: THREE.BufferGeometry;
  readonly object: THREE.Object3D;
  readonly placement: "object" | "world";
  readonly fog: boolean;
  readonly environment: THREE.Texture | null;
  readonly shadows: boolean;
  readonly lights: LightCounts;
  readonly toneMapping: THREE.ToneMapping;
  readonly outputColorSpace: string;
}

const PRECISION = `precision highp float;
precision highp int;
${["sampler2D", "samplerCube", "sampler3D", "sampler2DArray", "sampler2DShadow", "samplerCubeShadow", "sampler2DArrayShadow", "isampler2D", "isampler3D", "isamplerCube", "isampler2DArray", "usampler2D", "usampler3D", "usamplerCube", "usampler2DArray"].map((sampler) => `precision highp ${sampler};`).join("\n")}
#define HIGH_PRECISION`;

const MAPS = [
  ["map", "USE_MAP", "MAP_UV"],
  ["alphaMap", "USE_ALPHAMAP", "ALPHAMAP_UV"],
  ["lightMap", "USE_LIGHTMAP", "LIGHTMAP_UV"],
  ["aoMap", "USE_AOMAP", "AOMAP_UV"],
  ["emissiveMap", "USE_EMISSIVEMAP", "EMISSIVEMAP_UV"],
  ["bumpMap", "USE_BUMPMAP", "BUMPMAP_UV"],
  ["normalMap", "USE_NORMALMAP", "NORMALMAP_UV"],
  ["displacementMap", "USE_DISPLACEMENTMAP", "DISPLACEMENTMAP_UV"],
  ["metalnessMap", "USE_METALNESSMAP", "METALNESSMAP_UV"],
  ["roughnessMap", "USE_ROUGHNESSMAP", "ROUGHNESSMAP_UV"],
  ["clearcoatMap", "USE_CLEARCOATMAP", "CLEARCOATMAP_UV"],
  ["clearcoatNormalMap", "USE_CLEARCOAT_NORMALMAP", "CLEARCOAT_NORMALMAP_UV"],
  ["clearcoatRoughnessMap", "USE_CLEARCOAT_ROUGHNESSMAP", "CLEARCOAT_ROUGHNESSMAP_UV"],
  ["sheenColorMap", "USE_SHEEN_COLORMAP", "SHEEN_COLORMAP_UV"],
  ["sheenRoughnessMap", "USE_SHEEN_ROUGHNESSMAP", "SHEEN_ROUGHNESSMAP_UV"],
  ["iridescenceMap", "USE_IRIDESCENCEMAP", "IRIDESCENCEMAP_UV"],
  ["iridescenceThicknessMap", "USE_IRIDESCENCE_THICKNESSMAP", "IRIDESCENCE_THICKNESSMAP_UV"],
  ["specularMap", "USE_SPECULARMAP", "SPECULARMAP_UV"],
  ["specularColorMap", "USE_SPECULAR_COLORMAP", "SPECULAR_COLORMAP_UV"],
  ["specularIntensityMap", "USE_SPECULAR_INTENSITYMAP", "SPECULAR_INTENSITYMAP_UV"],
  ["anisotropyMap", "USE_ANISOTROPYMAP", "ANISOTROPYMAP_UV"],
] as const;

const TONE_MAPPINGS: Partial<Record<THREE.ToneMapping, string>> = {
  [THREE.LinearToneMapping]: "Linear",
  [THREE.ReinhardToneMapping]: "Reinhard",
  [THREE.CineonToneMapping]: "Cineon",
  [THREE.ACESFilmicToneMapping]: "ACESFilmic",
  [THREE.AgXToneMapping]: "AgX",
  [THREE.NeutralToneMapping]: "Neutral",
};

const VERTEX_ALIASES = `#define attribute in
#define varying out
#define texture2D texture
`;

const FRAGMENT_ALIASES = `#define varying in
layout(location = 0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
#define gl_FragDepthEXT gl_FragDepth
#define texture2D texture
#define textureCube texture
#define texture2DProj textureProj
#define texture2DLodEXT textureLod
#define texture2DProjLodEXT textureProjLod
#define textureCubeLodEXT textureLod
#define texture2DGradEXT textureGrad
#define texture2DProjGradEXT textureProjGrad
#define textureCubeGradEXT textureGrad
`;

const OBJECT_PLACEMENT = `uniform mat4 modelMatrix;
uniform mat3 normalWorldMatrix;
#define modelViewMatrix ( viewMatrix * modelMatrix )
#define normalMatrix ( mat3( viewMatrix ) * normalWorldMatrix )`;

const WORLD_PLACEMENT = `#define modelMatrix mat4( 1.0 )
#define modelViewMatrix viewMatrix
#define normalMatrix mat3( viewMatrix )`;

type Feature = Readonly<Record<string, unknown>>;

function definitions(names: readonly (string | false)[]): string {
  return names.flatMap((name) => (name === false ? [] : [`#define ${name}`])).join("\n");
}

function customDefinitions(material: THREE.Material): string {
  return Object.entries(material.defines ?? {})
    .flatMap(([name, value]) => (value === false ? [] : [`#define ${name} ${value}`]))
    .join("\n");
}

function uvName(channel: number): string {
  return channel === 0 ? "uv" : `uv${channel}`;
}

function describeSharedFeatures(traits: ShaderTraits): (string | false)[] {
  const { geometry, object, fog, environment, shadows } = traits;
  const material = traits.material as unknown as Feature;
  const maps = MAPS.filter(([name]) => material[name]);
  const channels = new Set(maps.map(([name]) => (material[name] as THREE.Texture).channel));
  const isLit = isLitMaterial(traits.material);
  const lacksNormals = isLit && !geometry.hasAttribute("normal") && !material.normalMap;
  const isFlat = material.wireframe !== true && (material.flatShading === true || lacksNormals);
  return [
    fog && material.fog === true && "USE_FOG",
    ...maps.map(([, define]) => define),
    environment !== null && "USE_ENVMAP",
    environment !== null && "ENVMAP_MODE_REFLECTION",
    material.normalMap ? "USE_NORMALMAP_TANGENTSPACE" : false,
    geometry.hasAttribute("tangent") && Boolean(material.normalMap) && !isFlat && "USE_TANGENT",
    ...[1, 2, 3].map((channel) => channels.has(channel) && `USE_UV${channel}`),
    object instanceof THREE.Points &&
      geometry.hasAttribute("uv") &&
      Boolean(material.map ?? material.alphaMap) &&
      "USE_POINTS_UV",
    isFlat && "FLAT_SHADED",
    isLit && (material.side === THREE.BackSide ? "FLIP_SIDED" : "DOUBLE_SIDED"),
    shadows && "USE_SHADOWMAP",
    shadows && "SHADOWMAP_TYPE_PCF",
  ];
}

export function isLitMaterial(material: THREE.Material): boolean {
  return material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshLambertMaterial;
}

export function hasBatchColors(object: THREE.Object3D): boolean {
  return object instanceof THREE.BatchedMesh && "_colorsTexture" in object && object._colorsTexture !== null;
}

function describeVertex(traits: ShaderTraits): string {
  const { geometry, object } = traits;
  const material = traits.material as unknown as Feature;
  const isInstanced = object instanceof THREE.InstancedMesh;
  const isBatched = object instanceof THREE.BatchedMesh;
  const readsTables = object instanceof DrawBatch;
  const hasColors = material.vertexColors === true;
  const hasAlphas = hasColors && geometry.hasAttribute("color") && geometry.getAttribute("color").itemSize === 4;
  return definitions([
    (isBatched || readsTables) && "USE_BATCHING",
    readsTables && "USE_TABLES",
    isBatched && hasBatchColors(object) && "USE_BATCHING_COLOR",
    isInstanced && "USE_INSTANCING",
    isInstanced && object.instanceColor !== null && "USE_INSTANCING_COLOR",
    ...describeSharedFeatures(traits),
    ...MAPS.flatMap(([name, , define]) => (material[name] ? [`${define} ${uvName((material[name] as THREE.Texture).channel)}`] : [])),
    geometry.hasAttribute("normal") && "HAS_NORMAL",
    hasColors && "USE_COLOR",
    hasAlphas && "USE_COLOR_ALPHA",
    material.sizeAttenuation === true && "USE_SIZEATTENUATION",
  ]);
}

function declareAttributes(vertexDefinitions: string): string {
  const has = (define: string) => vertexDefinitions.split("\n").includes(`#define ${define}`);
  return [
    "attribute vec3 position;",
    "attribute vec3 normal;",
    "attribute vec2 uv;",
    has("USE_INSTANCING") ? "attribute mat4 instanceMatrix;" : "",
    has("USE_INSTANCING_COLOR") ? "attribute vec3 instanceColor;" : "",
    ...[1, 2, 3].map((channel) => (has(`USE_UV${channel}`) ? `attribute vec2 uv${channel};` : "")),
    has("USE_TANGENT") ? "attribute vec4 tangent;" : "",
    has("USE_COLOR_ALPHA") ? "attribute vec4 color;" : has("USE_COLOR") ? "attribute vec3 color;" : "",
  ].join("\n");
}

function describeFragment(traits: ShaderTraits): string {
  const { geometry, object, environment } = traits;
  const material = traits.material as unknown as Feature;
  const isAbove = (name: string) => typeof material[name] === "number" && material[name] > 0;
  const hasInstanceColors = object instanceof THREE.InstancedMesh && object.instanceColor !== null;
  const hasColors = material.vertexColors === true;
  const hasAlphas = hasColors && geometry.hasAttribute("color") && geometry.getAttribute("color").itemSize === 4;
  const mips = environment ? (environment.mipmaps as unknown as readonly { readonly width: number }[]) : [];
  return definitions([
    ...describeSharedFeatures(traits),
    environment !== null && "ENVMAP_TYPE_PMREM",
    environment !== null && "ENVMAP_BLENDING_NONE",
    environment !== null && `ENVMAP_MAX_LOD ${mips.length - 1}.0`,
    environment !== null && `ENVMAP_SIZE ${mips[0]!.width}.0`,
    material.alphaToCoverage === true && "ALPHA_TO_COVERAGE",
    isAbove("clearcoat") && "USE_CLEARCOAT",
    isAbove("sheen") && "USE_SHEEN",
    isAbove("iridescence") && "USE_IRIDESCENCE",
    isAbove("anisotropy") && "USE_ANISOTROPY",
    isAbove("dispersion") && "USE_DISPERSION",
    isAbove("alphaTest") && "USE_ALPHATEST",
    material.alphaHash === true && "USE_ALPHAHASH",
    (hasColors || hasInstanceColors) && "USE_COLOR",
    (hasAlphas || hasBatchColors(object)) && "USE_COLOR_ALPHA",
    material.premultipliedAlpha === true && "PREMULTIPLIED_ALPHA",
    traits.toneMapping !== THREE.NoToneMapping && "TONE_MAPPING",
    material.dithering === true && "DITHERING",
    material.transparent === false && material.blending === THREE.NormalBlending && material.alphaToCoverage !== true && "OPAQUE",
    typeof material.depthPacking === "number" && `DEPTH_PACKING ${material.depthPacking}`,
  ]);
}

function encodingFunction(colorSpace: string): string {
  const isDisplay = colorSpace === THREE.SRGBColorSpace;
  return `vec4 linearToOutputTexel( vec4 value ) { return ${isDisplay ? "sRGBTransferOETF" : "LinearTransferOETF"}( value ); }`;
}

const LUMINANCE = `float luminance( const in vec3 rgb ) {
  const vec3 weights = vec3( 0.2126, 0.7152, 0.0722 );
  return dot( weights, rgb );
}`;

const threeChunks: Readonly<Record<string, string | undefined>> = THREE.ShaderChunk;
const OWN_CHUNKS: Readonly<Record<string, string>> = {
  ...LIGHT_CHUNKS,
  batching_pars_vertex: `#ifdef USE_TABLES${TABLES_VERTEX}\n#else\n${threeChunks.batching_pars_vertex}\n#endif`,
  batching_vertex: `#ifdef USE_TABLES
  uvec2 drawn = readDraw();
  mat4 batchingMatrix = readPlace( drawn.x );
#else
${threeChunks.batching_vertex}
#endif`,
};

const PLAIN_FRAGMENT = `#include <color_pars_fragment>
void main() {
  vec4 diffuseColor = vec4( PLAIN_COLOR, 1.0 );
  #include <color_fragment>
  gl_FragColor = linearToOutputTexel( diffuseColor );
}`;

const INCLUDE = /^[ \t]*#include +<([\w\d./]+)>/gm;

function resolveIncludes(source: string): string {
  return source.replace(INCLUDE, (_, name: string) => {
    const chunk = OWN_CHUNKS[name] ?? threeChunks[name];
    if (chunk === undefined) throw new Error(`Unknown shader chunk ${name}`);
    return resolveIncludes(chunk);
  });
}

function replaceCounts(source: string, { directional, point, hemisphere, shadowed }: LightCounts): string {
  const counts: Readonly<Record<string, number>> = {
    NUM_DIR_LIGHTS: directional,
    NUM_POINT_LIGHTS: point,
    NUM_HEMI_LIGHTS: hemisphere,
    NUM_DIR_LIGHT_SHADOWS: shadowed,
  };
  return source.replace(/\bNUM_[A-Z_]+\b|\bUNION_CLIPPING_PLANES\b/g, (name) => String(counts[name] ?? 0));
}

const LOOP =
  /#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;

function unrollLoops(source: string): string {
  return source.replace(LOOP, (_, start: string, end: string, body: string) =>
    Array.from({ length: Math.max(0, Number(end) - Number(start)) }, (__, step) =>
      body
        .replace(/\[\s*i\s*\]/g, `[ ${Number(start) + step} ]`)
        .replace(/UNROLLED_LOOP_INDEX/g, String(Number(start) + step)),
    ).join(""),
  );
}

function resolve(source: string, lights: LightCounts): string {
  return dropBlockUniforms(unrollLoops(replaceCounts(resolveIncludes(source), lights)));
}

function transformVertexByParts(source: string, placement: ShaderTraits["placement"]): string {
  if (placement === "world") {
    return source.replace(/modelMatrix \* (\w+)\s*;/g, "$1;");
  }
  return source
    .replace(/modelViewMatrix \* (\w+)\s*;/g, "viewMatrix * ( modelMatrix * $1 );")
    .replace(/normalMatrix \* (\w+)\s*;/g, "mat3( viewMatrix ) * ( normalWorldMatrix * $1 );");
}

export interface ShaderDescription {
  readonly key: string;
  assemble(): AssembledShader;
}

export function describeShader(traits: ShaderTraits, body: RawShader): ShaderDescription {
  const { lights, placement, outputColorSpace } = traits;
  const toneMapping = TONE_MAPPINGS[traits.toneMapping] ?? null;
  const shared = `#define SHADER_TYPE ${traits.type}\n${customDefinitions(traits.material)}`;
  const vertex = describeVertex(traits);
  const fragment = describeFragment(traits);
  return {
    key: [
      shared, vertex, fragment, toneMapping, outputColorSpace, placement, JSON.stringify(lights), body.vertexShader, body.fragmentShader,
    ].join("\n"),
    assemble() {
      const block = describeFrameBlock(lights);
      return {
        vertexShader: [
          "#version 300 es",
          "#extension GL_ANGLE_multi_draw : enable",
          VERTEX_ALIASES,
          PRECISION,
          shared,
          vertex,
          block,
          placement === "world" ? WORLD_PLACEMENT : OBJECT_PLACEMENT,
          declareAttributes(vertex),
          transformVertexByParts(resolve(body.vertexShader, lights), placement),
        ].join("\n"),
        fragmentShader: [
          "#version 300 es",
          FRAGMENT_ALIASES,
          PRECISION,
          shared,
          fragment,
          block,
          toneMapping === null
            ? ""
            : `${dropBlockUniforms(THREE.ShaderChunk.tonemapping_pars_fragment)}
vec3 toneMapping( vec3 color ) { return ${toneMapping}ToneMapping( color ); }`,
          THREE.ShaderChunk.colorspace_pars_fragment,
          encodingFunction(outputColorSpace),
          LUMINANCE,
          resolve(body.fragmentShader, lights),
        ].join("\n"),
        plainFragmentShader: [
          "#version 300 es",
          FRAGMENT_ALIASES,
          PRECISION,
          fragment,
          /uniform vec3 diffuse;/.test(body.fragmentShader) ? "uniform vec3 diffuse;\n#define PLAIN_COLOR diffuse" : "#define PLAIN_COLOR vec3( 0.5 )",
          THREE.ShaderChunk.colorspace_pars_fragment,
          encodingFunction(outputColorSpace),
          resolveIncludes(PLAIN_FRAGMENT),
        ].join("\n"),
      };
    },
  };
}
