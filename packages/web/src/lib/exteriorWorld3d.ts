import * as THREE from "three";
import {
  type InstanceTransform,
  buildInstancedGLB,
  cloneModel,
  disposeObjectSafe,
  getPbrTextureSet,
  tintNamedMaterial,
} from "./modelLoader.ts";

export interface BuiltExteriorWorld {
  readonly root: THREE.Group;
  updateCars(dt: number, listenerX: number, listenerZ: number): number;
  setWeather(night: number, rain: number, cloudCover: number, timeSec: number): void;
  setNightFactor(night: number): void;
  dispose(): void;
}

let cachedLampPoolTexture: THREE.CanvasTexture | null = null;
let cachedLampHaloTexture: THREE.CanvasTexture | null = null;
let cachedCloudShadowTexture: THREE.CanvasTexture | null = null;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function seededRand(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return s - Math.floor(s);
}

function getLampPoolTexture(): THREE.CanvasTexture {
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
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);

  const blobs: Array<[number, number, number, number]> = [
    [95, 110, 125, 0.28],
    [155, 130, 100, 0.22],
    [350, 90, 135, 0.26],
    [410, 145, 98, 0.22],
    [220, 310, 148, 0.3],
    [295, 345, 108, 0.24],
    [60, 410, 120, 0.25],
    [455, 420, 112, 0.24],
    [160, 460, 96, 0.2],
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

interface DrivingCar {
  readonly group: THREE.Group;
  readonly wheels: THREE.Object3D[];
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
  const arcLen = (Math.PI * 0.5) * r;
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
): THREE.BufferGeometry {
  const shape = createRoundedRectShape(outerHalfW, outerHalfD, outerR);
  shape.holes.push(createRoundedRectHole(innerHalfW, innerHalfD, innerR));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.022,
    bevelSegments: 2,
    curveSegments: 18,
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

function createGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const baseColor = new THREE.Color(0x314928);
  const midColor = new THREE.Color(0x52703a);
  const tipColor = new THREE.Color(0x7c9c56);

  const bladeConfigs: Array<{ angle: number; lean: number; height: number; width: number; offsetX: number; offsetZ: number }> = [
    { angle: 0.15, lean: 0.09, height: 0.34, width: 0.048, offsetX: 0.0, offsetZ: 0.0 },
    { angle: 1.42, lean: 0.11, height: 0.3, width: 0.044, offsetX: 0.04, offsetZ: -0.02 },
    { angle: 2.68, lean: 0.1, height: 0.28, width: 0.042, offsetX: -0.04, offsetZ: 0.03 },
    { angle: 3.95, lean: 0.08, height: 0.25, width: 0.038, offsetX: 0.02, offsetZ: 0.05 },
    { angle: 5.2, lean: 0.12, height: 0.32, width: 0.044, offsetX: -0.03, offsetZ: -0.04 },
  ];

  let vOffset = 0;
  for (const b of bladeConfigs) {
    const cos = Math.cos(b.angle);
    const sin = Math.sin(b.angle);
    const px = -sin;
    const pz = cos;
    const hw0 = b.width * 0.5;
    const hw1 = b.width * 0.3;

    const midLean = b.lean * 0.42;
    const midY = b.height * 0.52;

    const verts: Array<[number, number, number, THREE.Color]> = [
      [b.offsetX - px * hw0, 0, b.offsetZ - pz * hw0, baseColor],
      [b.offsetX + px * hw0, 0, b.offsetZ + pz * hw0, baseColor],
      [b.offsetX + cos * midLean - px * hw1, midY, b.offsetZ + sin * midLean - pz * hw1, midColor],
      [b.offsetX + cos * midLean + px * hw1, midY, b.offsetZ + sin * midLean + pz * hw1, midColor],
      [b.offsetX + cos * b.lean, b.height, b.offsetZ + sin * b.lean, tipColor],
    ];

    for (const [vx, vy, vz, col] of verts) {
      positions.push(vx, vy, vz);
      colors.push(col.r, col.g, col.b);
    }

    indices.push(
      vOffset,
      vOffset + 1,
      vOffset + 2,
      vOffset + 1,
      vOffset + 3,
      vOffset + 2,
      vOffset + 2,
      vOffset + 3,
      vOffset + 4,
    );
    vOffset += 5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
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
  const mainCanopy = new THREE.Mesh(new THREE.SphereGeometry(isPine ? 1.05 : 1.32, 14, 10), foliageMat);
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
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8b8e94, roughness: 0.82 });
  const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.5, 0.38, 32), stoneMat);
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
  const waterDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.32, 32), waterMat);
  waterDisc.position.y = 0.18;
  waterDisc.receiveShadow = true;
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.52, 0.78, 18), stoneMat);
  pedestal.position.y = 0.56;
  pedestal.castShadow = true;
  const upperBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.36, 0.22, 22), stoneMat);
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

