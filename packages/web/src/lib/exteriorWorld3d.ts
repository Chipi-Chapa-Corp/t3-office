import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  type InstanceTransform,
  buildInstancedGLB,
  cloneModel,
  disposeObjectSafe,
  getModelPrototypeParts,
  getPbrTextureSet,
  tintNamedMaterial,
} from "./modelLoader.ts";

export interface ExteriorLightSource {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: number;
  readonly distance: number;
  readonly decay: number;
  intensity: number;
}

export interface BuiltExteriorWorld {
  readonly root: THREE.Group;
  readonly lightSources: readonly ExteriorLightSource[];
  readonly walkInnerHalfW: number;
  readonly walkInnerHalfD: number;
  readonly centerX: number;
  readonly centerZ: number;
  sampleGroundY(worldX: number, worldZ: number): number;
  updateCars(dt: number, listenerX: number, listenerZ: number): number;
  hasCarWithin(x: number, z: number, radius: number): boolean;
  setWeather(night: number, rain: number, cloudCover: number, timeSec: number, booth: BoothPosition): void;
  setNightFactor(night: number): void;
  dispose(): void;
}

type BoothPosition = { readonly worldX: number; readonly worldZ: number };

let cachedLampPoolTexture: THREE.CanvasTexture | null = null;
let cachedLampHaloTexture: THREE.CanvasTexture | null = null;
let cachedCloudShadowTexture: THREE.CanvasTexture | null = null;
let cachedAoStripTexture: THREE.CanvasTexture | null = null;
let cachedSoilBedTexture: THREE.CanvasTexture | null = null;

let cachedGrassGeo: THREE.BufferGeometry | null = null;
let cachedWildflowerGeo: THREE.BufferGeometry | null = null;
let cachedBfThoraxGeo: THREE.BufferGeometry | null = null;
let cachedBfLeftWingGeo: THREE.BufferGeometry | null = null;
let cachedBfRightWingGeo: THREE.BufferGeometry | null = null;
let cachedBeeBodyGeo: THREE.BufferGeometry | null = null;
let cachedBeeLeftWingGeo: THREE.BufferGeometry | null = null;
let cachedBeeRightWingGeo: THREE.BufferGeometry | null = null;
let cachedRippleGeo: THREE.BufferGeometry | null = null;
let cachedPoolGeo: THREE.BufferGeometry | null = null;
let cachedStepGeo: THREE.BufferGeometry | null = null;
let cachedSoilBedGeo: THREE.BufferGeometry | null = null;
let cachedHeadlightGeo: THREE.BufferGeometry | null = null;
let cachedTaillightGeo: THREE.BufferGeometry | null = null;

interface ExteriorSharedMaterials {
  readonly lawnMat: THREE.MeshStandardMaterial;
  readonly meadowCenterUniform: { value: THREE.Vector2 };
  readonly sidewalkMat: THREE.MeshStandardMaterial;
  readonly asphaltMat: THREE.MeshStandardMaterial;
  readonly rain: { value: number };
  readonly pathMat: THREE.MeshStandardMaterial;
  readonly curbMat: THREE.MeshStandardMaterial;
  readonly aoStripMat: THREE.MeshStandardMaterial;
  readonly soilBedMat: THREE.MeshStandardMaterial;
  readonly grassTuftMat: THREE.MeshStandardMaterial;
  readonly wildflowerMat: THREE.MeshStandardMaterial;
  readonly lampPoolMat: THREE.MeshBasicMaterial;
  readonly lampHaloMat: THREE.PointsMaterial;
  readonly cloudShadowMat: THREE.MeshBasicMaterial;
  readonly headlightMat: THREE.MeshBasicMaterial;
  readonly tailLightMat: THREE.MeshBasicMaterial;
  readonly fireflyMat: THREE.PointsMaterial;
  readonly butterflyThoraxMat: THREE.MeshStandardMaterial;
  readonly butterflyWingMat: THREE.MeshStandardMaterial;
  readonly beeBodyMat: THREE.MeshStandardMaterial;
  readonly beeWingMat: THREE.MeshStandardMaterial;
}

let cachedExteriorMaterials: ExteriorSharedMaterials | null = null;

function getExteriorSharedMaterials(anisotropy: number): ExteriorSharedMaterials {
  if (cachedExteriorMaterials) return cachedExteriorMaterials;
  const grassPbr = getPbrTextureSet("park_grass", anisotropy, false);
  const asphaltPbr = getPbrTextureSet("asphalt", anisotropy, true);
  const stonePbr = getPbrTextureSet("stone_paver", anisotropy, false);

  const lawnMat = new THREE.MeshStandardMaterial({
    map: grassPbr.map,
    normalMap: grassPbr.normalMap,
    normalScale: new THREE.Vector2(0.64, 0.64),
    roughness: 0.9,
  });
  const meadowCenterUniform = { value: new THREE.Vector2(0, 0) };
  lawnMat.customProgramCacheKey = () => "sculpted_meadow_v2";
  const noise = `
    float meadowHash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float meadowNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(meadowHash(i), meadowHash(i + vec2(1, 0)), u.x),
                 mix(meadowHash(i + vec2(0, 1)), meadowHash(i + vec2(1)), u.x), u.y);
    }`;
  lawnMat.onBeforeCompile = (shader) => {
    shader.uniforms.uMeadowCenter = meadowCenterUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vMeadowWorldPos;`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vMeadowWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec2 uMeadowCenter;
        varying vec3 vMeadowWorldPos;
        ${noise}
        float meadowFbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 3; i++) {
            v += amp * meadowNoise(p);
            p = p * 2.04 + vec2(13.7, -7.3);
            amp *= 0.5;
          }
          return v;
        }`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float nLarge = meadowFbm(vMeadowWorldPos.xz * 0.042);
        float nMed = meadowFbm(vMeadowWorldPos.xz * 0.13 + vec2(19.4, -11.2));
        float nEarth = meadowNoise(vMeadowWorldPos.xz * 0.08 + vec2(-14.2, 23.1));
        vec3 mossyShade = vec3(0.68, 0.78, 0.84);
        vec3 sunlitOlive = vec3(0.88, 0.96, 0.72);
        vec3 warmEarth = vec3(0.98, 0.93, 0.80);
        vec3 meadowTint = mix(mossyShade, sunlitOlive, smoothstep(0.26, 0.76, nLarge * 0.65 + nMed * 0.35));
        meadowTint = mix(meadowTint, warmEarth, smoothstep(0.62, 0.92, nEarth) * 0.24);
        float crestLift = smoothstep(0.15, 2.35, vMeadowWorldPos.y + 0.36) * 0.08;
        diffuseColor.rgb *= meadowTint + vec3(crestLift, crestLift * 1.05, crestLift * 0.7);`,
      )
      .replace(
        "#include <fog_fragment>",
        `#include <fog_fragment>
        #ifdef USE_FOG
          float meadowDist = length(vMeadowWorldPos.xz - uMeadowCenter);
          float edgeFade = smoothstep(110.0, 210.0, meadowDist);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, edgeFade);
        #endif`,
      );
  };

  const rain = { value: 0 };
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltPbr.map,
    normalMap: asphaltPbr.normalMap,
    roughnessMap: asphaltPbr.roughnessMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughness: 1,
  });
  const wetPaving: THREE.MeshStandardMaterial["onBeforeCompile"] = (shader) => {
    shader.uniforms.uRain = rain;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vRoad;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 pavement = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          pavement = instanceMatrix * pavement;
        #endif
        vRoad = (modelMatrix * pavement).xz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec2 vRoad;\nuniform float uRain;\n${noise}`)
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        float basin = meadowNoise(vRoad * 0.48) * 0.78 + meadowNoise(vRoad * 1.76) * 0.22;
        float puddle = smoothstep(0.70, 0.77, basin + 0.16 * uRain);
        roughnessFactor = mix(roughnessFactor, 0.06, puddle);
        diffuseColor.rgb *= mix(1.0, 0.76, puddle);`,
      )
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        normal = normalize(mix(normal, nonPerturbedNormal, puddle * 0.96));`
      );
  };
  asphaltMat.onBeforeCompile = wetPaving;

  const fieldstone = (color: number, roughness: number) => new THREE.MeshStandardMaterial({
    map: stonePbr.map,
    normalMap: stonePbr.normalMap,
    normalScale: new THREE.Vector2(0.78, 0.78),
    color,
    roughness,
  });
  const sidewalkMat = fieldstone(0xeee7d6, 0.88);
  sidewalkMat.onBeforeCompile = wetPaving;
  const pathMat = fieldstone(0xffefd7, 0.86);
  pathMat.onBeforeCompile = (shader, renderer) => {
    wetPaving(shader, renderer);
    shader.vertexShader = shader.vertexShader.replace(
      "#include <uv_vertex>",
      `#include <uv_vertex>
      #ifdef USE_INSTANCING
        vec2 phase = instanceMatrix[3].xz * 0.37;
        vMapUv += phase;
        vNormalMapUv += phase;
      #endif`,
    );
  };

  cachedExteriorMaterials = {
    lawnMat,
    meadowCenterUniform,
    sidewalkMat,
    asphaltMat,
    rain,
    pathMat,
    curbMat: fieldstone(0xc7c898, 0.9),
    aoStripMat: new THREE.MeshStandardMaterial({
      map: getAoStripTexture(),
      roughness: 0.98,
      metalness: 0.0,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    soilBedMat: new THREE.MeshStandardMaterial({
      map: getSoilBedTexture(),
      roughness: 0.98,
      metalness: 0.0,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    grassTuftMat: new THREE.MeshStandardMaterial({
      map: grassPbr.map,
      normalMap: grassPbr.normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    wildflowerMat: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    lampPoolMat: new THREE.MeshBasicMaterial({
      map: getLampPoolTexture(),
      color: 0xffce84,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    lampHaloMat: new THREE.PointsMaterial({
      map: getLampHaloTexture(),
      color: 0xffb44c,
      size: 1.48,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    cloudShadowMat: new THREE.MeshBasicMaterial({
      map: getCloudShadowTexture(),
      transparent: true,
      opacity: 0.18,
      blending: THREE.MultiplyBlending,
      premultipliedAlpha: true,
      depthWrite: false,
    }),
    headlightMat: new THREE.MeshBasicMaterial({
      map: getLampPoolTexture(),
      color: 0xffd69a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    tailLightMat: new THREE.MeshBasicMaterial({
      map: getLampPoolTexture(),
      color: 0xff3b30,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    fireflyMat: new THREE.PointsMaterial({
      map: getLampHaloTexture(),
      color: 0xffd067,
      size: 0.56,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    butterflyThoraxMat: new THREE.MeshStandardMaterial({
      color: 0x221c18,
      roughness: 0.78,
      metalness: 0.04,
    }),
    butterflyWingMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.6,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
    beeBodyMat: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.74,
      metalness: 0.04,
    }),
    beeWingMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.02,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  };
  cachedExteriorMaterials.grassTuftMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_maps>",
      "#include <normal_fragment_maps>\nnormal *= faceDirection;",
    );
  };
  return cachedExteriorMaterials;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function seededRand(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return s - Math.floor(s);
}

export function getLampPoolTexture(): THREE.CanvasTexture {
  if (cachedLampPoolTexture) return cachedLampPoolTexture;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.hypot(dx, dy);
      const gauss = Math.exp(-r * r * 4.4);
      const edge = 1 - smoothstep(0.68, 1.0, r);
      const a = Math.max(0, Math.min(1, gauss * edge));
      const idx = (y * size + x) * 4;
      img.data[idx] = 255;
      img.data[idx + 1] = Math.round(218 - r * 24);
      img.data[idx + 2] = Math.round(154 - r * 36);
      img.data[idx + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedLampPoolTexture = tex;
  return tex;
}

function getLampHaloTexture(): THREE.CanvasTexture {
  if (cachedLampHaloTexture) return cachedLampHaloTexture;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.hypot(dx, dy);
      const core = Math.exp(-r * r * 24.0) * 0.72;
      const glow = Math.exp(-r * r * 6.2) * 0.58;
      const edge = 1 - smoothstep(0.7, 1.0, r);
      const a = Math.max(0, Math.min(1, (core + glow) * edge));
      const idx = (y * size + x) * 4;
      img.data[idx] = 255;
      img.data[idx + 1] = Math.round(234 - r * 28);
      img.data[idx + 2] = Math.round(188 - r * 48);
      img.data[idx + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedLampHaloTexture = tex;
  return tex;
}

function getCloudShadowTexture(): THREE.CanvasTexture {
  if (cachedCloudShadowTexture) return cachedCloudShadowTexture;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);

  const blobs: Array<[number, number, number, number]> = [
    [47, 55, 62, 0.28],
    [77, 65, 50, 0.22],
    [175, 45, 67, 0.26],
    [205, 72, 49, 0.22],
    [110, 155, 74, 0.3],
    [147, 172, 54, 0.24],
    [30, 205, 60, 0.25],
    [227, 210, 56, 0.24],
    [80, 230, 48, 0.2],
  ];
  for (const [bx, by, br, alpha] of blobs) {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const cx = bx + ox;
        const cy = by + oy;
        if (cx + br < 0 || cx - br > size || cy + br < 0 || cy - br > size) continue;
        const g = ctx.createRadialGradient(cx, cy, br * 0.14, cx, cy, br);
        g.addColorStop(0, `rgba(128, 140, 162, ${alpha})`);
        g.addColorStop(0.55, `rgba(166, 178, 198, ${alpha * 0.5})`);
        g.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, br, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.8, 2.8);
  cachedCloudShadowTexture = tex;
  return tex;
}

function getAoStripTexture(): THREE.CanvasTexture {
  if (cachedAoStripTexture) return cachedAoStripTexture;
  const w = 64;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y += 1) {
    const v = y / h;
    const wave =
      0.86 +
      0.09 * Math.sin(v * Math.PI * 2 * 3 + 0.4) +
      0.05 * Math.cos(v * Math.PI * 2 * 7 - 1.1);
    for (let x = 0; x < w; x += 1) {
      const u = x / (w - 1);
      const uEff = Math.min(1, u / wave);
      const fade = Math.pow(1 - smoothstep(0.0, 1.0, uEff), 1.65);
      const innerPeak = 0.85 + 0.15 * (1 - smoothstep(0.0, 0.25, u));
      const a = Math.max(0, Math.min(1, fade * innerPeak));
      const idx = (y * w + x) * 4;
      img.data[idx] = 28;
      img.data[idx + 1] = 39;
      img.data[idx + 2] = 21;
      img.data[idx + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedAoStripTexture = tex;
  return tex;
}

function getSoilBedTexture(): THREE.CanvasTexture {
  if (cachedSoilBedTexture) return cachedSoilBedTexture;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const nx = Math.abs((x - half) / half);
      const ny = Math.abs((y - half) / half);
      const qx = Math.max(nx - 0.58, 0);
      const qy = Math.max(ny - 0.52, 0);
      const d = Math.hypot(qx, qy) / 0.42;
      const a = Math.pow(1 - smoothstep(0.0, 1.0, Math.min(1, d)), 1.5);
      const idx = (y * size + x) * 4;
      img.data[idx] = 34;
      img.data[idx + 1] = 41;
      img.data[idx + 2] = 24;
      img.data[idx + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSoilBedTexture = tex;
  return tex;
}

function sdfRoundedRect(dx: number, dz: number, halfW: number, halfD: number, radius: number): number {
  const r = Math.min(radius, halfW, halfD);
  const qx = dx - (halfW - r);
  const qz = dz - (halfD - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

interface DrivingCar {
  readonly group: THREE.Group;
  readonly wheels: THREE.Object3D[];
  readonly beam: THREE.Mesh;
  readonly tailGlow: THREE.Mesh;
  readonly laneOffset: number;
  readonly direction: 1 | -1;
  readonly speed: number;
  progress: number;
}

function sampleRoundedLoopPoint(
  cx: number,
  cz: number,
  halfW: number,
  halfD: number,
  cornerR: number,
  tNormalized: number,
  outPos: THREE.Vector3,
): void {
  const r = Math.min(cornerR, halfW - 0.5, halfD - 0.5);
  const straightW = Math.max(0.01, (halfW - r) * 2);
  const straightD = Math.max(0.01, (halfD - r) * 2);
  const arcLen = Math.PI * 0.5 * r;
  const perim = 2 * straightW + 2 * straightD + 4 * arcLen;
  let d = (((tNormalized % 1) + 1) % 1) * perim;

  if (d < straightW) {
    outPos.set(cx - (halfW - r) + d, 0, cz - halfD);
    return;
  }
  d -= straightW;
  if (d < arcLen) {
    const a = -Math.PI * 0.5 + (d / arcLen) * (Math.PI * 0.5);
    outPos.set(cx + (halfW - r) + Math.cos(a) * r, 0, cz - (halfD - r) + Math.sin(a) * r);
    return;
  }
  d -= arcLen;
  if (d < straightD) {
    outPos.set(cx + halfW, 0, cz - (halfD - r) + d);
    return;
  }
  d -= straightD;
  if (d < arcLen) {
    const a = (d / arcLen) * (Math.PI * 0.5);
    outPos.set(cx + (halfW - r) + Math.cos(a) * r, 0, cz + (halfD - r) + Math.sin(a) * r);
    return;
  }
  d -= arcLen;
  if (d < straightW) {
    outPos.set(cx + (halfW - r) - d, 0, cz + halfD);
    return;
  }
  d -= straightW;
  if (d < arcLen) {
    const a = Math.PI * 0.5 + (d / arcLen) * (Math.PI * 0.5);
    outPos.set(cx - (halfW - r) + Math.cos(a) * r, 0, cz + (halfD - r) + Math.sin(a) * r);
    return;
  }
  d -= arcLen;
  if (d < straightD) {
    outPos.set(cx - halfW, 0, cz + (halfD - r) - d);
    return;
  }
  d -= straightD;
  const a = Math.PI + (d / arcLen) * (Math.PI * 0.5);
  outPos.set(cx - (halfW - r) + Math.cos(a) * r, 0, cz - (halfD - r) + Math.sin(a) * r);
}

function createRoundedRectShape(halfW: number, halfD: number, radius: number): THREE.Shape {
  const r = Math.min(radius, halfW - 0.1, halfD - 0.1);
  const shape = new THREE.Shape();
  shape.moveTo(-halfW + r, -halfD);
  shape.lineTo(halfW - r, -halfD);
  shape.absarc(halfW - r, -halfD + r, r, -Math.PI * 0.5, 0, false);
  shape.lineTo(halfW, halfD - r);
  shape.absarc(halfW - r, halfD - r, r, 0, Math.PI * 0.5, false);
  shape.lineTo(-halfW + r, halfD);
  shape.absarc(-halfW + r, halfD - r, r, Math.PI * 0.5, Math.PI, false);
  shape.lineTo(-halfW, -halfD + r);
  shape.absarc(-halfW + r, -halfD + r, r, Math.PI, Math.PI * 1.5, false);
  shape.closePath();
  return shape;
}

function createRoundedRectHole(halfW: number, halfD: number, radius: number): THREE.Path {
  const r = Math.min(radius, halfW - 0.1, halfD - 0.1);
  const hole = new THREE.Path();
  hole.moveTo(-halfW + r, -halfD);
  hole.absarc(-halfW + r, -halfD + r, r, -Math.PI * 0.5, -Math.PI, true);
  hole.lineTo(-halfW, halfD - r);
  hole.absarc(-halfW + r, halfD - r, r, Math.PI, Math.PI * 0.5, true);
  hole.lineTo(halfW - r, halfD);
  hole.absarc(halfW - r, halfD - r, r, Math.PI * 0.5, 0, true);
  hole.lineTo(halfW, -halfD + r);
  hole.absarc(halfW - r, -halfD + r, r, 0, -Math.PI * 0.5, true);
  hole.closePath();
  return hole;
}

function createRoundedRingGeometry(
  innerHalfW: number,
  innerHalfD: number,
  innerR: number,
  outerHalfW: number,
  outerHalfD: number,
  outerR: number,
  height: number,
  uvTileMeters: number,
  bevelThickness = 0.018,
  bevelSize = 0.022,
  bevelSegments = 1,
): THREE.BufferGeometry {
  const shape = createRoundedRectShape(outerHalfW, outerHalfD, outerR);
  shape.holes.push(createRoundedRectHole(innerHalfW, innerHalfD, innerR));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  if (pos && norm && uv) {
    for (let i = 0; i < pos.count; i += 1) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const ny = norm.getY(i);
      if (Math.abs(ny) > 0.45) {
        uv.setXY(i, px / uvTileMeters, pz / uvTileMeters);
      } else {
        uv.setXY(i, (px + pz) / uvTileMeters, py / uvTileMeters);
      }
    }
    uv.needsUpdate = true;
  }
  return geo;
}

function createBeveledSlabGeometry(
  halfW: number,
  halfD: number,
  radius: number,
  height: number,
  uvTileMeters: number,
): THREE.BufferGeometry {
  const shape = createRoundedRectShape(halfW, halfD, radius);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.022,
    bevelSegments: 1,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  if (pos && norm && uv) {
    for (let i = 0; i < pos.count; i += 1) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const ny = norm.getY(i);
      if (Math.abs(ny) > 0.45) {
        uv.setXY(i, (px + halfW) / uvTileMeters, (pz + halfD) / uvTileMeters);
      } else {
        uv.setXY(i, (px + pz) / uvTileMeters, py / uvTileMeters);
      }
    }
    uv.needsUpdate = true;
  }
  return geo;
}

function createAoShadowRingGeometry(
  halfW: number,
  halfD: number,
  radius: number,
  stripWidth: number,
  side: "inner" | "outer",
  tuck = 0.03,
): THREE.BufferGeometry {
  const r = Math.min(radius, halfW - 0.1, halfD - 0.1);
  const cornerSteps = 10;
  const loopPts: Array<{ x: number; z: number; nx: number; nz: number }> = [];

  const pushArc = (arcCx: number, arcCz: number, startAngle: number, endAngle: number) => {
    for (let i = 0; i <= cornerSteps; i += 1) {
      const a = startAngle + (i / cornerSteps) * (endAngle - startAngle);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      loopPts.push({
        x: arcCx + cos * r,
        z: arcCz + sin * r,
        nx: cos,
        nz: sin,
      });
    }
  };

  pushArc(halfW - r, -halfD + r, -Math.PI * 0.5, 0);
  pushArc(halfW - r, halfD - r, 0, Math.PI * 0.5);
  pushArc(-halfW + r, halfD - r, Math.PI * 0.5, Math.PI);
  pushArc(-halfW + r, -halfD + r, Math.PI, Math.PI * 1.5);
  const first = loopPts[0]!;
  loopPts.push({ x: first.x, z: first.z, nx: first.nx, nz: first.nz });

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const dir = side === "outer" ? 1 : -1;
  let accumLen = 0;
  for (let i = 0; i < loopPts.length; i += 1) {
    const pt = loopPts[i]!;
    if (i > 0) {
      const prev = loopPts[i - 1]!;
      accumLen += Math.hypot(pt.x - prev.x, pt.z - prev.z);
    }
    const vCoord = accumLen / 4.5;
    const cx0 = pt.x - pt.nx * dir * tuck;
    const cz0 = pt.z - pt.nz * dir * tuck;
    const gx0 = pt.x + pt.nx * dir * stripWidth;
    const gz0 = pt.z + pt.nz * dir * stripWidth;

    positions.push(cx0, 0, cz0, gx0, 0, gz0);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, vCoord, 1, vCoord);
  }

  for (let i = 0; i < loopPts.length - 1; i += 1) {
    const c0 = i * 2;
    const g0 = c0 + 1;
    const c1 = c0 + 2;
    const g1 = c0 + 3;
    if (side === "outer") {
      indices.push(c0, c1, g1, c0, g1, g0);
    } else {
      indices.push(c0, g1, c1, c0, g0, g1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function getGrassTuftGeometry(): THREE.BufferGeometry {
  if (cachedGrassGeo) return cachedGrassGeo;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const uvs: number[] = [];
  for (let leaf = 0; leaf < 4; leaf += 1) {
    const angle = leaf * 2.4;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const length = 0.21 + seededRand(375 + leaf) * 0.15;
    const arch = 0.24 + leaf * 0.24;
    const width = 0.028 + seededRand(508 + leaf) * 0.021;
    for (let row = 0; row <= 3; row += 1) {
      const t = row / 3;
      const reach = 0.018 + length * arch * t * t;
      const height = length * t * (1.3 - arch * t * 0.68);
      const spread = width * (0.08 + Math.sin(Math.PI * t) * (1.14 - 0.32 * t));
      for (let side = -1; side <= 1; side += 1) {
        const across = side * spread;
        const fold = Math.abs(across) * (0.24 + t * 0.25);
        positions.push(cos * reach - sin * across, height + fold, sin * reach + cos * across);
        const light = 0.72 + t * 0.28 + (side === 0 ? 0.05 : 0);
        colors.push(light, light, light * 0.78);
        uvs.push(leaf * 0.16 + side * 0.03, t * 0.24);
        if (row > 0 && side > -1) {
          const i = positions.length / 3 - 1;
          indices.push(i - 4, i - 3, i - 1, i - 1, i - 3, i);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const normals = geo.getAttribute("normal");
  const blade = new THREE.Vector3();
  for (let i = 0; i < normals.count; i++) {
    blade.fromBufferAttribute(normals, i);
    blade.y += 3;
    blade.normalize();
    normals.setXYZ(i, blade.x, blade.y, blade.z);
  }
  cachedGrassGeo = geo;
  return geo;
}

function getWildflowerSprigGeometry(): THREE.BufferGeometry {
  if (cachedWildflowerGeo) return cachedWildflowerGeo;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const stemBase = new THREE.Color(0x365b30);
  const stemTop = new THREE.Color(0x5b8942);
  const petalOuter = new THREE.Color(0xfcfbf2);
  const petalCenter = new THREE.Color(0xf4cf62);

  const stems: Array<{
    angle: number;
    lean: number;
    height: number;
    petalR: number;
    offsetX: number;
    offsetZ: number;
  }> = [
    { angle: 0.35, lean: 0.08, height: 0.3, petalR: 0.056, offsetX: 0.0, offsetZ: 0.0 },
    { angle: 2.45, lean: 0.1, height: 0.24, petalR: 0.048, offsetX: -0.045, offsetZ: 0.035 },
    { angle: 4.55, lean: 0.09, height: 0.21, petalR: 0.044, offsetX: 0.042, offsetZ: -0.032 },
  ];

  let vOffset = 0;
  for (const s of stems) {
    const cos = Math.cos(s.angle);
    const sin = Math.sin(s.angle);
    const px = -sin;
    const pz = cos;
    const hw = 0.011;
    const tx = s.offsetX + cos * s.lean;
    const ty = s.height;
    const tz = s.offsetZ + sin * s.lean;

    const stemVerts: Array<[number, number, number, THREE.Color]> = [
      [s.offsetX - px * hw, 0, s.offsetZ - pz * hw, stemBase],
      [s.offsetX + px * hw, 0, s.offsetZ + pz * hw, stemBase],
      [tx - px * (hw * 0.65), ty, tz - pz * (hw * 0.65), stemTop],
      [tx + px * (hw * 0.65), ty, tz + pz * (hw * 0.65), stemTop],
    ];
    for (const [vx, vy, vz, col] of stemVerts) {
      positions.push(vx, vy, vz);
      colors.push(col.r, col.g, col.b);
    }
    indices.push(vOffset, vOffset + 1, vOffset + 2, vOffset + 1, vOffset + 3, vOffset + 2);
    vOffset += 4;

    const centerIdx = vOffset;
    positions.push(tx, ty + 0.016, tz);
    colors.push(petalCenter.r, petalCenter.g, petalCenter.b);
    vOffset += 1;

    const petalCount = 5;
    for (let p = 0; p < petalCount; p += 1) {
      const pa = (p / petalCount) * Math.PI * 2 + s.angle;
      const pNext = ((p + 0.5) / petalCount) * Math.PI * 2 + s.angle;
      const pPrev = ((p - 0.5) / petalCount) * Math.PI * 2 + s.angle;
      const rTip = s.petalR;
      const rSide = s.petalR * 0.44;
      const pVerts: Array<[number, number, number, THREE.Color]> = [
        [tx + Math.cos(pPrev) * rSide, ty + 0.004, tz + Math.sin(pPrev) * rSide, petalOuter],
        [tx + Math.cos(pa) * rTip, ty + 0.012, tz + Math.sin(pa) * rTip, petalOuter],
        [tx + Math.cos(pNext) * rSide, ty + 0.004, tz + Math.sin(pNext) * rSide, petalOuter],
      ];
      for (const [vx, vy, vz, col] of pVerts) {
        positions.push(vx, vy, vz);
        colors.push(col.r, col.g, col.b);
      }
      indices.push(centerIdx, vOffset, vOffset + 1, centerIdx, vOffset + 1, vOffset + 2);
      vOffset += 3;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const norm = geo.attributes.normal;
  if (norm) {
    const tmp = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < norm.count; i += 1) {
      tmp.set(norm.getX(i), norm.getY(i), norm.getZ(i));
      tmp.lerp(up, 0.72).normalize();
      norm.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }
    norm.needsUpdate = true;
  }
  cachedWildflowerGeo = geo;
  return geo;
}

function getButterflyWingGeometry(side: 1 | -1): THREE.BufferGeometry {
  if (side === -1 && cachedBfLeftWingGeo) return cachedBfLeftWingGeo;
  if (side === 1 && cachedBfRightWingGeo) return cachedBfRightWingGeo;
  const s = side;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.015);
  shape.bezierCurveTo(s * 0.055, 0.115, s * 0.145, 0.12, s * 0.155, 0.045);
  shape.bezierCurveTo(s * 0.15, 0.004, s * 0.095, -0.014, s * 0.072, -0.018);
  shape.bezierCurveTo(s * 0.118, -0.042, s * 0.115, -0.105, s * 0.055, -0.108);
  shape.bezierCurveTo(s * 0.018, -0.105, s * 0.005, -0.055, 0, -0.028);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, 4);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  if (side === -1) cachedBfLeftWingGeo = geo;
  else cachedBfRightWingGeo = geo;
  return geo;
}

function getButterflyThoraxGeometry(): THREE.BufferGeometry {
  if (cachedBfThoraxGeo) return cachedBfThoraxGeo;
  const geo = new THREE.CapsuleGeometry(0.011, 0.078, 3, 6);
  geo.rotateX(Math.PI / 2);
  cachedBfThoraxGeo = geo;
  return geo;
}

function colorizeGeo(src: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== "position" && name !== "normal") {
      g.deleteAttribute(name);
    }
  }
  const c = new THREE.Color(hex);
  const count = g.attributes.position!.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return g;
}

function getBeeBodyGeometry(): THREE.BufferGeometry {
  if (cachedBeeBodyGeo) return cachedBeeBodyGeo;
  const bodyRaw = new THREE.SphereGeometry(0.036, 8, 6);
  bodyRaw.scale(0.85, 0.82, 1.35);
  const midRaw = new THREE.CylinderGeometry(0.037, 0.036, 0.02, 8);
  midRaw.rotateX(Math.PI / 2);
  midRaw.scale(0.85, 0.82, 1);
  midRaw.translate(0, 0, -0.005);
  const tailRaw = new THREE.CylinderGeometry(0.037, 0.036, 0.02, 8);
  tailRaw.rotateX(Math.PI / 2);
  tailRaw.scale(0.85 * 0.86, 0.82 * 0.86, 0.8);
  tailRaw.translate(0, 0, -0.026);

  const g1 = colorizeGeo(bodyRaw, 0xf5b82e);
  const g2 = colorizeGeo(midRaw, 0x1e1b18);
  const g3 = colorizeGeo(tailRaw, 0x1e1b18);
  bodyRaw.dispose();
  midRaw.dispose();
  tailRaw.dispose();

  const merged = mergeGeometries([g1, g2, g3], false)!;
  g1.dispose();
  g2.dispose();
  g3.dispose();
  cachedBeeBodyGeo = merged;
  return merged;
}

function getBeeWingGeometry(side: 1 | -1): THREE.BufferGeometry {
  if (side === -1 && cachedBeeLeftWingGeo) return cachedBeeLeftWingGeo;
  if (side === 1 && cachedBeeRightWingGeo) return cachedBeeRightWingGeo;
  const geo = new THREE.CircleGeometry(0.028, 7);
  geo.scale(1.35, 0.72, 1);
  geo.translate(side * 0.036, 0, 0);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  if (side === -1) cachedBeeLeftWingGeo = geo;
  else cachedBeeRightWingGeo = geo;
  return geo;
}

function getSharedSimpleGeos() {
  if (!cachedRippleGeo) {
    cachedRippleGeo = new THREE.RingGeometry(0.32, 0.355, 24);
    cachedRippleGeo.rotateX(-Math.PI / 2);
  }
  if (!cachedPoolGeo) {
    cachedPoolGeo = new THREE.PlaneGeometry(8.4, 8.4);
    cachedPoolGeo.rotateX(-Math.PI / 2);
  }
  if (!cachedStepGeo) {
    cachedStepGeo = createBeveledSlabGeometry(0.68, 0.36, 0.09, 0.075, 1.8);
  }
  if (!cachedSoilBedGeo) {
    cachedSoilBedGeo = new THREE.PlaneGeometry(0.68 * 2 + 0.42, 0.36 * 2 + 0.36);
    cachedSoilBedGeo.rotateX(-Math.PI / 2);
  }
  if (!cachedHeadlightGeo) {
    cachedHeadlightGeo = new THREE.PlaneGeometry(2.2, 4.8);
    cachedHeadlightGeo.rotateX(-Math.PI / 2);
  }
  if (!cachedTaillightGeo) {
    cachedTaillightGeo = new THREE.PlaneGeometry(1.4, 0.85);
    cachedTaillightGeo.rotateX(-Math.PI / 2);
  }
  return {
    rippleGeo: cachedRippleGeo,
    poolGeo: cachedPoolGeo,
    stepGeo: cachedStepGeo,
    soilBedGeo: cachedSoilBedGeo,
    headlightGeo: cachedHeadlightGeo,
    taillightGeo: cachedTaillightGeo,
  };
}

function createFallbackTree(isPine: boolean): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.22, 1.5, 10),
    new THREE.MeshStandardMaterial({ color: 0x563c2d, roughness: 0.9 }),
  );
  trunk.position.y = 0.75;
  trunk.castShadow = true;
  g.add(trunk);
  const foliageMat = new THREE.MeshStandardMaterial({
    color: isPine ? 0x2a533e : 0x416e42,
    roughness: 0.84,
  });
  const mainCanopy = new THREE.Mesh(new THREE.SphereGeometry(isPine ? 1.05 : 1.32, 12, 8), foliageMat);
  mainCanopy.scale.set(1, isPine ? 1.45 : 0.9, 1);
  mainCanopy.position.y = isPine ? 2.55 : 2.5;
  mainCanopy.castShadow = true;
  g.add(mainCanopy);
  return g;
}

function createFallbackCar(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, 0.75, 2.5),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.4 }),
  );
  body.position.y = 0.52;
  body.castShadow = true;
  g.add(body);
  return g;
}

function createFallbackFountain(): {
  readonly group: THREE.Group;
  readonly waterMats: THREE.MeshStandardMaterial[];
} {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x938265, roughness: 0.82 });
  const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.5, 0.38, 24), stoneMat);
  basinOuter.position.y = 0.19;
  basinOuter.castShadow = true;
  basinOuter.receiveShadow = true;
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x1e6078,
    emissive: 0x164e63,
    emissiveIntensity: 0.12,
    roughness: 0.12,
    metalness: 0.35,
  });
  const waterDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.32, 24), waterMat);
  waterDisc.position.y = 0.18;
  waterDisc.receiveShadow = true;
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.52, 0.78, 14), stoneMat);
  pedestal.position.y = 0.56;
  pedestal.castShadow = true;
  const upperBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.36, 0.22, 18), stoneMat);
  upperBowl.position.y = 0.98;
  upperBowl.castShadow = true;
  group.add(basinOuter, waterDisc, pedestal, upperBowl);
  return { group, waterMats: [waterMat] };
}

function createFallbackPergola(): {
  readonly group: THREE.Group;
  readonly bulbMats: THREE.MeshStandardMaterial[];
} {
  const group = new THREE.Group();
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x573d2b, roughness: 0.7 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x745d48, roughness: 0.8 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.14, 2.9), deckMat);
  deck.position.y = 0.07;
  deck.receiveShadow = true;
  group.add(deck);
  for (const px of [-1.8, 1.8]) {
    for (const pz of [-1.2, 1.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.6, 0.15), timberMat);
      post.position.set(px, 1.4, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      group.add(post);
    }
  }
  for (const pz of [-1.2, 1.2]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.14, 0.16), timberMat);
    beam.position.set(0, 2.74, pz);
    beam.castShadow = true;
    group.add(beam);
  }
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d1,
    emissive: 0xffc069,
    emissiveIntensity: 0.2,
    roughness: 0.25,
  });
  return { group, bulbMats: [bulbMat] };
}