export function buildExteriorWorld(
  totalW: number,
  totalD: number,
  anisotropy: number,
  centerX = totalW / 2,
  centerZ = totalD / 2,
): BuiltExteriorWorld {
  const root = new THREE.Group();
  const cx = centerX;
  const cz = centerZ;
  const groundY = -0.36;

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
    const hillMask = smoothstep(0, 38, distOut);
    const wave1 = Math.sin(worldX * 0.032 + 0.7) * Math.cos(worldZ * 0.029 - 0.4);
    const wave2 = Math.sin((worldX + worldZ) * 0.055) * 0.45;
    const wave3 = Math.cos(worldX * 0.018 - worldZ * 0.021) * 0.65;
    const rawH = Math.max(
      0,
      (wave1 * 0.5 + 0.5) * 1.45 + (wave2 * 0.5 + 0.5) * 0.65 + (wave3 * 0.5 + 0.5) * 0.5,
    );
    return Math.min(2.6, rawH) * hillMask;
  };

  const grassPbr = getPbrTextureSet("park_grass", anisotropy, false);
  const terrainSize = Math.max(460, Math.max(totalW, totalD) + 380);
  const lawnGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, 64, 64);
  lawnGeo.rotateX(-Math.PI / 2);
  const lawnPos = lawnGeo.attributes.position;
  const lawnUv = lawnGeo.attributes.uv;
  if (lawnPos && lawnUv) {
    for (let i = 0; i < lawnPos.count; i += 1) {
      const vx = lawnPos.getX(i);
      const vz = lawnPos.getZ(i);
      const wy = sampleTerrainOffset(cx + vx, cz + vz);
      lawnPos.setY(i, wy);
      lawnUv.setXY(i, (vx + terrainSize * 0.5) / 10, (vz + terrainSize * 0.5) / 10);
    }
    lawnPos.needsUpdate = true;
    lawnUv.needsUpdate = true;
    lawnGeo.computeVertexNormals();
  }

  const lawnMat = new THREE.MeshStandardMaterial({
    map: grassPbr.map,
    normalMap: grassPbr.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.92,
  });
  const meadowCenterUniform = { value: new THREE.Vector2(cx, cz) };
  lawnMat.customProgramCacheKey = () => "sculpted_meadow_v1";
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
        float meadowHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float meadowNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = meadowHash(i);
          float b = meadowHash(i + vec2(1.0, 0.0));
          float c = meadowHash(i + vec2(0.0, 1.0));
          float d = meadowHash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }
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
        vec3 mossyShade = vec3(0.76, 0.84, 0.72);
        vec3 sunlitOlive = vec3(1.09, 1.11, 0.93);
        vec3 warmEarth = vec3(0.95, 0.89, 0.78);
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
  const lawn = new THREE.Mesh(lawnGeo, lawnMat);
  lawn.position.set(cx, groundY, cz);
  lawn.receiveShadow = true;
  root.add(lawn);

  const asphaltPbr = getPbrTextureSet("asphalt", anisotropy, true);
  const stonePbr = getPbrTextureSet("stone_paver", anisotropy, false);

  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: stonePbr.map,
    normalMap: stonePbr.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    color: 0xd8dce2,
    roughness: 0.86,
    metalness: 0.04,
  });
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltPbr.map,
    normalMap: asphaltPbr.normalMap,
    roughnessMap: asphaltPbr.roughnessMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    color: 0xc8cdd6,
    roughness: 0.88,
    metalness: 0.06,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xc2c6ce,
    roughness: 0.86,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const innerSidewalkGeo = createRoundedRingGeometry(
    roadInnerHalfW - sidewalkW,
    roadInnerHalfD - sidewalkW,
    sidewalkInnerCornerR,
    roadInnerHalfW,
    roadInnerHalfD,
    roadInnerCornerR,
    0.085,
    3.2,
  );
  const innerSidewalk = new THREE.Mesh(innerSidewalkGeo, sidewalkMat);
  innerSidewalk.userData.sharedMaterial = true;
  innerSidewalk.position.set(cx, groundY, cz);
  innerSidewalk.receiveShadow = true;
  innerSidewalk.castShadow = true;

  const roadGeo = createRoundedRingGeometry(
    roadInnerHalfW,
    roadInnerHalfD,
    roadInnerCornerR,
    roadOuterHalfW,
    roadOuterHalfD,
    roadOuterCornerR,
    0.045,
    4.8,
  );
  const roadMesh = new THREE.Mesh(roadGeo, asphaltMat);
  roadMesh.position.set(cx, groundY, cz);
  roadMesh.receiveShadow = true;

  const outerSidewalkGeo = createRoundedRingGeometry(
    roadOuterHalfW,
    roadOuterHalfD,
    roadOuterCornerR,
    roadOuterHalfW + sidewalkW,
    roadOuterHalfD + sidewalkW,
    sidewalkOuterCornerR,
    0.085,
    3.2,
  );
  const outerSidewalk = new THREE.Mesh(outerSidewalkGeo, sidewalkMat);
  outerSidewalk.userData.sharedMaterial = true;
  outerSidewalk.position.set(cx, groundY, cz);
  outerSidewalk.receiveShadow = true;
  outerSidewalk.castShadow = true;

  root.add(innerSidewalk, roadMesh, outerSidewalk);

  const dashLen = 1.3;
  const dashHalfLen = dashLen * 0.5;
  const cornerClearance = 3.2;
  const crosswalkHalfSpan = 1.9;
  const crosswalkClearance = 2.4;
  const straightHalfX = Math.max(0, centerHalfW - centerCornerR - cornerClearance - dashHalfLen);
  const straightHalfZ = Math.max(0, centerHalfD - centerCornerR - cornerClearance - dashHalfLen);

  const dashPositions: Array<[number, number, number]> = [];
  if (straightHalfX > 0.5) {
    const step = 3.1;
    const countX = Math.max(1, Math.floor((straightHalfX * 2) / step) + 1);
    const startX = -((countX - 1) * step) * 0.5;
    for (let i = 0; i < countX; i += 1) {
      const ox = startX + i * step;
      if (Math.abs(ox) > straightHalfX) continue;
      dashPositions.push([cx + ox, cz - centerHalfD, 0]);
      if (Math.abs(ox) >= crosswalkHalfSpan + crosswalkClearance + dashHalfLen) {
        dashPositions.push([cx + ox, cz + centerHalfD, 0]);
      }
    }
  }
  if (straightHalfZ > 0.5) {
    const step = 3.1;
    const countZ = Math.max(1, Math.floor((straightHalfZ * 2) / step) + 1);
    const startZ = -((countZ - 1) * step) * 0.5;
    for (let i = 0; i < countZ; i += 1) {
      const oz = startZ + i * step;
      if (Math.abs(oz) > straightHalfZ) continue;
      dashPositions.push([cx - centerHalfW, cz + oz, Math.PI / 2]);
      dashPositions.push([cx + centerHalfW, cz + oz, Math.PI / 2]);
    }
  }

  if (dashPositions.length > 0) {
    const dashGeo = new THREE.PlaneGeometry(dashLen, 0.13);
    dashGeo.rotateX(-Math.PI / 2);
    const dashInst = new THREE.InstancedMesh(dashGeo, stripeMat, dashPositions.length);
    dashInst.userData.sharedMaterial = true;
    dashInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < dashPositions.length; i += 1) {
      const [dx, dz, rot] = dashPositions[i]!;
      dummy.position.set(dx, groundY + 0.068, dz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      dashInst.setMatrixAt(i, dummy.matrix);
    }
    dashInst.instanceMatrix.needsUpdate = true;
    root.add(dashInst);
  }

  const zebraGeo = new THREE.PlaneGeometry(0.38, 3.3);
  zebraGeo.rotateX(-Math.PI / 2);
  const zebraInst = new THREE.InstancedMesh(zebraGeo, stripeMat, 5);
  zebraInst.userData.sharedMaterial = true;
  zebraInst.receiveShadow = true;
  const zebraDummy = new THREE.Object3D();
  for (let s = -2; s <= 2; s += 1) {
    zebraDummy.position.set(cx + s * 0.82, groundY + 0.069, cz + centerHalfD);
    zebraDummy.rotation.set(0, 0, 0);
    zebraDummy.scale.set(1, 1, 1);
    zebraDummy.updateMatrix();
    zebraInst.setMatrixAt(s + 2, zebraDummy.matrix);
  }
  zebraInst.instanceMatrix.needsUpdate = true;
  root.add(zebraInst);

  const pathMat = new THREE.MeshStandardMaterial({
    map: stonePbr.map,
    normalMap: stonePbr.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    color: 0xe2ddd4,
    roughness: 0.86,
    metalness: 0.03,
  });
  const walkInnerHalfW = totalW / 2 + 1.45;
  const walkInnerHalfD = totalD / 2 + 1.45;
  const walkW = 1.5;
  const walkOuterHalfW = walkInnerHalfW + walkW;
  const walkOuterHalfD = walkInnerHalfD + walkW;
  const walkGeo = createRoundedRingGeometry(
    walkInnerHalfW,
    walkInnerHalfD,
    1.15,
    walkOuterHalfW,
    walkOuterHalfD,
    2.65,
    0.05,
    2.8,
  );
  const walkMesh = new THREE.Mesh(walkGeo, pathMat);
  walkMesh.userData.sharedMaterial = true;
  walkMesh.position.set(cx, groundY, cz);
  walkMesh.receiveShadow = true;
  root.add(walkMesh);

  const stepGeo = new THREE.BoxGeometry(1.24, 0.055, 0.7);
  const stepUv = stepGeo.attributes.uv;
  const stepPos = stepGeo.attributes.position;
  if (stepUv && stepPos) {
    for (let i = 0; i < stepPos.count; i += 1) {
      stepUv.setXY(i, (stepPos.getX(i) + 0.62) / 1.8, (stepPos.getZ(i) + 0.35) / 1.8);
    }
    stepUv.needsUpdate = true;
  }
  const southGapStart = cz + walkOuterHalfD + 0.42;
  const southGapEnd = cz + roadInnerHalfD - sidewalkW - 0.36;
  const stepCount = Math.max(2, Math.round((southGapEnd - southGapStart) / 0.88));
  for (let i = 0; i < stepCount; i += 1) {
    const frac = stepCount === 1 ? 0.5 : i / (stepCount - 1);
    const step = new THREE.Mesh(stepGeo, pathMat);
    step.userData.sharedGeometry = true;
    step.userData.sharedMaterial = true;
    step.position.set(cx, groundY + 0.028, southGapStart + frac * (southGapEnd - southGapStart));
    step.receiveShadow = true;
    root.add(step);
  }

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

  const pondLight = new THREE.PointLight(0xffdfa8, 0, 10, 1.45);
  pondLight.position.set(pondX, groundY + 0.65, pondZ);
  root.add(pondLight);

  const pondRipples: Array<{ readonly mesh: THREE.Mesh; readonly mat: THREE.MeshBasicMaterial; phase: number }> = [];
  const rippleGeo = new THREE.RingGeometry(0.32, 0.355, 32);
  rippleGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 2; i += 1) {
    const rMat = new THREE.MeshBasicMaterial({
      color: 0xd8f0ff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rMesh = new THREE.Mesh(rippleGeo, rMat);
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
  const pergolaLight = new THREE.PointLight(0xffcb80, 0, 14, 1.35);
  pergolaLight.position.set(pergolaX, groundY + 2.45, pergolaZ);
  root.add(pergolaLight);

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
  const benchTransforms: InstanceTransform[] = [];
  const lampTransforms: InstanceTransform[] = [];

  interface OccupiedFootprint {
    readonly x: number;
    readonly z: number;
    readonly r: number;
  }

  const occupiedFootprints: OccupiedFootprint[] = [
    { x: pondX, z: pondZ, r: 2.95 },
    { x: pergolaX, z: pergolaZ, r: 3.05 },
    ...planterTransforms.map((pt) => ({ x: pt.x, z: pt.z, r: 1.65 })),
  ];

  const PROP_RADIUS: Record<
    "exterior/tree_oak" | "exterior/tree_pine" | "exterior/bush" | "exterior/bench" | "exterior/lamp_post",
    number
  > = {
    "exterior/tree_oak": 1.65,
    "exterior/tree_pine": 1.45,
    "exterior/bush": 0.95,
    "exterior/bench": 1.35,
    "exterior/lamp_post": 0.72,
  };

  const isPropPlacementClear = (x: number, z: number, radius: number, allowOnWalkwayEdge = false): boolean => {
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

    for (const occ of occupiedFootprints) {
      if (Math.hypot(x - occ.x, z - occ.z) < radius + occ.r + 0.3) {
        return false;
      }
    }
    return true;
  };

  const placeProp = (
    key: "exterior/tree_oak" | "exterior/tree_pine" | "exterior/bush" | "exterior/bench" | "exterior/lamp_post",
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
    occupiedFootprints.push({ x, z, r: radius });
    const y = groundY + sampleTerrainOffset(x, z);
    const tr: InstanceTransform = { x, y, z, sx: scale, sy: scale, sz: scale, rotY };
    if (key === "exterior/tree_oak") {
      (castShadow ? oakShadowTransforms : oakNoShadowTransforms).push(tr);
    } else if (key === "exterior/tree_pine") {
      (castShadow ? pineShadowTransforms : pineNoShadowTransforms).push(tr);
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
      placeProp(isPine ? "exterior/tree_pine" : "exterior/tree_oak", x, z, scale, treeIdx * 1.1, true);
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
        placeProp("exterior/bush", x + 3.0, z - side * 0.25, 0.86 + (treeIdx % 3) * 0.1, treeIdx, true);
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
      placeProp(isPine ? "exterior/tree_pine" : "exterior/tree_oak", x, z, scale, treeIdx * 1.3, true);
      if (treeIdx % 2 === 0) {
        placeProp("exterior/bush", x, z + 3.0, 0.88, treeIdx * 0.7, true);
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

  const outerHalfW = roadOuterHalfW + 4.4;
  const outerHalfD = roadOuterHalfD + 4.4;
  for (let i = 0; i < 28; i += 1) {
    const a = (i / 28) * Math.PI * 2;
    const tx = cx + Math.cos(a) * (outerHalfW + 3.4 + (i % 4) * 3.8);
    const tz = cz + Math.sin(a) * (outerHalfD + 3.4 + ((i + 1) % 4) * 3.8);
    const isPine = i % 2 === 0;
    placeProp(
      isPine ? "exterior/tree_pine" : "exterior/tree_oak",
      tx,
      tz,
      0.95 + (i % 4) * 0.14,
      i * 0.9,
      i < 20,
    );
  }

  const addBatchOrFallback = (
    key: "exterior/tree_oak" | "exterior/tree_pine" | "exterior/bush" | "exterior/bench" | "exterior/lamp_post",
    list: readonly InstanceTransform[],
    castShadow: boolean,
  ) => {
    if (list.length === 0) return;
    const batched = buildInstancedGLB(key, list, { castShadow, receiveShadow: true });
    if (batched) {
      root.add(batched);
      return;
    }
    if (key === "exterior/tree_oak" || key === "exterior/tree_pine") {
      for (const tr of list) {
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
  addBatchOrFallback("exterior/bush", bushTransforms, true);
  addBatchOrFallback("exterior/bench", benchTransforms, true);
  addBatchOrFallback("exterior/lamp_post", lampTransforms, true);

  const isGrassSpotClear = (gx: number, gz: number): boolean => {
    const dx = Math.abs(gx - cx);
    const dz = Math.abs(gz - cz);
    if (dx < walkOuterHalfW + 0.35 && dz < walkOuterHalfD + 0.35) return false;
    if (dx < 1.3 && gz > cz + walkOuterHalfD && gz < cz + roadInnerHalfD) return false;
    for (const occ of occupiedFootprints) {
      if (Math.hypot(gx - occ.x, gz - occ.z) < occ.r * 0.72) return false;
    }
    const inRoadOuter = dx < roadOuterHalfW + sidewalkW + 0.35 && dz < roadOuterHalfD + sidewalkW + 0.35;
    const inRoadInner = dx < roadInnerHalfW - sidewalkW - 0.35 && dz < roadInnerHalfD - sidewalkW - 0.35;
    if (inRoadOuter && !inRoadInner) return false;
    return true;
  };

  const grassTransforms: InstanceTransform[] = [];
  let grassSeed = 1;
  const pushGrassTuft = (gx: number, gz: number, minScale = 0.72, maxScale = 1.28) => {
    if (grassTransforms.length >= 560 || !isGrassSpotClear(gx, gz)) return;
    const s = minScale + seededRand(grassSeed++) * (maxScale - minScale);
    const rotY = seededRand(grassSeed++) * Math.PI * 2;
    grassTransforms.push({
      x: gx,
      y: groundY + sampleTerrainOffset(gx, gz) - 0.01,
      z: gz,
      sx: s,
      sy: s * (0.85 + seededRand(grassSeed++) * 0.35),
      sz: s,
      rotY,
    });
  };

  const allTrees = [
    ...oakShadowTransforms,
    ...oakNoShadowTransforms,
    ...pineShadowTransforms,
    ...pineNoShadowTransforms,
  ];
  for (const tr of allTrees) {
    for (let k = 0; k < 5; k += 1) {
      const a = seededRand(grassSeed++) * Math.PI * 2;
      const dist = 0.55 + seededRand(grassSeed++) * 1.45;
      pushGrassTuft(tr.x + Math.cos(a) * dist, tr.z + Math.sin(a) * dist, 0.78, 1.32);
    }
  }
  for (const pt of planterTransforms) {
    for (let k = 0; k < 5; k += 1) {
      const a = seededRand(grassSeed++) * Math.PI * 2;
      const dist = 1.2 + seededRand(grassSeed++) * 0.9;
      pushGrassTuft(pt.x + Math.cos(a) * dist, pt.z + Math.sin(a) * dist, 0.7, 1.12);
    }
  }
  for (let k = 0; k < 18; k += 1) {
    const a = (k / 18) * Math.PI * 2 + seededRand(grassSeed++) * 0.25;
    const dist = 2.95 + seededRand(grassSeed++) * 1.1;
    pushGrassTuft(pondX + Math.cos(a) * dist, pondZ + Math.sin(a) * dist, 0.75, 1.2);
  }
  for (let k = 0; k < 260 && grassTransforms.length < 550; k += 1) {
    const a = seededRand(grassSeed++) * Math.PI * 2;
    const outerSide = k % 3 !== 0;
    const radW = outerSide
      ? roadOuterHalfW + sidewalkW + 1.0 + seededRand(grassSeed++) * 18.0
      : totalW / 2 + 1.8 + seededRand(grassSeed++) * (roadMargin - sidewalkW - 2.4);
    const radD = outerSide
      ? roadOuterHalfD + sidewalkW + 1.0 + seededRand(grassSeed++) * 18.0
      : totalD / 2 + 1.8 + seededRand(grassSeed++) * (roadMargin - sidewalkW - 2.4);
    pushGrassTuft(cx + Math.cos(a) * radW, cz + Math.sin(a) * radD, 0.72, 1.35);
  }

  const grassGeo = createGrassTuftGeometry();
  const grassTuftMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  if (grassTransforms.length > 0) {
    const grassInst = new THREE.InstancedMesh(grassGeo, grassTuftMat, grassTransforms.length);
    grassInst.userData.sharedGeometry = true;
    grassInst.userData.sharedMaterial = true;
    grassInst.castShadow = false;
    grassInst.receiveShadow = true;
    grassInst.matrixAutoUpdate = false;
    const gDummy = new THREE.Object3D();
    for (let i = 0; i < grassTransforms.length; i += 1) {
      const gt = grassTransforms[i]!;
      gDummy.position.set(gt.x, gt.y, gt.z);
      gDummy.rotation.set(0, gt.rotY, 0);
      gDummy.scale.set(gt.sx, gt.sy, gt.sz);
      gDummy.updateMatrix();
      grassInst.setMatrixAt(i, gDummy.matrix);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    grassInst.computeBoundingSphere();
    root.add(grassInst);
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

  const lampPoolMat = new THREE.MeshBasicMaterial({
    map: getLampPoolTexture(),
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lampHaloMat = new THREE.SpriteMaterial({
    map: getLampHaloTexture(),
    color: 0xffdea8,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lampPointLights: THREE.PointLight[] = [];
  if (lampTransforms.length > 0) {
    const poolGeo = new THREE.PlaneGeometry(8.4, 8.4);
    poolGeo.rotateX(-Math.PI / 2);
    const poolInst = new THREE.InstancedMesh(poolGeo, lampPoolMat, lampTransforms.length);
    poolInst.userData.sharedMaterial = true;
    poolInst.matrixAutoUpdate = false;
    const poolDummy = new THREE.Object3D();
    const lightStep = Math.max(1, Math.ceil(lampTransforms.length / 6));
    for (let i = 0; i < lampTransforms.length; i += 1) {
      const lt = lampTransforms[i]!;
      poolDummy.position.set(lt.x, lt.y + 0.115, lt.z);
      poolDummy.rotation.set(0, 0, 0);
      poolDummy.scale.set(1, 1, 1);
      poolDummy.updateMatrix();
      poolInst.setMatrixAt(i, poolDummy.matrix);

      const halo = new THREE.Sprite(lampHaloMat);
      halo.userData.sharedMaterial = true;
      halo.position.set(lt.x, lt.y + 2.85, lt.z);
      halo.scale.set(0.95, 0.95, 1);
      root.add(halo);

      if (i % lightStep === 0 && lampPointLights.length < 6) {
        const pt = new THREE.PointLight(0xffd296, 0, 24, 1.15);
        pt.position.set(lt.x, lt.y + 2.85, lt.z);
        root.add(pt);
        lampPointLights.push(pt);
      }
    }
    poolInst.instanceMatrix.needsUpdate = true;
    root.add(poolInst);
  }

  const cloudShadowTex = getCloudShadowTexture();
  const cloudShadowMat = new THREE.MeshBasicMaterial({
    map: cloudShadowTex,
    transparent: true,
    opacity: 0.18,
    blending: THREE.MultiplyBlending,
    premultipliedAlpha: true,
    depthWrite: false,
  });
  const cloudPlaneGeo = new THREE.PlaneGeometry(240, 240, 32, 32);
  cloudPlaneGeo.rotateX(-Math.PI / 2);
  const cloudPos = cloudPlaneGeo.attributes.position;
  if (cloudPos) {
    for (let i = 0; i < cloudPos.count; i += 1) {
      const vx = cloudPos.getX(i);
      const vz = cloudPos.getZ(i);
      cloudPos.setY(i, sampleTerrainOffset(cx + vx, cz + vz) + 0.12);
    }
    cloudPos.needsUpdate = true;
  }
  const cloudPlane = new THREE.Mesh(cloudPlaneGeo, cloudShadowMat);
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

  const headlightMat = new THREE.MeshBasicMaterial({
    map: getLampPoolTexture(),
    color: 0xfff3cc,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tailLightMat = new THREE.MeshBasicMaterial({
    map: getLampPoolTexture(),
    color: 0xff3b30,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const cars: DrivingCar[] = [];
  for (const cfg of carConfigs) {
    const carModel = cloneModel("exterior/car", { cloneMaterials: true }) ?? createFallbackCar(cfg.color);
    tintNamedMaterial(carModel, "CarPaintMat", cfg.color);
    const wheels: THREE.Object3D[] = [];
    for (const wName of ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]) {
      const w = carModel.getObjectByName(wName);
      if (w) wheels.push(w);
    }
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.8), headlightMat);
    beam.userData.sharedMaterial = true;
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0, 0.09, 3.3);
    carModel.add(beam);
    const tailGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.85), tailLightMat);
    tailGlow.userData.sharedMaterial = true;
    tailGlow.rotation.x = -Math.PI / 2;
    tailGlow.position.set(0, 0.09, -1.65);
    carModel.add(tailGlow);
    root.add(carModel);
    cars.push({
      group: carModel,
      wheels,
      laneOffset: cfg.lane,
      direction: cfg.dir,
      speed: cfg.speed,
      progress: cfg.start,
    });
  }

  const fireflyCount = 56;
  const fireflyBase = new Float32Array(fireflyCount * 3);
  const fireflyPositions = new Float32Array(fireflyCount * 3);
  for (let i = 0; i < fireflyCount; i += 1) {
    const angle = (i / fireflyCount) * Math.PI * 2 + (i % 5) * 0.37;
    const radW = innerRingHalfW + 1.2 + (i % 4) * 2.4;
    const radD = innerRingHalfD + 1.2 + ((i + 2) % 4) * 2.4;
    const fx = cx + Math.cos(angle) * radW;
    const fy = groundY + 0.9 + (i % 5) * 0.48;
    const fz = cz + Math.sin(angle) * radD;
    fireflyBase[i * 3] = fx;
    fireflyBase[i * 3 + 1] = fy;
    fireflyBase[i * 3 + 2] = fz;
    fireflyPositions[i * 3] = fx;
    fireflyPositions[i * 3 + 1] = fy;
    fireflyPositions[i * 3 + 2] = fz;
  }
  const fireflyGeo = new THREE.BufferGeometry();
  const fireflyAttr = new THREE.BufferAttribute(fireflyPositions, 3);
  fireflyGeo.setAttribute("position", fireflyAttr);
  const fireflyMat = new THREE.PointsMaterial({
    color: 0xfef08a,
    size: 0.24,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const fireflies = new THREE.Points(fireflyGeo, fireflyMat);
  root.add(fireflies);

  const straightWBase = Math.max(1, (centerHalfW - centerCornerR) * 2);
  const straightDBase = Math.max(1, (centerHalfD - centerCornerR) * 2);
  const perimBase = 2 * straightWBase + 2 * straightDBase + 2 * Math.PI * centerCornerR;
  const curPos = new THREE.Vector3();
  const aheadPos = new THREE.Vector3();

  const applyWeather = (night: number, rain: number, cloudCover: number, timeSec: number) => {
    const clampedNight = Math.max(0, Math.min(1, night));
    const clampedRain = Math.max(0, Math.min(1, rain));
    const nightSq = clampedNight * clampedNight;

    asphaltMat.roughness = 0.88 - clampedRain * 0.66;
    asphaltMat.metalness = 0.06 + clampedRain * 0.34;
    sidewalkMat.roughness = 0.86 - clampedRain * 0.52;
    sidewalkMat.metalness = 0.04 + clampedRain * 0.2;
    pathMat.roughness = 0.86 - clampedRain * 0.48;
    lawnMat.roughness = 0.92 - clampedRain * 0.28;

    cloudShadowTex.offset.set(timeSec * 0.009, timeSec * 0.005);
    const dayVisibility = Math.max(0, 1 - clampedNight * 1.6);
    cloudShadowMat.opacity = Math.min(0.24, cloudCover * 0.24 * dayVisibility);
    cloudPlane.visible = cloudShadowMat.opacity > 0.01;

    for (const mat of fountainWaterMats) {
      mat.emissiveIntensity = 0.08 + clampedNight * 0.36;
    }
    pondLight.intensity = nightSq * 3.8;
    for (const r of pondRipples) {
      const p = (timeSec * 0.34 + r.phase) % 1;
      const scale = 0.65 + p * 1.75;
      r.mesh.scale.setScalar(scale);
      r.mat.opacity = (1 - p) * (0.22 + clampedRain * 0.14);
    }

    for (const mat of pergolaBulbMats) {
      mat.emissiveIntensity = 0.22 + clampedNight * 3.8;
    }
    pergolaLight.intensity = nightSq * 5.8;

    lampPoolMat.opacity = Math.min(0.48, nightSq * 0.44 + clampedRain * nightSq * 0.04);
    lampHaloMat.opacity = Math.min(0.75, nightSq * 0.68 + clampedRain * nightSq * 0.07);
    headlightMat.opacity = Math.max(0, (clampedNight - 0.18) * 0.65 + clampedRain * 0.22);
    tailLightMat.opacity = Math.max(0, (clampedNight - 0.18) * 0.55 + clampedRain * 0.2);

    const ffOpacity = Math.max(0, (clampedNight - 0.42) * 1.4) * (1 - clampedRain * 0.85);
    fireflyMat.opacity = ffOpacity;
    if (ffOpacity > 0.02) {
      for (let i = 0; i < fireflyCount; i += 1) {
        const bx = fireflyBase[i * 3]!;
        const by = fireflyBase[i * 3 + 1]!;
        const bz = fireflyBase[i * 3 + 2]!;
        fireflyPositions[i * 3] = bx + Math.sin(timeSec * 0.9 + i * 1.7) * 0.55;
        fireflyPositions[i * 3 + 1] = by + Math.sin(timeSec * 1.4 + i * 2.3) * 0.32;
        fireflyPositions[i * 3 + 2] = bz + Math.cos(timeSec * 0.85 + i * 1.3) * 0.55;
      }
      fireflyAttr.needsUpdate = true;
    }

    for (const mat of lampBulbMats) {
      mat.emissiveIntensity = 0.2 + clampedNight * 1.35;
    }
    const ptIntensity = nightSq * 8.5;
    for (const pt of lampPointLights) {
      pt.intensity = ptIntensity;
    }
  };

  return {
    root,
    updateCars(dt: number, listenerX: number, listenerZ: number): number {
      let minDist = Infinity;
      for (const car of cars) {
        car.progress = (car.progress + (car.direction * car.speed * dt) / Math.max(10, perimBase) + 1) % 1;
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
        for (const w of car.wheels) {
          w.rotation.x += car.speed * dt * 2.4;
        }
        const d = Math.hypot(curPos.x - listenerX, curPos.z - listenerZ);
        if (d < minDist) minDist = d;
      }
      return minDist;
    },
    setWeather: applyWeather,
    setNightFactor(night: number): void {
      applyWeather(night, 0, 0.35, 0);
    },
    dispose() {
      disposeObjectSafe(root);
      stepGeo.dispose();
      rippleGeo.dispose();
      grassGeo.dispose();
      grassTuftMat.dispose();
      sidewalkMat.dispose();
      stripeMat.dispose();
      pathMat.dispose();
      lampPoolMat.dispose();
      lampHaloMat.dispose();
      headlightMat.dispose();
      tailLightMat.dispose();
    },
  };
}