function createFallbackPlanter(tr: InstanceTransform): THREE.Group {
  const g = new THREE.Group();
  g.position.set(tr.x, tr.y, tr.z);
  g.rotation.y = tr.rotY;
  g.scale.set(tr.sx, tr.sy, tr.sz);
  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.32, 0.88),
    new THREE.MeshStandardMaterial({ color: 0x6c7078, roughness: 0.86 }),
  );
  rim.position.y = 0.16;
  rim.castShadow = true;
  rim.receiveShadow = true;
  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.28, 0.68),
    new THREE.MeshStandardMaterial({ color: 0x3b2e24, roughness: 0.95 }),
  );
  soil.position.y = 0.19;
  g.add(rim, soil);
  return g;
}

const insectMatBody = new THREE.Matrix4();
const insectMatLocal = new THREE.Matrix4();
const insectMatFinal = new THREE.Matrix4();
const insectPos = new THREE.Vector3();
const insectQuat = new THREE.Quaternion();
const insectScl = new THREE.Vector3();
const insectEuler = new THREE.Euler();

export interface ExteriorExclusionRect {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export function buildExteriorWorld(
  totalW: number,
  totalD: number,
  anisotropy: number,
  centerX = totalW / 2,
  centerZ = totalD / 2,
  skateparkRect?: ExteriorExclusionRect | null,
): BuiltExteriorWorld {
  const root = new THREE.Group();
  const cx = centerX;
  const cz = centerZ;
  const groundY = -0.36;
  const simpleGeos = getSharedSimpleGeos();

  const roadMargin = 9.4;
  const roadW = 5.6;
  const sidewalkW = 1.55;
  const roadInnerHalfW = totalW / 2 + roadMargin;
  const roadInnerHalfD = totalD / 2 + roadMargin;
  const roadOuterHalfW = roadInnerHalfW + roadW;
  const roadOuterHalfD = roadInnerHalfD + roadW;
  const sidewalkInnerCornerR = 2.65;
  const roadInnerCornerR = sidewalkInnerCornerR + sidewalkW;
  const roadOuterCornerR = roadInnerCornerR + roadW;
  const sidewalkOuterCornerR = roadOuterCornerR + sidewalkW;
  const centerHalfW = roadInnerHalfW + roadW * 0.5;
  const centerHalfD = roadInnerHalfD + roadW * 0.5;
  const centerCornerR = roadInnerCornerR + roadW * 0.5;

  const sampleTerrainOffset = (worldX: number, worldZ: number): number => {
    const dxOut = Math.max(0, Math.abs(worldX - cx) - (roadOuterHalfW + 5.0));
    const dzOut = Math.max(0, Math.abs(worldZ - cz) - (roadOuterHalfD + 5.0));
    const distOut = Math.hypot(dxOut, dzOut);
    if (distOut <= 0.001) return 0;
    const parkDistance = skateparkRect ? Math.max(
      skateparkRect.minX - worldX, worldX - skateparkRect.maxX,
      skateparkRect.minZ - worldZ, worldZ - skateparkRect.maxZ,
    ) : Infinity;
    const hillMask = smoothstep(0, 19, distOut) * smoothstep(5, 15, parkDistance);
    const wave1 = Math.sin(worldX * 0.032 + 0.7) * Math.cos(worldZ * 0.029 - 0.4);
    const wave2 = Math.sin((worldX + worldZ) * 0.055) * 0.45;
    const wave3 = Math.cos(worldX * 0.018 - worldZ * 0.021) * 0.65;
    const rawH = Math.max(
      0,
      (wave1 * 0.5 + 0.5) * 1.45 + (wave2 * 0.5 + 0.5) * 0.65 + (wave3 * 0.5 + 0.5) * 0.5,
    );
    const ridge = Math.sin(worldX * 0.24 + worldZ * 0.13) + Math.cos(worldZ * 0.31);
    return (2.1 + rawH * 1.65 + ridge * 0.62) * hillMask;
  };

  const extMats = getExteriorSharedMaterials(anisotropy);
  extMats.meadowCenterUniform.value.set(cx, cz);
  const {
    lawnMat,
    sidewalkMat,
    asphaltMat,
    pathMat,
    curbMat,
    aoStripMat,
    soilBedMat,
    grassTuftMat,
    wildflowerMat,
    lampPoolMat,
    lampHaloMat,
    cloudShadowMat,
    headlightMat,
    tailLightMat,
    fireflyMat,
    butterflyThoraxMat,
    butterflyWingMat,
    beeBodyMat,
    beeWingMat,
  } = extMats;

  const terrainSize = Math.max(460, Math.max(totalW, totalD) + 380);
  const lawnGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, 180, 180);
  lawnGeo.rotateX(-Math.PI / 2);
  const lawnPos = lawnGeo.attributes.position;
  const lawnUv = lawnGeo.attributes.uv;
  if (lawnPos && lawnUv) {
    for (let i = 0; i < lawnPos.count; i += 1) {
      const vx = lawnPos.getX(i);
      const vz = lawnPos.getZ(i);
      const wy = sampleTerrainOffset(cx + vx, cz + vz);
      lawnPos.setY(i, wy);
      lawnUv.setXY(i, (vx + vz * 0.27) / 3.65, (vz - vx * 0.27) / 3.65);
    }
    lawnPos.needsUpdate = true;
    lawnUv.needsUpdate = true;
    lawnGeo.computeVertexNormals();
  }

  const lawn = new THREE.Mesh(lawnGeo, lawnMat);
  lawn.userData.sharedMaterial = true;
  lawn.position.set(cx, groundY, cz);
  lawn.receiveShadow = true;
  root.add(lawn);

  const innerSidewalkGeo = createRoundedRingGeometry(
    roadInnerHalfW - sidewalkW,
    roadInnerHalfD - sidewalkW,
    sidewalkInnerCornerR,
    roadInnerHalfW,
    roadInnerHalfD,
    roadInnerCornerR,
    0.085,
    3.45,
  );
  const outerSidewalkGeo = createRoundedRingGeometry(
    roadOuterHalfW,
    roadOuterHalfD,
    roadOuterCornerR,
    roadOuterHalfW + sidewalkW,
    roadOuterHalfD + sidewalkW,
    sidewalkOuterCornerR,
    0.085,
    3.45,
  );
  const mergedSidewalkGeo = mergeGeometries([innerSidewalkGeo, outerSidewalkGeo], false)!;
  innerSidewalkGeo.dispose();
  outerSidewalkGeo.dispose();
  const sidewalkMesh = new THREE.Mesh(mergedSidewalkGeo, sidewalkMat);
  sidewalkMesh.userData.sharedMaterial = true;
  sidewalkMesh.position.set(cx, groundY, cz);
  sidewalkMesh.receiveShadow = true;

  const roadGeo = createRoundedRingGeometry(
    roadInnerHalfW,
    roadInnerHalfD,
    roadInnerCornerR,
    roadOuterHalfW,
    roadOuterHalfD,
    roadOuterCornerR,
    0.045,
    4.1,
  );
  const roadMesh = new THREE.Mesh(roadGeo, asphaltMat);
  roadMesh.userData.sharedMaterial = true;
  roadMesh.position.set(cx, groundY, cz);
  roadMesh.receiveShadow = true;

  root.add(sidewalkMesh, roadMesh);

  const dummy = new THREE.Object3D();
  const crossing = new THREE.InstancedMesh(simpleGeos.stepGeo, pathMat, 14);
  crossing.userData.sharedGeometry = true;
  crossing.userData.sharedMaterial = true;
  crossing.receiveShadow = true;
  crossing.matrixAutoUpdate = false;
  const sandstone = new THREE.Color();
  for (let i = 0; i < crossing.count; i += 1) {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const seam = (seededRand(415 + row) - 0.5) * 0.36;
    const width = 1.52 - side * seam;
    dummy.position.set(
      cx + seam + side * (width * 0.5 + 0.035),
      groundY - 0.022,
      cz + centerHalfD + (row - 3) * (roadW / 7),
    );
    dummy.rotation.set(0, (seededRand(4180 + i) - 0.5) * 0.024, 0);
    dummy.scale.set(width / 1.404, 1, 0.97);
    dummy.updateMatrix();
    crossing.setMatrixAt(i, dummy.matrix);
    sandstone.setScalar(0.83 + seededRand(810 + i) * 0.17);
    crossing.setColorAt(i, sandstone);
  }
  root.add(crossing);

  const walkInnerHalfW = totalW / 2 + 1.45;
  const walkInnerHalfD = totalD / 2 + 1.45;
  const walkInnerCornerR = 1.15;
  const walkW = 1.5;
  const walkOuterHalfW = walkInnerHalfW + walkW;
  const walkOuterHalfD = walkInnerHalfD + walkW;
  const walkOuterCornerR = 2.65;

  const walkGeo = createRoundedRingGeometry(
    walkInnerHalfW,
    walkInnerHalfD,
    walkInnerCornerR,
    walkOuterHalfW,
    walkOuterHalfD,
    walkOuterCornerR,
    0.09,
    2.8,
  );
  const walkMesh = new THREE.Mesh(walkGeo, pathMat);
  walkMesh.userData.sharedMaterial = true;
  walkMesh.position.set(cx, groundY, cz);
  walkMesh.receiveShadow = true;
  root.add(walkMesh);

  const curbW = 0.16;
  const curbDepth = 0.12;
  const curbBevelThick = 0.015;
  const curbBevelSize = 0.022;
  const aoWidth = 0.32;

  const curbGeos: THREE.BufferGeometry[] = [];
  const aoGeos: THREE.BufferGeometry[] = [];

  const pushGraniteCurb = (
    innerHW: number,
    innerHD: number,
    innerR: number,
    outerHW: number,
    outerHD: number,
    outerR: number,
  ) => {
    curbGeos.push(
      createRoundedRingGeometry(
        innerHW,
        innerHD,
        innerR,
        outerHW,
        outerHD,
        outerR,
        curbDepth,
        1.85,
        curbBevelThick,
        curbBevelSize,
        1,
      ),
    );
  };

  const pushAoShadowRing = (
    halfW: number,
    halfD: number,
    radius: number,
    stripWidth: number,
    side: "inner" | "outer",
  ) => {
    aoGeos.push(createAoShadowRingGeometry(halfW, halfD, radius, stripWidth, side, 0.03));
  };

  const walkInnerCurbInnerW = walkInnerHalfW - 0.12;
  const walkInnerCurbInnerD = walkInnerHalfD - 0.12;
  const walkInnerCurbInnerR = walkInnerCornerR - 0.12;
  pushGraniteCurb(
    walkInnerCurbInnerW,
    walkInnerCurbInnerD,
    walkInnerCurbInnerR,
    walkInnerCurbInnerW + curbW,
    walkInnerCurbInnerD + curbW,
    walkInnerCurbInnerR + curbW,
  );
  pushAoShadowRing(walkInnerCurbInnerW, walkInnerCurbInnerD, walkInnerCurbInnerR, 0.22, "inner");

  const walkOuterCurbInnerW = walkOuterHalfW - 0.02;
  const walkOuterCurbInnerD = walkOuterHalfD - 0.02;
  const walkOuterCurbInnerR = walkOuterCornerR - 0.02;
  const walkOuterCurbOuterW = walkOuterCurbInnerW + curbW;
  const walkOuterCurbOuterD = walkOuterCurbInnerD + curbW;
  const walkOuterCurbOuterR = walkOuterCurbInnerR + curbW;
  pushGraniteCurb(
    walkOuterCurbInnerW,
    walkOuterCurbInnerD,
    walkOuterCurbInnerR,
    walkOuterCurbOuterW,
    walkOuterCurbOuterD,
    walkOuterCurbOuterR,
  );
  pushAoShadowRing(walkOuterCurbOuterW, walkOuterCurbOuterD, walkOuterCurbOuterR, aoWidth, "outer");

  const innerSidewalkCurbOuterW = roadInnerHalfW - sidewalkW + 0.02;
  const innerSidewalkCurbOuterD = roadInnerHalfD - sidewalkW + 0.02;
  const innerSidewalkCurbOuterR = sidewalkInnerCornerR + 0.02;
  const innerSidewalkCurbInnerW = innerSidewalkCurbOuterW - curbW;
  const innerSidewalkCurbInnerD = innerSidewalkCurbOuterD - curbW;
  const innerSidewalkCurbInnerR = innerSidewalkCurbOuterR - curbW;
  pushGraniteCurb(
    innerSidewalkCurbInnerW,
    innerSidewalkCurbInnerD,
    innerSidewalkCurbInnerR,
    innerSidewalkCurbOuterW,
    innerSidewalkCurbOuterD,
    innerSidewalkCurbOuterR,
  );
  pushAoShadowRing(
    innerSidewalkCurbInnerW,
    innerSidewalkCurbInnerD,
    innerSidewalkCurbInnerR,
    aoWidth,
    "inner",
  );

  const outerSidewalkCurbInnerW = roadOuterHalfW + sidewalkW - 0.02;
  const outerSidewalkCurbInnerD = roadOuterHalfD + sidewalkW - 0.02;
  const outerSidewalkCurbInnerR = sidewalkOuterCornerR - 0.02;
  const outerSidewalkCurbOuterW = outerSidewalkCurbInnerW + curbW;
  const outerSidewalkCurbOuterD = outerSidewalkCurbInnerD + curbW;
  const outerSidewalkCurbOuterR = outerSidewalkCurbInnerR + curbW;
  pushGraniteCurb(
    outerSidewalkCurbInnerW,
    outerSidewalkCurbInnerD,
    outerSidewalkCurbInnerR,
    outerSidewalkCurbOuterW,
    outerSidewalkCurbOuterD,
    outerSidewalkCurbOuterR,
  );
  pushAoShadowRing(
    outerSidewalkCurbOuterW,
    outerSidewalkCurbOuterD,
    outerSidewalkCurbOuterR,
    aoWidth,
    "outer",
  );

  const mergedCurbGeo = mergeGeometries(curbGeos, false)!;
  for (const g of curbGeos) g.dispose();
  const curbMesh = new THREE.Mesh(mergedCurbGeo, curbMat);
  curbMesh.userData.sharedMaterial = true;
  curbMesh.position.set(cx, groundY, cz);
  curbMesh.receiveShadow = true;
  root.add(curbMesh);

  const mergedAoGeo = mergeGeometries(aoGeos, false)!;
  for (const g of aoGeos) g.dispose();
  const aoMesh = new THREE.Mesh(mergedAoGeo, aoStripMat);
  aoMesh.userData.sharedMaterial = true;
  aoMesh.position.set(cx, groundY + 0.008, cz);
  aoMesh.renderOrder = 1;
  root.add(aoMesh);

  const stepHalfW = 0.68;
  const stepHalfD = 0.36;
  const southGapStart = cz + walkOuterCurbOuterD + 0.54;
  const southGapEnd = cz + innerSidewalkCurbInnerD - 0.54;
  const stepCount = Math.max(3, Math.round((southGapEnd - southGapStart) / 0.88) + 1);
  const stepCentersZ: number[] = [];

  const soilBedInst = new THREE.InstancedMesh(simpleGeos.soilBedGeo, soilBedMat, stepCount);
  soilBedInst.userData.sharedGeometry = true;
  soilBedInst.userData.sharedMaterial = true;
  soilBedInst.renderOrder = 1;
  soilBedInst.matrixAutoUpdate = false;

  const stepInst = new THREE.InstancedMesh(simpleGeos.stepGeo, pathMat, stepCount);
  stepInst.userData.sharedGeometry = true;
  stepInst.userData.sharedMaterial = true;
  stepInst.receiveShadow = true;
  stepInst.matrixAutoUpdate = false;

  for (let i = 0; i < stepCount; i += 1) {
    const frac = stepCount === 1 ? 0.5 : i / (stepCount - 1);
    const sz = southGapStart + frac * (southGapEnd - southGapStart);
    stepCentersZ.push(sz);

    dummy.position.set(cx, groundY + 0.008, sz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    soilBedInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(cx, groundY, sz);
    dummy.updateMatrix();
    stepInst.setMatrixAt(i, dummy.matrix);
  }
  soilBedInst.instanceMatrix.needsUpdate = true;
  soilBedInst.computeBoundingSphere();
  stepInst.instanceMatrix.needsUpdate = true;
  stepInst.computeBoundingSphere();
  root.add(soilBedInst, stepInst);

  const lightSources: ExteriorLightSource[] = [];

  const pondX = cx + walkOuterHalfW + 2.45;
  const pondZ = cz + Math.max(0, totalD / 2 - 4.2);
  const fountainWaterMats: THREE.MeshStandardMaterial[] = [];
  const fountainModel = cloneModel("exterior/fountain", { cloneMaterials: true });
  if (fountainModel) {
    fountainModel.position.set(pondX, groundY, pondZ);
    fountainModel.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (
          mat instanceof THREE.MeshStandardMaterial &&
          mat.name.toLowerCase().includes("water")
        ) {
          fountainWaterMats.push(mat);
        }
      }
    });
    root.add(fountainModel);
  } else {
    const fbFountain = createFallbackFountain();
    fbFountain.group.position.set(pondX, groundY, pondZ);
    fountainWaterMats.push(...fbFountain.waterMats);
    root.add(fbFountain.group);
  }

  const pondLightSource: ExteriorLightSource = {
    x: pondX,
    y: groundY + 0.65,
    z: pondZ,
    color: 0x45e6c6,
    distance: 10,
    decay: 1.45,
    intensity: 0,
  };
  lightSources.push(pondLightSource);

  const pondRipples: Array<{ readonly mesh: THREE.Mesh; readonly mat: THREE.MeshBasicMaterial; phase: number }> = [];
  for (let i = 0; i < 2; i += 1) {
    const rMat = new THREE.MeshBasicMaterial({
      color: 0xd8f0ff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rMesh = new THREE.Mesh(simpleGeos.rippleGeo, rMat);
    rMesh.userData.sharedGeometry = true;
    rMesh.position.set(pondX, groundY + 0.34, pondZ);
    root.add(rMesh);
    pondRipples.push({ mesh: rMesh, mat: rMat, phase: i / 2 });
  }

  const pergolaX = cx - walkOuterHalfW - 2.45;
  const pergolaZ = cz + Math.max(0, totalD / 2 - 3.6);
  const pergolaBulbMats: THREE.MeshStandardMaterial[] = [];
  const pergolaModel = cloneModel("exterior/pergola", { cloneMaterials: true });
  if (pergolaModel) {
    pergolaModel.position.set(pergolaX, groundY, pergolaZ);
    pergolaModel.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (
          mat instanceof THREE.MeshStandardMaterial &&
          mat.name.toLowerCase().includes("pergolabulb")
        ) {
          pergolaBulbMats.push(mat);
        }
      }
    });
    root.add(pergolaModel);
  } else {
    const fbPergola = createFallbackPergola();
    fbPergola.group.position.set(pergolaX, groundY, pergolaZ);
    pergolaBulbMats.push(...fbPergola.bulbMats);
    root.add(fbPergola.group);
  }

  const pergolaLightSource: ExteriorLightSource = {
    x: pergolaX,
    y: groundY + 2.45,
    z: pergolaZ,
    color: 0xffcb80,
    distance: 14,
    decay: 1.35,
    intensity: 0,
  };
  lightSources.push(pergolaLightSource);

  const planterZOffset = walkOuterHalfD + 1.15;
  const planterTransforms: InstanceTransform[] = [
    { x: cx - 4.4, y: groundY, z: cz + planterZOffset, sx: 1, sy: 1, sz: 1, rotY: 0 },
    { x: cx + 4.4, y: groundY, z: cz + planterZOffset, sx: 1, sy: 1, sz: 1, rotY: Math.PI },
    { x: cx - 4.4, y: groundY, z: cz - planterZOffset, sx: 1, sy: 1, sz: 1, rotY: Math.PI },
    { x: cx + 4.4, y: groundY, z: cz - planterZOffset, sx: 1, sy: 1, sz: 1, rotY: 0 },
  ];
  const planterBatch = buildInstancedGLB("exterior/planter", planterTransforms, {
    castShadow: true,
    receiveShadow: true,
  });
  if (planterBatch) {
    root.add(planterBatch);
  } else {
    for (const tr of planterTransforms) {
      root.add(createFallbackPlanter(tr));
    }
  }

  const oakShadowTransforms: InstanceTransform[] = [];
  const oakNoShadowTransforms: InstanceTransform[] = [];
  const pineShadowTransforms: InstanceTransform[] = [];
  const pineNoShadowTransforms: InstanceTransform[] = [];
  const bushTransforms: InstanceTransform[] = [];
  const boulderTransforms: InstanceTransform[] = [];
  const benchTransforms: InstanceTransform[] = [];
  const lampTransforms: InstanceTransform[] = [];

  interface OccupiedFootprint {
    readonly x: number;
    readonly z: number;
    readonly r: number;
    readonly grassClearRSq: number;
  }

  const OCC_CELL = 4.0;
  const occGrid = new Map<number, OccupiedFootprint[]>();
  const occKey = (gx: number, gz: number) => ((gx + 2048) << 12) ^ (gz + 2048);
  const occupiedFootprints: OccupiedFootprint[] = [];

  const registerFootprint = (x: number, z: number, r: number, grassClearR: number) => {
    const fp: OccupiedFootprint = { x, z, r, grassClearRSq: grassClearR * grassClearR };
    occupiedFootprints.push(fp);
    const span = Math.ceil(Math.max(r, grassClearR) / OCC_CELL);
    const cellX = Math.floor(x / OCC_CELL);
    const cellZ = Math.floor(z / OCC_CELL);
    for (let ox = -span; ox <= span; ox += 1) {
      for (let oz = -span; oz <= span; oz += 1) {
        const k = occKey(cellX + ox, cellZ + oz);
        let bucket = occGrid.get(k);
        if (!bucket) {
          bucket = [];
          occGrid.set(k, bucket);
        }
        bucket.push(fp);
      }
    }
  };

  registerFootprint(pondX, pondZ, 2.95, 2.55);
  registerFootprint(pergolaX, pergolaZ, 3.05, 2.35);
  for (const pt of planterTransforms) {
    registerFootprint(pt.x, pt.z, 1.65, 1.15);
  }

  const PROP_RADIUS = {
    "skatepark/moss_boulder": 0.9,
    "exterior/tree_oak": 2.85,
    "exterior/tree_pine": 2.45,
    "exterior/bush": 0.95,
    "exterior/bench": 1.35,
    "exterior/lamp_post": 0.72,
  };

  type PropKey = keyof typeof PROP_RADIUS;
  const PROP_GRASS_CLEAR_RADIUS: Record<PropKey, number> = {
    "skatepark/moss_boulder": 0.48,
    "exterior/tree_oak": 0.72,
    "exterior/tree_pine": 0.64,
    "exterior/bush": 0.52,
    "exterior/bench": 0.84,
    "exterior/lamp_post": 0.34,
  };

  const overlapsSkatepark = (x: number, z: number, pad: number): boolean => {
    if (!skateparkRect) return false;
    const { minX, maxX, minZ, maxZ } = skateparkRect;
    return (x >= minX - pad && x <= maxX + pad && z >= minZ - pad && z <= maxZ + pad) ||
      (x >= maxX && x <= maxX + 2.4 + pad && Math.abs(z - (minZ + maxZ) / 2) <= 1.8 + pad);
  };

  const isPropPlacementClear = (x: number, z: number, radius: number, allowOnWalkwayEdge = false): boolean => {
    if (overlapsSkatepark(x, z, radius + 2)) return false;
    const dx = Math.abs(x - cx);
    const dz = Math.abs(z - cz);
    const walkPad = allowOnWalkwayEdge ? 0.15 : radius * 0.65;
    if (dx < walkOuterHalfW + walkPad && dz < walkOuterHalfD + walkPad) {
      if (!allowOnWalkwayEdge) return false;
      if (dx < walkInnerHalfW + 0.45 && dz < walkInnerHalfD + 0.45) return false;
    }
    if (dx < 1.55 + radius * 0.5 && z > cz + walkInnerHalfD && z < cz + roadInnerHalfD) {
      return false;
    }
    const inRoadOuter =
      dx < roadOuterHalfW + sidewalkW + radius * 0.75 &&
      dz < roadOuterHalfD + sidewalkW + radius * 0.75;
    const inRoadInner =
      dx < roadInnerHalfW - sidewalkW - radius * 0.55 &&
      dz < roadInnerHalfD - sidewalkW - radius * 0.55;
    if (inRoadOuter && !inRoadInner) return false;

    for (let i = 0; i < occupiedFootprints.length; i += 1) {
      const occ = occupiedFootprints[i]!;
      const minD = radius + occ.r + 0.3;
      const ddx = x - occ.x;
      const ddz = z - occ.z;
      if (ddx * ddx + ddz * ddz < minD * minD) {
        return false;
      }
    }
    return true;
  };

  const placeProp = (
    key: PropKey,
    x: number,
    z: number,
    scale: number,
    rotY: number,
    castShadow: boolean,
    allowOnWalkwayEdge = false,
  ): boolean => {
    const radius = PROP_RADIUS[key] * Math.max(0.85, scale);
    if (!isPropPlacementClear(x, z, radius, allowOnWalkwayEdge)) {
      return false;
    }
    registerFootprint(x, z, radius, PROP_GRASS_CLEAR_RADIUS[key] * Math.max(0.85, scale));
    const y = groundY + sampleTerrainOffset(x, z);
    const tr: InstanceTransform = { x, y, z, sx: scale, sy: scale, sz: scale, rotY };
    if (key === "exterior/tree_oak") {
      (castShadow ? oakShadowTransforms : oakNoShadowTransforms).push(tr);
    } else if (key === "exterior/tree_pine") {
      (castShadow ? pineShadowTransforms : pineNoShadowTransforms).push(tr);
    } else if (key === "skatepark/moss_boulder") {
      boulderTransforms.push(tr);
    } else if (key === "exterior/bush") {
      bushTransforms.push(tr);
    } else if (key === "exterior/bench") {
      benchTransforms.push(tr);
    } else {
      lampTransforms.push(tr);
    }
    return true;
  };

  const innerRingHalfW = walkOuterHalfW + 2.35;
  const innerRingHalfD = walkOuterHalfD + 2.35;
  let treeIdx = 0;

  for (let x = cx - innerRingHalfW + 1.8; x <= cx + innerRingHalfW - 1.8; x += 6.2) {
    for (const side of [-1, 1]) {
      const z = cz + side * innerRingHalfD;
      const isPine = treeIdx % 3 === 1;
      const scale = 0.86 + ((treeIdx * 17) % 10) * 0.032;
      const front = side > 0;
      const lowProp = treeIdx % 4 === 1 ? "skatepark/moss_boulder" : "exterior/bush";
      placeProp(front ? lowProp : isPine ? "exterior/tree_pine" : "exterior/tree_oak", x, z, scale, treeIdx * 1.1, true);
      const slot = treeIdx % 3;
      if (slot === 0) {
        placeProp(
          "exterior/bench",
          x + 3.1,
          cz + side * (walkOuterHalfD + 0.55),
          0.94,
          side > 0 ? Math.PI : 0,
          true,
          true,
        );
      } else if (slot === 1) {
        placeProp("exterior/bush", x + 3.0, z - side * 0.25, 0.86 + (treeIdx % 3) * 0.1, treeIdx, false);
      } else {
        placeProp(
          "exterior/lamp_post",
          x + 3.1,
          cz + side * (walkOuterHalfD + 0.45),
          0.96,
          side > 0 ? Math.PI : 0,
          true,
          true,
        );
      }
      treeIdx += 1;
    }
  }

  for (let z = cz - innerRingHalfD + 4.4; z <= cz + innerRingHalfD - 4.4; z += 6.4) {
    for (const side of [-1, 1]) {
      const x = cx + side * innerRingHalfW;
      const isPine = treeIdx % 2 === 0;
      const scale = 0.86 + ((treeIdx * 13) % 10) * 0.032;
      const nearFront = z > cz + totalD / 2 - 5;
      placeProp(nearFront ? "exterior/bush" : isPine ? "exterior/tree_pine" : "exterior/tree_oak", x, z, scale, treeIdx * 1.3, true);
      if (treeIdx % 2 === 0) {
        placeProp("exterior/bush", x, z + 3.0, 0.88, treeIdx * 0.7, false);
      } else {
        placeProp(
          "exterior/lamp_post",
          cx + side * (walkOuterHalfW + 0.45),
          z + 3.0,
          0.96,
          side > 0 ? -Math.PI / 2 : Math.PI / 2,
          true,
          true,
        );
      }
      treeIdx += 1;
    }
  }

  const point = new THREE.Vector3();
  let forestSeed = 8301;
  const random = () => seededRand(forestSeed++);
  for (let ring = 0; ring < 3; ring++) {
    const count = 30 + ring * 3;
    for (let i = 0; i < count; i++) {
      const offset = 5.2 + ring * 7.8 + random() * 2.1;
      sampleRoundedLoopPoint(cx, cz, roadOuterHalfW + offset, roadOuterHalfD + offset,
        roadOuterCornerR + offset, (i + ring * 0.45 + random() * 0.32) / count, point);
      if (skateparkRect && point.z > skateparkRect.maxZ && point.z < skateparkRect.maxZ + 15 &&
        point.x > skateparkRect.minX && point.x < skateparkRect.maxX + 6) continue;
      placeProp(random() < 0.54 ? "exterior/tree_pine" : "exterior/tree_oak",
        point.x, point.z, 0.84 + random() * 0.39, random() * Math.PI * 2, false);
    }
  }
  for (const anchor of [...lampTransforms, ...oakNoShadowTransforms, ...pineNoShadowTransforms]) {
    const base = random() * Math.PI * 2;
    for (let j = 0; j < 3; j++) {
      const a = base + j * 0.7;
      const distance = anchor.sy * 3.5 + random() * 1.2;
      placeProp(random() < 0.42 ? "skatepark/moss_boulder" : "exterior/bush",
        anchor.x + Math.cos(a) * distance, anchor.z + Math.sin(a) * distance, 0.6 + random() * 0.6, a, false);
    }
  }

  const addBatchOrFallback = (
    key: PropKey,
    list: readonly InstanceTransform[],
    castShadow: boolean,
  ) => {
    if (list.length === 0) return;
    const sectors = new Map<number, InstanceTransform[]>();
    for (const tr of list) {
      const sector = castShadow ? 0 : Math.floor(Math.atan2(tr.z - cz, tr.x - cx) * 4 / Math.PI);
      const batch = sectors.get(sector);
      if (batch) batch.push(tr);
      else sectors.set(sector, [tr]);
    }
    for (const transforms of sectors.values()) {
      const batched = buildInstancedGLB(key, transforms, { castShadow, receiveShadow: true });
      if (batched) {
        root.add(batched);
        continue;
      }
      if (key !== "exterior/tree_oak" && key !== "exterior/tree_pine") continue;
      for (const tr of transforms) {
        const fb = createFallbackTree(key === "exterior/tree_pine");
        fb.position.set(tr.x, tr.y, tr.z);
        fb.scale.set(tr.sx, tr.sy, tr.sz);
        fb.rotation.y = tr.rotY;
        root.add(fb);
      }
    }
  };

  addBatchOrFallback("exterior/tree_oak", oakShadowTransforms, true);
  addBatchOrFallback("exterior/tree_oak", oakNoShadowTransforms, false);
  addBatchOrFallback("exterior/tree_pine", pineShadowTransforms, true);
  addBatchOrFallback("exterior/tree_pine", pineNoShadowTransforms, false);
  addBatchOrFallback("exterior/bush", bushTransforms, false);
  addBatchOrFallback("skatepark/moss_boulder", boulderTransforms, false);
  addBatchOrFallback("exterior/bench", benchTransforms, true);
  addBatchOrFallback("exterior/lamp_post", lampTransforms, true);

  const isGrassSpotClear = (gx: number, gz: number): boolean => {
    if (overlapsSkatepark(gx, gz, 1.3)) return false;
    const dx = Math.abs(gx - cx);
    const dz = Math.abs(gz - cz);
    const walkCurbDist = sdfRoundedRect(dx, dz, walkOuterCurbOuterW, walkOuterCurbOuterD, walkOuterCurbOuterR);
    if (walkCurbDist < 0.08) return false;
    const innerRoadCurbDist = sdfRoundedRect(
      dx,
      dz,
      innerSidewalkCurbInnerW,
      innerSidewalkCurbInnerD,
      innerSidewalkCurbInnerR,
    );
    const outerRoadCurbDist = sdfRoundedRect(
      dx,
      dz,
      outerSidewalkCurbOuterW,
      outerSidewalkCurbOuterD,
      outerSidewalkCurbOuterR,
    );
    if (innerRoadCurbDist > -0.08 && outerRoadCurbDist < 0.08) return false;
    if (dx < stepHalfW + 0.14 && gz > cz + walkOuterCurbOuterD && gz < cz + innerSidewalkCurbInnerD) {
      for (let i = 0; i < stepCentersZ.length; i += 1) {
        if (Math.abs(gz - stepCentersZ[i]!) < stepHalfD + 0.11) return false;
      }
    }
    if (Math.abs(gx - pergolaX) < 2.12 && Math.abs(gz - pergolaZ) < 1.56) return false;
    const bucket = occGrid.get(occKey(Math.floor(gx / OCC_CELL), Math.floor(gz / OCC_CELL)));
    if (bucket) {
      for (let i = 0; i < bucket.length; i += 1) {
        const occ = bucket[i]!;
        const ddx = gx - occ.x;
        const ddz = gz - occ.z;
        if (ddx * ddx + ddz * ddz < occ.grassClearRSq) return false;
      }
    }
    return true;
  };

  const maxGrassTufts = 4200;
  const grassTransforms: InstanceTransform[] = [];
  let grassSeed = 1;
  const pushGrassTuft = (gx: number, gz: number, minScale = 0.72, maxScale = 1.28): boolean => {
    if (grassTransforms.length >= maxGrassTufts || !isGrassSpotClear(gx, gz)) return false;
    const s = minScale + seededRand(grassSeed++) * (maxScale - minScale);
    const rotY = seededRand(grassSeed++) * Math.PI * 2;
    grassTransforms.push({
      x: gx,
      y: groundY + sampleTerrainOffset(gx, gz) - 0.012,
      z: gz,
      sx: s * (0.9 + seededRand(grassSeed++) * 0.24),
      sy: s * (0.82 + seededRand(grassSeed++) * 0.42),
      sz: s * (0.9 + seededRand(grassSeed++) * 0.24),
      rotY,
    });
    return true;
  };

  const curbSamplePt = new THREE.Vector3();
  const scatterAlongCurb = (
    baseW: number,
    baseD: number,
    baseR: number,
    dir: 1 | -1,
    count: number,
    minDist: number,
    maxDist: number,
    minScale: number,
    maxScale: number,
  ) => {
    for (let i = 0; i < count; i += 1) {
      const t = (i + seededRand(grassSeed++) * 0.85) / count;
      const offset = minDist + Math.pow(seededRand(grassSeed++), 1.35) * (maxDist - minDist);
      const hw = baseW + dir * offset;
      const hd = baseD + dir * offset;
      const cr = Math.max(0.5, baseR + dir * offset);
      sampleRoundedLoopPoint(cx, cz, hw, hd, cr, t, curbSamplePt);
      if (pushGrassTuft(curbSamplePt.x, curbSamplePt.z, minScale, maxScale)) {
        pushGrassTuft(curbSamplePt.x + seededRand(grassSeed++) * 0.4 - 0.2,
          curbSamplePt.z + seededRand(grassSeed++) * 0.4 - 0.2, 0.98, 1.32);
      }
    }
  };

  scatterAlongCurb(walkOuterCurbOuterW, walkOuterCurbOuterD, walkOuterCurbOuterR, 1, 280, 0.09, 0.45, 0.68, 1.1);
  scatterAlongCurb(
    innerSidewalkCurbInnerW,
    innerSidewalkCurbInnerD,
    innerSidewalkCurbInnerR,
    -1,
    310,
    0.09,
    0.45,
    0.7,
    1.14,
  );
  scatterAlongCurb(
    outerSidewalkCurbOuterW,
    outerSidewalkCurbOuterD,
    outerSidewalkCurbOuterR,
    1,
    180,
    0.09,
    0.55,
    0.74,
    1.22,
  );

  for (const sz of stepCentersZ) {
    for (let k = 0; k < 7; k += 1) {
      const side = k % 2 === 0 ? 1 : -1;
      const gx = cx + side * (stepHalfW + 0.16 + seededRand(grassSeed++) * 0.34);
      const gz = sz + (seededRand(grassSeed++) - 0.5) * (stepHalfD * 2 + 0.22);
      pushGrassTuft(gx, gz, 0.65, 1.02);
    }
  }

  const allTrees = [
    ...oakShadowTransforms,
    ...oakNoShadowTransforms,
    ...pineShadowTransforms,
    ...pineNoShadowTransforms,
  ];
  for (const tr of allTrees) {
    for (let k = 0; k < 10; k += 1) {
      const a = (k / 10) * Math.PI * 2 + seededRand(grassSeed++) * 0.5;
      const dist = 0.46 + seededRand(grassSeed++) * 1.45;
      pushGrassTuft(tr.x + Math.cos(a) * dist, tr.z + Math.sin(a) * dist, 0.8, 1.34);
    }
  }
  for (const bt of [...bushTransforms, ...boulderTransforms]) {
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2 + seededRand(grassSeed++) * 0.6;
      const dist = 0.56 + seededRand(grassSeed++) * 0.72;
      pushGrassTuft(bt.x + Math.cos(a) * dist, bt.z + Math.sin(a) * dist, 0.75, 1.22);
    }
  }
  for (const pt of planterTransforms) {
    for (let k = 0; k < 10; k += 1) {
      const a = (k / 10) * Math.PI * 2 + seededRand(grassSeed++) * 0.4;
      const dist = 1.2 + seededRand(grassSeed++) * 0.85;
      pushGrassTuft(pt.x + Math.cos(a) * dist, pt.z + Math.sin(a) * dist, 0.72, 1.14);
    }
  }
  for (let k = 0; k < 30; k += 1) {
    const a = (k / 30) * Math.PI * 2 + seededRand(grassSeed++) * 0.22;
    const dist = 2.62 + seededRand(grassSeed++) * 1.15;
    pushGrassTuft(pondX + Math.cos(a) * dist, pondZ + Math.sin(a) * dist, 0.78, 1.26);
  }
  for (let k = 0; k < 26; k += 1) {
    const a = (k / 26) * Math.PI * 2 + seededRand(grassSeed++) * 0.25;
    const dist = 2.4 + seededRand(grassSeed++) * 1.1;
    pushGrassTuft(pergolaX + Math.cos(a) * dist, pergolaZ + Math.sin(a) * dist, 0.76, 1.22);
  }
  for (const lt of lampTransforms) {
    for (let k = 0; k < 14; k += 1) {
      const a = seededRand(grassSeed++) * Math.PI * 2;
      const dist = 0.38 + seededRand(grassSeed++) * 0.45;
      pushGrassTuft(lt.x + Math.cos(a) * dist, lt.z + Math.sin(a) * dist, 0.88, 1.27);
    }
  }
  for (const bt of benchTransforms) {
    for (let k = 0; k < 4; k += 1) {
      const a = seededRand(grassSeed++) * Math.PI * 2;
      const dist = 0.9 + seededRand(grassSeed++) * 0.45;
      pushGrassTuft(bt.x + Math.cos(a) * dist, bt.z + Math.sin(a) * dist, 0.68, 1.08);
    }
  }

  const innerBeltArea = Math.max(
    40,
    innerSidewalkCurbInnerW * 2 * (innerSidewalkCurbInnerD * 2) -
      walkOuterCurbOuterW * 2 * (walkOuterCurbOuterD * 2),
  );
  const targetInnerGridTufts = Math.max(320, maxGrassTufts - 500 - grassTransforms.length);
  const innerGridStep = Math.max(
    0.62,
    Math.min(1.12, Math.sqrt((innerBeltArea * 0.56) / targetInnerGridTufts)),
  );
  const innerMinX = cx - innerSidewalkCurbInnerW + 0.25;
  const innerMaxX = cx + innerSidewalkCurbInnerW - 0.25;
  const innerMinZ = cz - innerSidewalkCurbInnerD + 0.25;
  const innerMaxZ = cz + innerSidewalkCurbInnerD - 0.25;
  for (let gx0 = innerMinX; gx0 <= innerMaxX && grassTransforms.length < maxGrassTufts; gx0 += innerGridStep) {
    for (let gz0 = innerMinZ; gz0 <= innerMaxZ && grassTransforms.length < maxGrassTufts; gz0 += innerGridStep) {
      const gx = gx0 + (seededRand(grassSeed++) - 0.5) * innerGridStep * 0.92;
      const gz = gz0 + (seededRand(grassSeed++) - 0.5) * innerGridStep * 0.92;
      const drift =
        0.5 +
        0.28 * Math.sin(gx * 0.42 + gz * 0.31) +
        0.22 * Math.cos(gx * 0.23 - gz * 0.49);
      if (seededRand(grassSeed++) > 0.32 + drift * 0.62) continue;
      pushGrassTuft(gx, gz, 0.76, 1.32);
    }
  }

  for (let k = 0; k < 1200 && grassTransforms.length < maxGrassTufts; k += 1) {
    const t = seededRand(grassSeed++);
    const reach = 0.55 + Math.pow(seededRand(grassSeed++), 1.45) * 18.0;
    sampleRoundedLoopPoint(
      cx,
      cz,
      outerSidewalkCurbOuterW + reach,
      outerSidewalkCurbOuterD + reach,
      outerSidewalkCurbOuterR + reach,
      t,
      curbSamplePt,
    );
    const gx = curbSamplePt.x + (seededRand(grassSeed++) - 0.5) * 0.9;
    const gz = curbSamplePt.z + (seededRand(grassSeed++) - 0.5) * 0.9;
    pushGrassTuft(gx, gz, 0.78, 1.38);
  }

  const grassGeo = getGrassTuftGeometry();
  if (grassTransforms.length > 0) {
    const grassInst = new THREE.InstancedMesh(grassGeo, grassTuftMat, grassTransforms.length);
    grassInst.userData.sharedGeometry = true;
    grassInst.userData.sharedMaterial = true;
    grassInst.castShadow = false;
    grassInst.receiveShadow = true;
    grassInst.matrixAutoUpdate = false;
    const gTint = new THREE.Color();
    for (let i = 0; i < grassTransforms.length; i += 1) {
      const gt = grassTransforms[i]!;
      dummy.position.set(gt.x, gt.y, gt.z);
      dummy.rotation.set(0, gt.rotY, 0);
      dummy.scale.set(gt.sx, gt.sy, gt.sz);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);

      const warmth = seededRand(grassSeed++);
      const bright = 0.9 + seededRand(grassSeed++) * 0.22;
      gTint.setRGB(
        bright * (0.94 + warmth * 0.14),
        bright * (0.98 + warmth * 0.08),
        bright * (0.9 - warmth * 0.08),
      );
      grassInst.setColorAt(i, gTint);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    grassInst.computeBoundingSphere();
    root.add(grassInst);
  }

  const maxWildflowers = 220;
  const wildflowerTransforms: InstanceTransform[] = [];
  const pushWildflower = (fx: number, fz: number, minScale = 0.76, maxScale = 1.18) => {
    if (wildflowerTransforms.length >= maxWildflowers || !isGrassSpotClear(fx, fz)) return;
    const s = minScale + seededRand(grassSeed++) * (maxScale - minScale);
    wildflowerTransforms.push({
      x: fx,
      y: groundY + sampleTerrainOffset(fx, fz) - 0.008,
      z: fz,
      sx: s,
      sy: s * (0.88 + seededRand(grassSeed++) * 0.28),
      sz: s,
      rotY: seededRand(grassSeed++) * Math.PI * 2,
    });
  };

  for (const tr of allTrees) {
    for (let k = 0; k < 3; k += 1) {
      const a = seededRand(grassSeed++) * Math.PI * 2;
      const dist = 0.65 + seededRand(grassSeed++) * 1.35;
      pushWildflower(tr.x + Math.cos(a) * dist, tr.z + Math.sin(a) * dist);
    }
  }
  for (const bt of bushTransforms) {
    for (let k = 0; k < 2; k += 1) {
      const a = seededRand(grassSeed++) * Math.PI * 2;
      const dist = 0.62 + seededRand(grassSeed++) * 0.65;
      pushWildflower(bt.x + Math.cos(a) * dist, bt.z + Math.sin(a) * dist);
    }
  }
  for (const pt of planterTransforms) {
    for (let k = 0; k < 3; k += 1) {
      const a = seededRand(grassSeed++) * Math.PI * 2;
      const dist = 1.28 + seededRand(grassSeed++) * 0.72;
      pushWildflower(pt.x + Math.cos(a) * dist, pt.z + Math.sin(a) * dist);
    }
  }
  for (let k = 0; k < 12; k += 1) {
    const a = (k / 12) * Math.PI * 2 + seededRand(grassSeed++) * 0.35;
    const dist = 2.75 + seededRand(grassSeed++) * 1.05;
    pushWildflower(pondX + Math.cos(a) * dist, pondZ + Math.sin(a) * dist);
  }
  for (let k = 0; k < 8; k += 1) {
    const a = (k / 8) * Math.PI * 2 + seededRand(grassSeed++) * 0.4;
    const dist = 2.5 + seededRand(grassSeed++) * 0.95;
    pushWildflower(pergolaX + Math.cos(a) * dist, pergolaZ + Math.sin(a) * dist);
  }
  for (let k = 0; k < 140 && wildflowerTransforms.length < maxWildflowers; k += 1) {
    const nearWalk = k % 2 === 0;
    const t = seededRand(grassSeed++);
    const offset = 0.18 + seededRand(grassSeed++) * 0.85;
    if (nearWalk) {
      sampleRoundedLoopPoint(
        cx,
        cz,
        walkOuterCurbOuterW + offset,
        walkOuterCurbOuterD + offset,
        walkOuterCurbOuterR + offset,
        t,
        curbSamplePt,
      );
    } else {
      sampleRoundedLoopPoint(
        cx,
        cz,
        innerSidewalkCurbInnerW - offset,
        innerSidewalkCurbInnerD - offset,
        Math.max(0.5, innerSidewalkCurbInnerR - offset),
        t,
        curbSamplePt,
      );
    }
    pushWildflower(curbSamplePt.x, curbSamplePt.z, 0.72, 1.12);
  }

  const wildflowerGeo = getWildflowerSprigGeometry();
  if (wildflowerTransforms.length > 0) {
    const wildflowerInst = new THREE.InstancedMesh(
      wildflowerGeo,
      wildflowerMat,
      wildflowerTransforms.length,
    );
    wildflowerInst.userData.sharedGeometry = true;
    wildflowerInst.userData.sharedMaterial = true;
    wildflowerInst.castShadow = false;
    wildflowerInst.receiveShadow = false;
    wildflowerInst.matrixAutoUpdate = false;
    const fTint = new THREE.Color();
    for (let i = 0; i < wildflowerTransforms.length; i += 1) {
      const ft = wildflowerTransforms[i]!;
      dummy.position.set(ft.x, ft.y, ft.z);
      dummy.rotation.set(0, ft.rotY, 0);
      dummy.scale.set(ft.sx, ft.sy, ft.sz);
      dummy.updateMatrix();
      wildflowerInst.setMatrixAt(i, dummy.matrix);

      const pick = seededRand(grassSeed++);
      if (pick < 0.6) {
        fTint.setHex(0xffffff);
      } else if (pick < 0.82) {
        fTint.setHex(0xfff5d6);
      } else if (pick < 0.92) {
        fTint.setHex(0xfceaa2);
      } else {
        fTint.setHex(0xe8ecff);
      }
      wildflowerInst.setColorAt(i, fTint);
    }
    wildflowerInst.instanceMatrix.needsUpdate = true;
    if (wildflowerInst.instanceColor) wildflowerInst.instanceColor.needsUpdate = true;
    wildflowerInst.computeBoundingSphere();
    root.add(wildflowerInst);
  }

  const lampBulbMats: THREE.MeshStandardMaterial[] = [];
  const seenLampMats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (
        mat instanceof THREE.MeshStandardMaterial &&
        !seenLampMats.has(mat) &&
        (mat.name.toLowerCase().includes("lanternbulb") || mat.name.toLowerCase().includes("lanternglass"))
      ) {
        seenLampMats.add(mat);
        lampBulbMats.push(mat);
      }
    }
  });

  const lampLightSources: ExteriorLightSource[] = [];
  let poolInst: THREE.InstancedMesh | null = null;
  let haloPoints: THREE.Points | null = null;

  if (lampTransforms.length > 0) {
    poolInst = new THREE.InstancedMesh(simpleGeos.poolGeo, lampPoolMat, lampTransforms.length);
    poolInst.userData.sharedGeometry = true;
    poolInst.userData.sharedMaterial = true;
    poolInst.matrixAutoUpdate = false;
    poolInst.visible = false;

    const haloPositions = new Float32Array(lampTransforms.length * 3);
    const bulb = getModelPrototypeParts("exterior/lamp_post")?.find((part) =>
      part.materialNameLower.includes("lanternbulb"),
    );
    const center = new THREE.Vector3(0, 2.88, 0.56);
    if (bulb) {
      bulb.geo.computeBoundingBox();
      bulb.geo.boundingBox!.getCenter(center).applyMatrix4(bulb.localMatrix);
    }

    for (let i = 0; i < lampTransforms.length; i += 1) {
      const lt = lampTransforms[i]!;
      const sinY = Math.sin(lt.rotY);
      const cosY = Math.cos(lt.rotY);
      const bulbX = lt.x + cosY * center.x * lt.sx + sinY * center.z * lt.sz;
      const bulbZ = lt.z - sinY * center.x * lt.sx + cosY * center.z * lt.sz;
      const bulbY = lt.y + center.y * lt.sy;

      dummy.position.set(bulbX, lt.y + 0.012, bulbZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poolInst.setMatrixAt(i, dummy.matrix);

      haloPositions[i * 3] = bulbX;
      haloPositions[i * 3 + 1] = bulbY;
      haloPositions[i * 3 + 2] = bulbZ;

      const src: ExteriorLightSource = {
        x: bulbX,
        y: bulbY - 0.1,
        z: bulbZ,
        color: 0xffb44c,
        distance: 24,
        decay: 1.15,
        intensity: 0,
      };
      lampLightSources.push(src);
      lightSources.push(src);
    }
    poolInst.instanceMatrix.needsUpdate = true;
    poolInst.computeBoundingSphere();
    root.add(poolInst);

    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute("position", new THREE.BufferAttribute(haloPositions, 3));
    haloPoints = new THREE.Points(haloGeo, lampHaloMat);
    haloPoints.userData.sharedMaterial = true;
    haloPoints.visible = false;
    root.add(haloPoints);
  }

  const cloudShadowTex = getCloudShadowTexture();
  const cloudPlaneGeo = new THREE.PlaneGeometry(240, 240, 16, 16);
  cloudPlaneGeo.rotateX(-Math.PI / 2);
  const cloudPos = cloudPlaneGeo.attributes.position;
  if (cloudPos) {
    for (let i = 0; i < cloudPos.count; i += 1) {
      const vx = cloudPos.getX(i);
      const vz = cloudPos.getZ(i);
      cloudPos.setY(i, sampleTerrainOffset(cx + vx, cz + vz) + 0.2);
    }
    cloudPos.needsUpdate = true;
  }
  const cloudPlane = new THREE.Mesh(cloudPlaneGeo, cloudShadowMat);
  cloudPlane.userData.sharedMaterial = true;
  cloudPlane.position.set(cx, groundY, cz);
  cloudPlane.renderOrder = 2;
  root.add(cloudPlane);

  const carConfigs: Array<{
    color: number;
    lane: number;
    dir: 1 | -1;
    speed: number;
    start: number;
  }> = [
    { color: 0xef4444, lane: -1.35, dir: 1, speed: 6.2, start: 0.04 },
    { color: 0xf8fafc, lane: -1.35, dir: 1, speed: 5.5, start: 0.38 },
    { color: 0x3b82f6, lane: -1.35, dir: 1, speed: 6.8, start: 0.72 },
    { color: 0xf59e0b, lane: 1.35, dir: -1, speed: 5.9, start: 0.16 },
    { color: 0x10b981, lane: 1.35, dir: -1, speed: 6.4, start: 0.52 },
    { color: 0xa1a1aa, lane: 1.35, dir: -1, speed: 5.3, start: 0.86 },
  ];

  const cars: DrivingCar[] = [];
  for (const cfg of carConfigs) {
    const carModel = cloneModel("exterior/car", { cloneMaterials: true }) ?? createFallbackCar(cfg.color);
    tintNamedMaterial(carModel, "CarPaintMat", cfg.color);
    const wheels: THREE.Object3D[] = [];
    for (const wName of ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]) {
      const w = carModel.getObjectByName(wName);
      if (w) wheels.push(w);
    }
    const beam = new THREE.Mesh(simpleGeos.headlightGeo, headlightMat);
    beam.userData.sharedGeometry = true;
    beam.userData.sharedMaterial = true;
    beam.position.set(0, 0.09, 3.3);
    beam.visible = false;
    carModel.add(beam);
    const tailGlow = new THREE.Mesh(simpleGeos.taillightGeo, tailLightMat);
    tailGlow.userData.sharedGeometry = true;
    tailGlow.userData.sharedMaterial = true;
    tailGlow.position.set(0, 0.09, -1.65);
    tailGlow.visible = false;
    carModel.add(tailGlow);
    root.add(carModel);
    cars.push({
      group: carModel,
      wheels,
      beam,
      tailGlow,
      laneOffset: cfg.lane,
      direction: cfg.dir,
      speed: cfg.speed,
      progress: cfg.start,
    });
  }

  const fireflyCount = 112;
  const fireflyBase = new Float32Array(fireflyCount * 3);
  const fireflyPositions = new Float32Array(fireflyCount * 3);
  const moteColors = new Float32Array(fireflyCount * 3);
  for (let i = 0; i < fireflyCount; i += 1) {
    const angle = i * 2.4;
    const tree = i >= 16 && allTrees.length > 0 ? allTrees[i % allTrees.length] : undefined;
    const radius = 1.2 + (i % 7) * 0.48;
    const fx = (tree?.x ?? pondX) + Math.cos(angle) * radius;
    const fy = groundY + 0.9 + (i % 5) * 0.42;
    const fz = (tree?.z ?? pondZ) + Math.sin(angle) * radius;
    moteColors.set(i % 4 === 0 ? [0.18, 0.38, 1.8] : [2.4, 2, 1], i * 3);
    fireflyBase[i * 3] = fx;
    fireflyBase[i * 3 + 1] = fy;
    fireflyBase[i * 3 + 2] = fz;
    fireflyPositions[i * 3] = fx;
    fireflyPositions[i * 3 + 1] = fy;
    fireflyPositions[i * 3 + 2] = fz;
  }
  const fireflyGeo = new THREE.BufferGeometry();
  const fireflyAttr = new THREE.BufferAttribute(fireflyPositions, 3);
  fireflyAttr.setUsage(THREE.DynamicDrawUsage);
  fireflyGeo.setAttribute("position", fireflyAttr);
  fireflyGeo.setAttribute("color", new THREE.BufferAttribute(moteColors, 3));
  const fireflies = new THREE.Points(fireflyGeo, fireflyMat);
  fireflies.userData.sharedMaterial = true;
  fireflies.visible = false;
  root.add(fireflies);

  interface AnimatedButterfly {
    readonly anchorX: number;
    readonly anchorZ: number;
    readonly baseHeight: number;
    readonly radiusX: number;
    readonly radiusZ: number;
    readonly cosA: number;
    readonly sinA: number;
    readonly figurePhase: number;
    readonly speed: number;
    readonly bobFreq: number;
    readonly bobAmp: number;
    readonly flapFreq: number;
    readonly phase: number;
    readonly baseScale: number;
  }

  interface AnimatedBee {
    readonly anchorX: number;
    readonly anchorZ: number;
    readonly baseY: number;
    readonly radiusX: number;
    readonly radiusZ: number;
    readonly speed: number;
    readonly bobFreq: number;
    readonly phase: number;
    readonly wobblePhase: number;
    readonly baseScale: number;
  }

  const butterflyPalette: readonly number[] = [0xf59e0b, 0xfef08a, 0x7dd3fc, 0xfda4af];

  const butterflyCount = 14;
  const butterflyAnchors: Array<{ readonly x: number; readonly z: number }> = [
    { x: pondX + 0.6, z: pondZ - 0.8 },
    { x: pondX - 1.4, z: pondZ + 1.5 },
    { x: pergolaX + 0.8, z: pergolaZ + 0.9 },
    { x: pergolaX - 1.2, z: pergolaZ - 1.1 },
    ...planterTransforms.map((pt) => ({ x: pt.x, z: pt.z })),
  ];
  while (butterflyAnchors.length < butterflyCount) {
    const idx = butterflyAnchors.length - 8;
    const angle = (idx / 6) * Math.PI * 2 + 0.42;
    butterflyAnchors.push({
      x: cx + Math.cos(angle) * (innerRingHalfW + 1.1 + (idx % 2) * 1.4),
      z: cz + Math.sin(angle) * (innerRingHalfD + 1.1 + ((idx + 1) % 2) * 1.4),
    });
  }

  const bfThoraxInst = new THREE.InstancedMesh(
    getButterflyThoraxGeometry(),
    butterflyThoraxMat,
    butterflyCount,
  );
  bfThoraxInst.userData.sharedGeometry = true;
  bfThoraxInst.userData.sharedMaterial = true;
  bfThoraxInst.frustumCulled = false;

  const bfLeftWingInst = new THREE.InstancedMesh(
    getButterflyWingGeometry(-1),
    butterflyWingMat,
    butterflyCount,
  );
  bfLeftWingInst.userData.sharedGeometry = true;
  bfLeftWingInst.userData.sharedMaterial = true;
  bfLeftWingInst.frustumCulled = false;

  const bfRightWingInst = new THREE.InstancedMesh(
    getButterflyWingGeometry(1),
    butterflyWingMat,
    butterflyCount,
  );
  bfRightWingInst.userData.sharedGeometry = true;
  bfRightWingInst.userData.sharedMaterial = true;
  bfRightWingInst.frustumCulled = false;

  const bfColor = new THREE.Color();
  const butterflies: AnimatedButterfly[] = [];
  for (let i = 0; i < butterflyCount; i += 1) {
    const anchor = butterflyAnchors[i]!;
    bfColor.setHex(butterflyPalette[i % butterflyPalette.length]!);
    bfLeftWingInst.setColorAt(i, bfColor);
    bfRightWingInst.setColorAt(i, bfColor);
    const pathAngle = seededRand(913 + i * 7) * Math.PI * 2;
    butterflies.push({
      anchorX: anchor.x,
      anchorZ: anchor.z,
      baseHeight: 0.95 + seededRand(910 + i * 7) * 0.98,
      radiusX: 1.45 + seededRand(911 + i * 7) * 1.65,
      radiusZ: 0.95 + seededRand(912 + i * 7) * 1.15,
      cosA: Math.cos(pathAngle),
      sinA: Math.sin(pathAngle),
      figurePhase: (i % 3) * 0.42,
      speed: 0.32 + seededRand(914 + i * 7) * 0.22,
      bobFreq: 1.55 + seededRand(915 + i * 7) * 0.95,
      bobAmp: 0.14 + seededRand(916 + i * 7) * 0.08,
      flapFreq: 18 + seededRand(917 + i * 7) * 6,
      phase: seededRand(918 + i * 7) * Math.PI * 2,
      baseScale: 0.9 + seededRand(919 + i * 7) * 0.32,
    });
  }
  if (bfLeftWingInst.instanceColor) bfLeftWingInst.instanceColor.needsUpdate = true;
  if (bfRightWingInst.instanceColor) bfRightWingInst.instanceColor.needsUpdate = true;

  const butterflyGroup = new THREE.Group();
  butterflyGroup.visible = false;
  butterflyGroup.add(bfThoraxInst, bfLeftWingInst, bfRightWingInst);
  root.add(butterflyGroup);

  const beeCount = 18;
  const beeAnchors: Array<{ readonly x: number; readonly z: number; readonly heightOffset: number }> = [];
  for (const pt of planterTransforms) {
    beeAnchors.push({ x: pt.x - 0.35, z: pt.z + 0.08, heightOffset: 0.96 });
    beeAnchors.push({ x: pt.x + 0.35, z: pt.z - 0.08, heightOffset: 1.04 });
  }
  const bushBeeTarget = Math.min(6, bushTransforms.length);
  for (let b = 0; b < bushBeeTarget; b += 1) {
    const bt = bushTransforms[Math.floor((b * bushTransforms.length) / bushBeeTarget)]!;
    beeAnchors.push({ x: bt.x, z: bt.z, heightOffset: 0.92 + (b % 3) * 0.08 });
  }
  if (wildflowerTransforms.length > 0) {
    let wCursor = 0;
    while (beeAnchors.length < beeCount) {
      const wt = wildflowerTransforms[(wCursor * 17) % wildflowerTransforms.length]!;
      beeAnchors.push({ x: wt.x, z: wt.z, heightOffset: 0.76 + (wCursor % 3) * 0.08 });
      wCursor += 1;
    }
  } else {
    while (beeAnchors.length < beeCount) {
      const idx = beeAnchors.length;
      const a = (idx / beeCount) * Math.PI * 2;
      beeAnchors.push({
        x: cx + Math.cos(a) * (walkOuterHalfW + 1.8),
        z: cz + Math.sin(a) * (walkOuterHalfD + 1.8),
        heightOffset: 0.85,
      });
    }
  }

  const beeBodyInst = new THREE.InstancedMesh(getBeeBodyGeometry(), beeBodyMat, beeCount);
  beeBodyInst.userData.sharedGeometry = true;
  beeBodyInst.userData.sharedMaterial = true;
  beeBodyInst.frustumCulled = false;

  const beeLeftWingInst = new THREE.InstancedMesh(getBeeWingGeometry(-1), beeWingMat, beeCount);
  beeLeftWingInst.userData.sharedGeometry = true;
  beeLeftWingInst.userData.sharedMaterial = true;
  beeLeftWingInst.frustumCulled = false;

  const beeRightWingInst = new THREE.InstancedMesh(getBeeWingGeometry(1), beeWingMat, beeCount);
  beeRightWingInst.userData.sharedGeometry = true;
  beeRightWingInst.userData.sharedMaterial = true;
  beeRightWingInst.frustumCulled = false;

  const bees: AnimatedBee[] = [];
  for (let i = 0; i < beeCount; i += 1) {
    const anchor = beeAnchors[i]!;
    const radius = 0.25 + seededRand(1210 + i * 5) * 0.3;
    bees.push({
      anchorX: anchor.x,
      anchorZ: anchor.z,
      baseY: groundY + sampleTerrainOffset(anchor.x, anchor.z) + anchor.heightOffset,
      radiusX: radius,
      radiusZ: radius * (0.78 + seededRand(1211 + i * 5) * 0.42),
      speed: 1.55 + seededRand(1212 + i * 5) * 1.15,
      bobFreq: 3.1 + seededRand(1213 + i * 5) * 1.6,
      phase: seededRand(1214 + i * 5) * Math.PI * 2,
      wobblePhase: seededRand(1215 + i * 5) * Math.PI * 2,
      baseScale: 0.92 + seededRand(1216 + i * 5) * 0.26,
    });
  }

  const beeGroup = new THREE.Group();
  beeGroup.visible = false;
  beeGroup.add(beeBodyInst, beeLeftWingInst, beeRightWingInst);
  root.add(beeGroup);

  const freezeStatic = (obj: THREE.Object3D) => {
    obj.traverse((child) => {
      child.updateMatrix();
      child.matrixAutoUpdate = false;
    });
  };

  for (const child of root.children) {
    if (
      child === butterflyGroup ||
      child === beeGroup ||
      child === fireflies ||
      cars.some((c) => c.group === child) ||
      pondRipples.some((r) => r.mesh === child)
    ) {
      continue;
    }
    freezeStatic(child);
  }
  root.updateMatrixWorld(true);

  const straightWBase = Math.max(1, (centerHalfW - centerCornerR) * 2);
  const straightDBase = Math.max(1, (centerHalfD - centerCornerR) * 2);
  const perimBase = 2 * straightWBase + 2 * straightDBase + 2 * Math.PI * centerCornerR;
  const curPos = new THREE.Vector3();
  const aheadPos = new THREE.Vector3();

  const applyWeather = (night: number, rain: number, cloudCover: number, timeSec: number, booth?: BoothPosition) => {
    const clampedNight = Math.max(0, Math.min(1, night));
    const clampedRain = Math.max(0, Math.min(1, rain));
    const lampPower = 0.32 + 0.68 * clampedNight;

    extMats.rain.value = clampedRain;
    asphaltMat.roughness = 0.68 - clampedRain * 0.32;
    sidewalkMat.roughness = 0.64 - clampedRain * 0.32;
    pathMat.roughness = 0.62 - clampedRain * 0.3;
    curbMat.roughness = 0.9 - clampedRain * 0.42;
    lawnMat.roughness = 0.9 - clampedRain * 0.26;
    grassTuftMat.roughness = 0.88 - clampedRain * 0.22;

    cloudShadowTex.offset.set(timeSec * 0.009, timeSec * 0.005);
    const dayVisibility = Math.max(0, 1 - clampedNight * 1.6);
    cloudShadowMat.opacity = Math.min(0.24, cloudCover * 0.24 * dayVisibility);
    cloudPlane.visible = cloudShadowMat.opacity > 0.01;

    for (let i = 0; i < fountainWaterMats.length; i += 1) {
      fountainWaterMats[i]!.emissive.setHex(0x29bca9);
      fountainWaterMats[i]!.emissiveIntensity = 0.12 + clampedNight * 0.32;
    }
    pondLightSource.intensity = lampPower * 3.8;
    for (let i = 0; i < pondRipples.length; i += 1) {
      const r = pondRipples[i]!;
      const p = (timeSec * 0.34 + r.phase) % 1;
      const scale = 0.65 + p * 1.75;
      r.mesh.scale.setScalar(scale);
      r.mesh.updateMatrixWorld();
      r.mat.opacity = (1 - p) * (0.22 + clampedRain * 0.14);
    }

    for (let i = 0; i < pergolaBulbMats.length; i += 1) {
      pergolaBulbMats[i]!.emissiveIntensity = 0.22 + clampedNight * 3.8;
    }
    pergolaLightSource.intensity = lampPower * 5.8;

    const poolOp = lampPower * (0.36 + clampedRain * 0.04);
    lampPoolMat.opacity = poolOp;
    if (poolInst) poolInst.visible = poolOp > 0.005;

    const haloOp = lampPower * (0.68 + clampedRain * 0.07);
    lampHaloMat.opacity = haloOp;
    if (haloPoints) haloPoints.visible = haloOp > 0.005;

    const headOp = Math.max(0, (clampedNight - 0.18) * 0.19 + clampedRain * 0.06);
    const tailOp = Math.max(0, (clampedNight - 0.18) * 0.55 + clampedRain * 0.2);
    headlightMat.opacity = headOp;
    tailLightMat.opacity = tailOp;
    const showCarLights = headOp > 0.005 || tailOp > 0.005;
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i]!;
      car.beam.visible = showCarLights;
      car.tailGlow.visible = showCarLights;
    }

    const ffOpacity = (0.38 + clampedNight * 0.5) * (1 - clampedRain * 0.78);
    fireflyMat.opacity = ffOpacity;
    const showFireflies = ffOpacity > 0.02;
    fireflies.visible = showFireflies;
    if (showFireflies) {
      for (let i = 0; i < fireflyCount; i += 1) {
        const byBooth = booth && i < 5;
        const bx = byBooth ? booth.worldX + Math.cos(i * 2.4) * 1.35 : fireflyBase[i * 3]!;
        const by = fireflyBase[i * 3 + 1]!;
        const bz = byBooth ? booth.worldZ + 1.2 : fireflyBase[i * 3 + 2]!;
        fireflyPositions[i * 3] = bx + Math.sin(timeSec * 0.9 + i * 1.7) * 0.55;
        fireflyPositions[i * 3 + 1] = by + Math.sin(timeSec * 1.4 + i * 2.3) * 0.32;
        fireflyPositions[i * 3 + 2] = bz + Math.cos(timeSec * 0.85 + i * 1.3) * 0.55;
      }
      fireflyAttr.needsUpdate = true;
    }

    const dayVis = Math.max(0, 1 - clampedNight * 1.45) * (1 - clampedRain * 0.9);
    const showButterflies = dayVis > 0.05;
    butterflyGroup.visible = showButterflies;
    if (showButterflies) {
      const bfScaleFactor = smoothstep(0.05, 0.35, dayVis);
      for (let i = 0; i < butterflyCount; i += 1) {
        const bf = butterflies[i]!;
        const u = timeSec * bf.speed + bf.phase;
        const localX = Math.sin(u) * bf.radiusX;
        const localZ = Math.sin(u * 2 + bf.figurePhase) * bf.radiusZ;
        const dlx = Math.cos(u) * bf.radiusX * bf.speed;
        const dlz = Math.cos(u * 2 + bf.figurePhase) * 2 * bf.radiusZ * bf.speed;
        const wx = bf.anchorX + localX * bf.cosA - localZ * bf.sinA;
        const wz = bf.anchorZ + localX * bf.sinA + localZ * bf.cosA;
        const vx = dlx * bf.cosA - dlz * bf.sinA;
        const vz = dlx * bf.sinA + dlz * bf.cosA;
        const wy =
          groundY +
          sampleTerrainOffset(wx, wz) +
          bf.baseHeight +
          Math.sin(timeSec * bf.bobFreq + bf.phase) * bf.bobAmp;
        const s = bf.baseScale * bfScaleFactor;
        const rotY = Math.atan2(vx, vz);
        const rotX = -Math.cos(timeSec * bf.bobFreq + bf.phase) * 0.14;

        insectPos.set(wx, wy, wz);
        insectEuler.set(rotX, rotY, 0, "XYZ");
        insectQuat.setFromEuler(insectEuler);
        insectScl.set(s, s, s);
        insectMatBody.compose(insectPos, insectQuat, insectScl);
        bfThoraxInst.setMatrixAt(i, insectMatBody);

        const flap = Math.sin(timeSec * bf.flapFreq + bf.phase) * 0.85 + 0.18;
        insectMatLocal.makeRotationZ(flap);
        insectMatFinal.multiplyMatrices(insectMatBody, insectMatLocal);
        bfRightWingInst.setMatrixAt(i, insectMatFinal);

        insectMatLocal.makeRotationZ(-flap);
        insectMatFinal.multiplyMatrices(insectMatBody, insectMatLocal);
        bfLeftWingInst.setMatrixAt(i, insectMatFinal);
      }
      bfThoraxInst.instanceMatrix.needsUpdate = true;
      bfLeftWingInst.instanceMatrix.needsUpdate = true;
      bfRightWingInst.instanceMatrix.needsUpdate = true;
    }

    const showBees = dayVis > 0.08;
    beeGroup.visible = showBees;
    if (showBees) {
      const beeScaleFactor = smoothstep(0.08, 0.35, dayVis);
      for (let i = 0; i < beeCount; i += 1) {
        const bee = bees[i]!;
        const u = timeSec * bee.speed + bee.phase;
        const wx =
          bee.anchorX + Math.cos(u) * bee.radiusX + Math.sin(u * 2.1 + bee.wobblePhase) * 0.08;
        const wz =
          bee.anchorZ + Math.sin(u) * bee.radiusZ + Math.cos(u * 1.9 + bee.wobblePhase) * 0.08;
        const vx =
          -Math.sin(u) * bee.radiusX * bee.speed +
          Math.cos(u * 2.1 + bee.wobblePhase) * 0.168 * bee.speed;
        const vz =
          Math.cos(u) * bee.radiusZ * bee.speed -
          Math.sin(u * 1.9 + bee.wobblePhase) * 0.152 * bee.speed;
        const wy = bee.baseY + Math.sin(timeSec * bee.bobFreq + bee.phase) * 0.09;
        const s = bee.baseScale * beeScaleFactor;
        const rotY = Math.atan2(vx, vz);

        insectPos.set(wx, wy, wz);
        insectEuler.set(0, rotY, 0, "XYZ");
        insectQuat.setFromEuler(insectEuler);
        insectScl.set(s, s, s);
        insectMatBody.compose(insectPos, insectQuat, insectScl);
        beeBodyInst.setMatrixAt(i, insectMatBody);

        const buzz = Math.sin(timeSec * 42 + bee.phase) * 0.72 + 0.35;
        insectPos.set(0, 0.028, 0.006);
        insectScl.set(1, 1, 1);

        insectEuler.set(0, 0, buzz, "XYZ");
        insectQuat.setFromEuler(insectEuler);
        insectMatLocal.compose(insectPos, insectQuat, insectScl);
        insectMatFinal.multiplyMatrices(insectMatBody, insectMatLocal);
        beeRightWingInst.setMatrixAt(i, insectMatFinal);

        insectEuler.set(0, 0, -buzz, "XYZ");
        insectQuat.setFromEuler(insectEuler);
        insectMatLocal.compose(insectPos, insectQuat, insectScl);
        insectMatFinal.multiplyMatrices(insectMatBody, insectMatLocal);
        beeLeftWingInst.setMatrixAt(i, insectMatFinal);
      }
      beeBodyInst.instanceMatrix.needsUpdate = true;
      beeLeftWingInst.instanceMatrix.needsUpdate = true;
      beeRightWingInst.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < lampBulbMats.length; i += 1) {
      lampBulbMats[i]!.emissiveIntensity = 1.1 + clampedNight * 1.35;
    }
    const ptIntensity = lampPower * 8.5;
    for (let i = 0; i < lampLightSources.length; i += 1) {
      lampLightSources[i]!.intensity = ptIntensity;
    }
  };

  const isInsideRoundedRect = (
    dx: number,
    dz: number,
    halfW: number,
    halfD: number,
    cornerR: number,
  ): boolean => {
    const r = Math.min(cornerR, halfW, halfD);
    const qx = Math.max(0, Math.abs(dx) - (halfW - r));
    const qz = Math.max(0, Math.abs(dz) - (halfD - r));
    return qx * qx + qz * qz <= r * r;
  };

  const sampleGroundY = (worldX: number, worldZ: number): number => {
    if (
      skateparkRect &&
      worldX >= skateparkRect.minX - 0.5 &&
      worldX <= skateparkRect.maxX + 0.5 &&
      worldZ >= skateparkRect.minZ - 0.5 &&
      worldZ <= skateparkRect.maxZ + 0.5
    ) {
      return groundY + 0.08;
    }
    const dx = worldX - cx;
    const dz = worldZ - cz;
    const inWalkOuter = isInsideRoundedRect(dx, dz, walkOuterHalfW, walkOuterHalfD, walkOuterCornerR);
    const inWalkInner = isInsideRoundedRect(dx, dz, walkInnerHalfW, walkInnerHalfD, walkInnerCornerR);
    if (inWalkOuter && !inWalkInner) {
      return groundY + 0.09;
    }
    const inOuterSwOuter = isInsideRoundedRect(
      dx,
      dz,
      roadOuterHalfW + sidewalkW,
      roadOuterHalfD + sidewalkW,
      sidewalkOuterCornerR,
    );
    const inOuterSwInner = isInsideRoundedRect(dx, dz, roadOuterHalfW, roadOuterHalfD, roadOuterCornerR);
    if (inOuterSwOuter && !inOuterSwInner) {
      return groundY + 0.085;
    }
    const inInnerSwOuter = isInsideRoundedRect(dx, dz, roadInnerHalfW, roadInnerHalfD, roadInnerCornerR);
    const inInnerSwInner = isInsideRoundedRect(
      dx,
      dz,
      roadInnerHalfW - sidewalkW,
      roadInnerHalfD - sidewalkW,
      sidewalkInnerCornerR,
    );
    if (inInnerSwOuter && !inInnerSwInner) {
      return groundY + 0.085;
    }
    if (inOuterSwInner && !inInnerSwOuter) {
      return groundY + 0.045;
    }
    return groundY + sampleTerrainOffset(worldX, worldZ);
  };

  return {
    root,
    lightSources,
    walkInnerHalfW,
    walkInnerHalfD,
    centerX: cx,
    centerZ: cz,
    sampleGroundY,
    updateCars(dt: number, listenerX: number, listenerZ: number): number {
      let minDist = Infinity;
      const denom = Math.max(10, perimBase);
      for (let i = 0; i < cars.length; i += 1) {
        const car = cars[i]!;
        car.progress = (car.progress + (car.direction * car.speed * dt) / denom + 1) % 1;
        const hw = centerHalfW + car.laneOffset;
        const hd = centerHalfD + car.laneOffset;
        const cr = centerCornerR + car.laneOffset;
        sampleRoundedLoopPoint(cx, cz, hw, hd, cr, car.progress, curPos);
        sampleRoundedLoopPoint(
          cx,
          cz,
          hw,
          hd,
          cr,
          car.progress + car.direction * 0.0025,
          aheadPos,
        );
        car.group.position.set(curPos.x, groundY + 0.065, curPos.z);
        car.group.rotation.y = Math.atan2(aheadPos.x - curPos.x, aheadPos.z - curPos.z);
        const wRot = car.speed * dt * 2.4;
        for (let wi = 0; wi < car.wheels.length; wi += 1) {
          car.wheels[wi]!.rotation.x += wRot;
        }
        car.group.updateMatrixWorld();
        const d = Math.hypot(curPos.x - listenerX, curPos.z - listenerZ);
        if (d < minDist) minDist = d;
      }
      return minDist;
    },
    hasCarWithin(x: number, z: number, radius: number): boolean {
      const rSq = radius * radius;
      for (let i = 0; i < cars.length; i += 1) {
        const p = cars[i]!.group.position;
        const dx = p.x - x;
        const dz = p.z - z;
        if (dx * dx + dz * dz <= rSq) return true;
      }
      return false;
    },
    setWeather: applyWeather,
    setNightFactor(night: number): void {
      applyWeather(night, 0, 0.35, 0);
    },
    dispose() {
      disposeObjectSafe(root);
    },
  };
}
