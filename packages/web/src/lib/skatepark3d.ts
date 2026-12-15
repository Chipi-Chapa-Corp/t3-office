import * as THREE from "three";
import { getSkateparkBounds, type OfficeLayout, type Rect } from "@t3-office/protocol";
import { toWorldX, toWorldZ } from "./office3dBuilder.ts";
import { cloneModel, getModelPrototypeParts, getPbrTextureSet } from "./modelLoader.ts";

const GROUND_Y = -0.36;
const SLAB_TOP_OFFSET = 0.08;
const MAX_STEP_UP_HEIGHT = 0.44;
const RAMP_MODELS = {
  quarter: ["skatepark/quarter_pipe", 4, 2, 3],
  kicker: ["skatepark/launch_kicker", 3, 1.35, 3.2],
  spine: ["skatepark/spine_ramp", 4, 1.8, 4.4],
  funbox: ["skatepark/funbox", 5, 1.12, 6],
} as const;

export interface SkateparkSurfaceSample {
  readonly insidePlaza: boolean;
  readonly surfaceY: number;
  readonly slopeWorldX: number;
  readonly slopeWorldZ: number;
  readonly launchSpeedFactor: number;
  readonly isRail: boolean;
  readonly isLip: boolean;
}

export interface SkateparkWallResolution {
  readonly x: number;
  readonly y: number;
  readonly hitWall: boolean;
}

interface RampSpec {
  readonly id: string;
  readonly kind: "kicker" | "quarter" | "funbox" | "spine" | "rail";
  readonly cx: number;
  readonly cz: number;
  readonly halfW: number;
  readonly halfD: number;
  readonly height: number;
  readonly dirX: -1 | 0 | 1;
  readonly dirZ: -1 | 0 | 1;
  readonly launchFactor: number;
}

function layoutToWorldX(lx: number): number {
  return toWorldX(lx);
}

function layoutToWorldZ(ly: number): number {
  return toWorldZ(ly);
}

export function getSkateparkWorldRect(layout: OfficeLayout): {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly cx: number;
  readonly cz: number;
  readonly width: number;
  readonly depth: number;
} {
  const b: Rect = getSkateparkBounds(layout);
  const minX = layoutToWorldX(b.x);
  const maxX = layoutToWorldX(b.x + b.w);
  const minZ = layoutToWorldZ(b.y);
  const maxZ = layoutToWorldZ(b.y + b.h);
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    cx: (minX + maxX) * 0.5,
    cz: (minZ + maxZ) * 0.5,
    width: maxX - minX,
    depth: maxZ - minZ,
  };
}

function buildRampSpecs(layout: OfficeLayout): RampSpec[] {
  const r = getSkateparkWorldRect(layout);
  const cx = r.cx;
  const cz = r.cz;
  return [
    {
      id: "west-mega-quarter",
      kind: "quarter",
      cx: r.minX + 2.55,
      cz,
      halfW: 2.15,
      halfD: 7.4,
      height: 2.9,
      dirX: -1,
      dirZ: 0,
      launchFactor: 1.72,
    },
    {
      id: "center-mega-kicker",
      kind: "kicker",
      cx: cx + 2.8,
      cz,
      halfW: 2.6,
      halfD: 2.35,
      height: 2.05,
      dirX: -1,
      dirZ: 0,
      launchFactor: 1.58,
    },
    {
      id: "north-spine-transfer",
      kind: "spine",
      cx: cx - 0.6,
      cz: cz - 7.3,
      halfW: 2.8,
      halfD: 2.55,
      height: 1.68,
      dirX: 0,
      dirZ: 0,
      launchFactor: 1.48,
    },
    {
      id: "north-east-quarter",
      kind: "quarter",
      cx: r.maxX - 2.35,
      cz: cz - 7.3,
      halfW: 1.8,
      halfD: 3.3,
      height: 1.9,
      dirX: 1,
      dirZ: 0,
      launchFactor: 1.5,
    },
    {
      id: "north-west-kicker",
      kind: "kicker",
      cx: cx - 6.6,
      cz: cz - 7.3,
      halfW: 1.9,
      halfD: 2.05,
      height: 1.42,
      dirX: 1,
      dirZ: 0,
      launchFactor: 1.38,
    },
    {
      id: "south-pyramid-funbox",
      kind: "funbox",
      cx: cx - 0.4,
      cz: cz + 6.9,
      halfW: 3.9,
      halfD: 2.45,
      height: 1.12,
      dirX: 0,
      dirZ: 0,
      launchFactor: 1.18,
    },
    {
      id: "south-brass-rail",
      kind: "rail",
      cx: cx - 0.4,
      cz: cz + 6.9,
      halfW: 3.3,
      halfD: 0.34,
      height: 1.46,
      dirX: 0,
      dirZ: 0,
      launchFactor: 1.15,
    },
    {
      id: "south-east-quarter",
      kind: "quarter",
      cx: r.maxX - 2.35,
      cz: cz + 6.9,
      halfW: 1.8,
      halfD: 3.3,
      height: 1.95,
      dirX: 1,
      dirZ: 0,
      launchFactor: 1.52,
    },
  ];
}

function evalCurvedRampHeight(t: number, height: number, kind: "spine" | "quarter" | "kicker"): { h: number; dhdt: number } {
  const clamped = Math.max(0, Math.min(1, t));
  const loaded = getModelPrototypeParts(RAMP_MODELS[kind][0]) !== null;
  if (loaded && kind !== "kicker") {
    const run = kind === "quarter" ? 2.2 / RAMP_MODELS.quarter[3] : 1;
    const u = clamped / run;
    if (u >= 1) return { h: height, dhdt: 0 };
    const remaining = Math.sqrt(1 - u * u);
    return { h: height * (1 - remaining), dhdt: height * u / (remaining * run) };
  }
  const power = loaded ? 2 : kind === "quarter" ? 2.1 : kind === "spine" ? 1.85 : 1.55;
  const h = height * Math.pow(clamped, power);
  const dhdt = clamped > 0.001 ? height * power * Math.pow(clamped, power - 1) : 0;
  return { h, dhdt };
}

export function sampleSkateparkSurface(
  layoutX: number,
  layoutY: number,
  layout: OfficeLayout,
): SkateparkSurfaceSample {
  const wx = layoutToWorldX(layoutX);
  const wz = layoutToWorldZ(layoutY);
  const park = getSkateparkWorldRect(layout);
  const insidePlaza =
    wx >= park.minX - 0.6 &&
    wx <= park.maxX + 0.6 &&
    wz >= park.minZ - 0.6 &&
    wz <= park.maxZ + 0.6;

  if (!insidePlaza) {
    return {
      insidePlaza: false,
      surfaceY: 0,
      slopeWorldX: 0,
      slopeWorldZ: 0,
      launchSpeedFactor: 0,
      isRail: false,
      isLip: false,
    };
  }

  const specs = buildRampSpecs(layout);
  let bestY = 0;
  let bestSlopeX = 0;
  let bestSlopeZ = 0;
  let bestLaunch = 0;
  let isRail = false;
  let isLip = false;

  for (const s of specs) {
    const dx = wx - s.cx;
    const dz = wz - s.cz;
    if (Math.abs(dx) > s.halfW || Math.abs(dz) > s.halfD) continue;

    if (s.kind === "rail") {
      if (s.height > bestY) {
        bestY = s.height;
        bestSlopeX = 0;
        bestSlopeZ = 0;
        bestLaunch = s.launchFactor;
        isRail = true;
        isLip = Math.abs(dx) > s.halfW - 0.35;
      }
      continue;
    }

    if (s.kind === "funbox") {
      const loaded = getModelPrototypeParts(RAMP_MODELS.funbox[0]) !== null;
      const flatHalfW = s.halfW * (loaded ? 1 / 3 : 0.44);
      const flatHalfD = s.halfD * (loaded ? 1 : 0.46);
      const rx =
        Math.abs(dx) <= flatHalfW
          ? 1
          : Math.max(0, 1 - (Math.abs(dx) - flatHalfW) / (s.halfW - flatHalfW));
      const rz =
        Math.abs(dz) <= flatHalfD
          ? 1
          : Math.max(0, 1 - (Math.abs(dz) - flatHalfD) / (s.halfD - flatHalfD));
      const h = s.height * Math.min(rx, rz);
      if (h > bestY) {
        bestY = h;
        const slopeX =
          rx < rz && Math.abs(dx) > flatHalfW
            ? (-Math.sign(dx) * s.height) / (s.halfW - flatHalfW)
            : 0;
        const slopeZ =
          rz <= rx && Math.abs(dz) > flatHalfD
            ? (-Math.sign(dz) * s.height) / (s.halfD - flatHalfD)
            : 0;
        bestSlopeX = slopeX;
        bestSlopeZ = slopeZ;
        bestLaunch = s.launchFactor;
        isRail = false;
        isLip = rx < 0.98 && rx > 0.72;
      }
      continue;
    }

    if (s.kind === "spine") {
      const u = 1 - Math.abs(dx) / s.halfW;
      const { h, dhdt } = evalCurvedRampHeight(u, s.height, s.kind);
      if (h > bestY) {
        bestY = h;
        const sideSign = dx >= 0 ? -1 : 1;
        bestSlopeX = sideSign * (dhdt / s.halfW);
        bestSlopeZ = 0;
        bestLaunch = s.launchFactor;
        isRail = false;
        isLip = u >= 0.78;
      }
      continue;
    }

    const span = s.dirX !== 0 ? s.halfW * 2 : s.halfD * 2;
    const u =
      s.dirX === -1
        ? (s.halfW - dx) / span
        : s.dirX === 1
          ? (dx + s.halfW) / span
          : s.dirZ === -1
            ? (s.halfD - dz) / span
            : (dz + s.halfD) / span;
    const { h, dhdt } = evalCurvedRampHeight(u, s.height, s.kind);
    if (h > bestY) {
      bestY = h;
      const dhds = dhdt / span;
      bestSlopeX = s.dirX * dhds;
      bestSlopeZ = s.dirZ * dhds;
      bestLaunch = s.launchFactor;
      isRail = false;
      isLip = u >= (s.kind === "quarter" && getModelPrototypeParts(RAMP_MODELS.quarter[0]) ? 0.7 : 0.78);
    }
  }

  return {
    insidePlaza: true,
    surfaceY: bestY,
    slopeWorldX: bestSlopeX,
    slopeWorldZ: bestSlopeZ,
    launchSpeedFactor: bestLaunch,
    isRail,
    isLip,
  };
}

export function resolveSkateparkWallCollision(
  prevLayoutX: number,
  prevLayoutY: number,
  nextLayoutX: number,
  nextLayoutY: number,
  currentElevY: number,
  layout: OfficeLayout,
): SkateparkWallResolution {
  const nextSample = sampleSkateparkSurface(nextLayoutX, nextLayoutY, layout);
  if (!nextSample.insidePlaza) {
    return { x: nextLayoutX, y: nextLayoutY, hitWall: false };
  }
  const prevSample = sampleSkateparkSurface(prevLayoutX, prevLayoutY, layout);
  const climbBase = Math.max(currentElevY, prevSample.surfaceY);
  if (nextSample.isRail) {
    if (nextSample.surfaceY - climbBase <= 0.6) {
      return { x: nextLayoutX, y: nextLayoutY, hitWall: false };
    }
  }
  if (nextSample.surfaceY - climbBase <= MAX_STEP_UP_HEIGHT) {
    return { x: nextLayoutX, y: nextLayoutY, hitWall: false };
  }

  const tryX = sampleSkateparkSurface(nextLayoutX, prevLayoutY, layout);
  const canX = tryX.surfaceY - climbBase <= MAX_STEP_UP_HEIGHT;
  const tryY = sampleSkateparkSurface(prevLayoutX, nextLayoutY, layout);
  const canY = tryY.surfaceY - climbBase <= MAX_STEP_UP_HEIGHT;

  if (canX && !canY) {
    return { x: nextLayoutX, y: prevLayoutY, hitWall: true };
  }
  if (canY && !canX) {
    return { x: prevLayoutX, y: nextLayoutY, hitWall: true };
  }
  if (canX && canY) {
    const moveX = Math.abs(nextLayoutX - prevLayoutX);
    const moveY = Math.abs(nextLayoutY - prevLayoutY);
    return moveX >= moveY
      ? { x: nextLayoutX, y: prevLayoutY, hitWall: true }
      : { x: prevLayoutX, y: nextLayoutY, hitWall: true };
  }
  return { x: prevLayoutX, y: prevLayoutY, hitWall: true };
}

function createCurvedRampGeometry(
  width: number,
  depth: number,
  height: number,
  dirX: -1 | 1,
  power: number,
  segments = 18,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const halfW = width / 2;
  if (dirX === -1) {
    shape.moveTo(halfW, 0);
    for (let i = 1; i <= segments; i += 1) {
      const t = i / segments;
      const x = halfW - t * width;
      const y = height * Math.pow(t, power);
      shape.lineTo(x, y);
    }
    shape.lineTo(-halfW, 0);
    shape.closePath();
  } else {
    shape.moveTo(-halfW, 0);
    for (let i = 1; i <= segments; i += 1) {
      const t = i / segments;
      const x = -halfW + t * width;
      const y = height * Math.pow(t, power);
      shape.lineTo(x, y);
    }
    shape.lineTo(halfW, 0);
    shape.closePath();
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    steps: 1,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

function createSpineGeometry(
  width: number,
  depth: number,
  height: number,
  power = 1.85,
  segments = 14,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const halfW = width / 2;
  shape.moveTo(-halfW, 0);
  for (let i = 1; i <= segments; i += 1) {
    const t = i / segments;
    shape.lineTo(-halfW + t * halfW, height * Math.pow(t, power));
  }
  for (let i = 1; i <= segments; i += 1) {
    const t = i / segments;
    const u = 1 - t;
    shape.lineTo(t * halfW, height * Math.pow(u, power));
  }
  shape.lineTo(halfW, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    steps: 1,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

function createFunboxGeometry(width: number, depth: number, height: number): THREE.BufferGeometry {
  const hw = width / 2;
  const hd = depth / 2;
  const tw = hw * 0.44;
  const td = hd * 0.46;

  const positions = new Float32Array([
    -tw, height, -td,  -tw, height, td,   tw, height, td,
    -tw, height, -td,   tw, height, td,   tw, height, -td,
    -hw, 0, -hd,  -hw, 0, hd,   -tw, height, td,
    -hw, 0, -hd,  -tw, height, td,  -tw, height, -td,
    tw, height, -td,  tw, height, td,   hw, 0, hd,
    tw, height, -td,  hw, 0, hd,   hw, 0, -hd,
    -hw, 0, -hd,  -tw, height, -td,  tw, height, -td,
    -hw, 0, -hd,   tw, height, -td,  hw, 0, -hd,
    -tw, height, td,  -hw, 0, hd,   hw, 0, hd,
    -tw, height, td,   hw, 0, hd,   tw, height, td,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const uv = new THREE.BufferAttribute(new Float32Array(positions.length / 3 * 2), 2);
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, positions[i * 3]! / width + 0.5, positions[i * 3 + 2]! / depth + 0.5);
  }
  geo.setAttribute("uv", uv);
  geo.computeVertexNormals();
  return geo;
}

export function buildSkateparkMesh(layout: OfficeLayout): THREE.Group {
  const group = new THREE.Group();
  group.name = "GnomeForestSkatepark";

  const park = getSkateparkWorldRect(layout);
  const hallMinX = layoutToWorldX(layout.hallwayRect.x);
  const hallCZ = layoutToWorldZ(layout.hallwayRect.y + layout.hallwayRect.h / 2);

  const stonePbr = getPbrTextureSet("stone_paver", 4, false);
  const oakPbr = getPbrTextureSet("oak_herringbone", 4, true);
  const grassPbr = getPbrTextureSet("park_grass", 4, false);

  const makeWorldTiledMat = (
    pbr: ReturnType<typeof getPbrTextureSet>,
    color: number,
    roughness: number,
    tileMeters: number,
    normalStrength: number,
  ): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      color,
      map: pbr.map,
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(normalStrength, normalStrength),
      roughnessMap: pbr.roughnessMap ?? null,
      roughness,
      metalness: 0.03,
    });
    mat.customProgramCacheKey = () => `skatepark-world-${tileMeters}`;
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vSkateWorldPos;",
        )
        .replace(
          "#include <worldpos_vertex>",
          "#include <worldpos_vertex>\nvSkateWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>\nvarying vec3 vSkateWorldPos;\nconst float SKATE_TILE_INV = ${(1 / tileMeters).toFixed(5)};`,
        )
        .replace(
          "#include <map_fragment>",
          `#ifdef USE_MAP
            vec2 wUv = vSkateWorldPos.xz * SKATE_TILE_INV;
            diffuseColor *= texture2D(map, wUv);
          #endif`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#ifdef USE_NORMALMAP_TANGENTSPACE
            vec2 wNormUv = vSkateWorldPos.xz * SKATE_TILE_INV;
            vec3 mapN = texture2D(normalMap, wNormUv).xyz * 2.0 - 1.0;
            mapN.xy *= normalScale;
            normal = normalize(tbn * mapN);
          #endif`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `float roughnessFactor = roughness;
          #ifdef USE_ROUGHNESSMAP
            roughnessFactor *= texture2D(roughnessMap, vSkateWorldPos.xz * SKATE_TILE_INV).g;
          #endif`,
        );
    };
    return mat;
  };

  const stonePlazaMat = makeWorldTiledMat(stonePbr, 0xe8dfd0, 0.86, 4.4, 0.42);
  const birchDeckMat = makeWorldTiledMat(oakPbr, 0xd4b189, 0.72, 3.6, 0.36);
  const oakTimberMat = makeWorldTiledMat(oakPbr, 0x8a613f, 0.8, 2.8, 0.38);
  const mossTrimMat = makeWorldTiledMat(grassPbr, 0x9ab984, 0.92, 3.2, 0.35);
  const brassCopingMat = new THREE.MeshStandardMaterial({
    color: 0xd1a354,
    roughness: 0.28,
    metalness: 0.86,
  });
  const warmLanternMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.55,
    roughness: 0.24,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x3b352f,
    roughness: 0.5,
    metalness: 0.72,
  });

  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(park.width + 1.0, 0.14, park.depth + 1.0),
    stonePlazaMat,
  );
  slab.position.set(park.cx, GROUND_Y + 0.01, park.cz);
  slab.receiveShadow = true;
  group.add(slab);

  const innerOakInlay = new THREE.Mesh(
    new THREE.BoxGeometry(park.width - 1.2, 0.02, park.depth - 1.2),
    makeWorldTiledMat(oakPbr, 0xb59572, 0.78, 4.2, 0.32),
  );
  innerOakInlay.position.set(park.cx, GROUND_Y + SLAB_TOP_OFFSET - 0.005, park.cz);
  innerOakInlay.receiveShadow = true;
  group.add(innerOakInlay);

  const apronLen = Math.min(2.6, Math.max(1.2, hallMinX - park.maxX));
  const archApron = new THREE.Mesh(
    new THREE.BoxGeometry(apronLen, 0.08, 3.6),
    stonePlazaMat,
  );
  archApron.position.set(park.maxX + apronLen * 0.5 - 0.2, GROUND_Y + 0.03, hallCZ);
  archApron.receiveShadow = true;
  group.add(archApron);

  for (const sz of [park.minZ - 0.55, park.maxZ + 0.55]) {
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(park.width + 1.2, 0.2, 0.36),
      oakTimberMat,
    );
    curb.position.set(park.cx, GROUND_Y + 0.1, sz);
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);

    const mossStrip = new THREE.Mesh(
      new THREE.BoxGeometry(park.width + 1.0, 0.06, 0.26),
      mossTrimMat,
    );
    mossStrip.position.set(park.cx, GROUND_Y + 0.22, sz);
    group.add(mossStrip);
  }

  const archModel = cloneModel("skatepark/park_arch");
  if (archModel) {
    archModel.position.set(park.maxX + 0.2, GROUND_Y + SLAB_TOP_OFFSET, hallCZ);
    archModel.rotation.y = Math.PI / 2;
    group.add(archModel);
  } else {
    const archGroup = new THREE.Group();
    archGroup.position.set(park.maxX + 0.25, GROUND_Y + SLAB_TOP_OFFSET, hallCZ);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.6, 10), oakTimberMat);
      post.position.set(0, 1.8, side * 2.35);
      post.castShadow = true;
      archGroup.add(post);

      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 1), warmLanternMat);
      lantern.position.set(0.32, 3.05, side * 2.05);
      archGroup.add(lantern);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 5.4), oakTimberMat);
    lintel.position.set(0, 3.55, 0);
    lintel.castShadow = true;
    archGroup.add(lintel);

    const mossRoof = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 5.6), mossTrimMat);
    mossRoof.position.set(0, 3.78, 0);
    archGroup.add(mossRoof);
    group.add(archGroup);
  }

  const specs = buildRampSpecs(layout);
  for (const s of specs) {
    if (s.kind !== "rail") {
      const [key, width, height, run] = RAMP_MODELS[s.kind];
      const ramp = cloneModel(key);
      if (ramp) {
        ramp.rotation.y = (s.dirX === -1 ? -1 : 1) * Math.PI / 2;
        ramp.scale.set(2 * s.halfD / width, s.height / height, 2 * s.halfW / run);
        ramp.position.set(s.cx, GROUND_Y + SLAB_TOP_OFFSET, s.cz);
        group.add(ramp);
        continue;
      }
    }
    if (s.kind === "kicker" || s.kind === "quarter") {
      const power = s.kind === "quarter" ? 2.1 : 1.55;
      const dirX: -1 | 1 = s.dirX === 1 ? 1 : -1;
      const geo = createCurvedRampGeometry(s.halfW * 2, s.halfD * 2, s.height, dirX, power, 18);
      const mesh = new THREE.Mesh(geo, birchDeckMat);
      mesh.position.set(s.cx, GROUND_Y + SLAB_TOP_OFFSET, s.cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      const lipX = s.cx + dirX * s.halfW;
      const coping = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.075, s.halfD * 2 + 0.14, 12),
        brassCopingMat,
      );
      coping.rotation.x = Math.PI / 2;
      coping.position.set(lipX, GROUND_Y + SLAB_TOP_OFFSET + s.height, s.cz);
      coping.castShadow = true;
      group.add(coping);

      for (const side of [-1, 1]) {
        const sideBeam = new THREE.Mesh(
          new THREE.BoxGeometry(s.halfW * 2, 0.18, 0.16),
          oakTimberMat,
        );
        sideBeam.position.set(s.cx, GROUND_Y + SLAB_TOP_OFFSET + 0.09, s.cz + side * (s.halfD + 0.08));
        sideBeam.castShadow = true;
        group.add(sideBeam);
      }

      if (s.kind === "quarter") {
        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(1.05, s.height, s.halfD * 2),
          oakTimberMat,
        );
        deck.position.set(lipX + dirX * 0.52, GROUND_Y + SLAB_TOP_OFFSET + s.height / 2, s.cz);
        deck.castShadow = true;
        deck.receiveShadow = true;
        group.add(deck);

        const railPostH = 0.85;
        const backRail = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, s.halfD * 2, 8),
          brassCopingMat,
        );
        backRail.rotation.x = Math.PI / 2;
        backRail.position.set(lipX + dirX * 0.96, GROUND_Y + SLAB_TOP_OFFSET + s.height + railPostH, s.cz);
        group.add(backRail);

        const postCount = Math.max(3, Math.round(s.halfD));
        for (let pi = 0; pi <= postCount; pi += 1) {
          const pz = s.cz - s.halfD + (pi / postCount) * s.halfD * 2;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, railPostH, 8), darkIronMat);
          post.position.set(lipX + dirX * 0.96, GROUND_Y + SLAB_TOP_OFFSET + s.height + railPostH / 2, pz);
          group.add(post);
        }
      }
      continue;
    }

    if (s.kind === "spine") {
      const geo = createSpineGeometry(s.halfW * 2, s.halfD * 2, s.height, 1.85, 14);
      const mesh = new THREE.Mesh(geo, birchDeckMat);
      mesh.position.set(s.cx, GROUND_Y + SLAB_TOP_OFFSET, s.cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      const apexCoping = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, s.halfD * 2 + 0.14, 12),
        brassCopingMat,
      );
      apexCoping.rotation.x = Math.PI / 2;
      apexCoping.position.set(s.cx, GROUND_Y + SLAB_TOP_OFFSET + s.height, s.cz);
      apexCoping.castShadow = true;
      group.add(apexCoping);
      continue;
    }

    if (s.kind === "funbox") {
      const geo = createFunboxGeometry(s.halfW * 2, s.halfD * 2, s.height);
      const mesh = new THREE.Mesh(geo, birchDeckMat);
      mesh.position.set(s.cx, GROUND_Y + SLAB_TOP_OFFSET, s.cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      const deckTop = new THREE.Mesh(
        new THREE.BoxGeometry(s.halfW * 0.88, 0.04, s.halfD * 0.92),
        oakTimberMat,
      );
      deckTop.position.set(s.cx, GROUND_Y + SLAB_TOP_OFFSET + s.height + 0.005, s.cz);
      deckTop.receiveShadow = true;
      group.add(deckTop);
      continue;
    }

    if (s.kind === "rail") {
      const railTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, s.halfW * 2, 12),
        brassCopingMat,
      );
      railTop.rotation.z = Math.PI / 2;
      railTop.position.set(s.cx, GROUND_Y + SLAB_TOP_OFFSET + s.height, s.cz);
      railTop.castShadow = true;
      group.add(railTop);
      for (const ox of [-s.halfW * 0.72, 0, s.halfW * 0.72]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.56, 8), darkIronMat);
        leg.position.set(s.cx + ox, GROUND_Y + SLAB_TOP_OFFSET + s.height - 0.28, s.cz);
        group.add(leg);
      }
    }
  }

  const lanternCorners: ReadonlyArray<readonly [number, number]> = [
    [park.minX - 1.2, park.minZ - 1.2],
    [park.maxX + 1.2, park.minZ - 1.2],
    [park.minX - 1.2, park.maxZ + 1.2],
    [park.maxX + 1.2, park.maxZ + 1.2],
  ];
  for (const [lx, lz] of lanternCorners) {
    const lampModel = cloneModel("exterior/lamp_post");
    if (lampModel) {
      lampModel.position.set(lx, GROUND_Y, lz);
      group.add(lampModel);
    } else {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.8, 8), oakTimberMat);
      pole.position.set(lx, GROUND_Y + 1.9, lz);
      pole.castShadow = true;
      group.add(pole);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), warmLanternMat);
      lamp.position.set(lx, GROUND_Y + 3.85, lz);
      group.add(lamp);
    }
  }

  const surroundProps: ReadonlyArray<{
    readonly kind: "boulder" | "bench" | "tree_oak" | "tree_pine";
    readonly x: number;
    readonly z: number;
    readonly rot: number;
    readonly scale: number;
  }> = [
    { kind: "bench", x: park.cx - 4.5, z: park.maxZ + 2.0, rot: 0, scale: 1.0 },
    { kind: "bench", x: park.cx + 4.5, z: park.maxZ + 2.0, rot: 0, scale: 1.0 },
    { kind: "bench", x: park.cx, z: park.minZ - 2.0, rot: Math.PI, scale: 1.0 },
    { kind: "boulder", x: park.minX - 2.4, z: park.cz - 5.2, rot: 0.4, scale: 1.2 },
    { kind: "boulder", x: park.minX - 2.6, z: park.cz + 5.6, rot: 2.1, scale: 1.05 },
    { kind: "boulder", x: park.cx - 8.5, z: park.minZ - 2.4, rot: 1.3, scale: 1.1 },
    { kind: "boulder", x: park.cx + 8.0, z: park.maxZ + 2.5, rot: 2.8, scale: 1.15 },
    { kind: "tree_oak", x: park.minX - 4.4, z: park.minZ - 3.6, rot: 0.6, scale: 1.0 },
    { kind: "tree_pine", x: park.minX - 4.6, z: park.maxZ + 3.6, rot: 1.8, scale: 1.0 },
    { kind: "tree_pine", x: park.cx - 3.0, z: park.minZ - 4.5, rot: 2.5, scale: 0.95 },
    { kind: "boulder", x: park.cx - 1.0, z: park.maxZ + 3.2, rot: 0.9, scale: 0.75 },
  ];

  for (const p of surroundProps) {
    if (p.kind === "bench") {
      const m = cloneModel("exterior/bench");
      if (m) {
        m.position.set(p.x, GROUND_Y, p.z);
        m.rotation.y = p.rot;
        m.scale.setScalar(p.scale);
        group.add(m);
      }
    } else if (p.kind === "boulder") {
      const m = cloneModel("skatepark/moss_boulder");
      if (m) {
        m.position.set(p.x, GROUND_Y, p.z);
        m.rotation.y = p.rot;
        m.scale.setScalar(p.scale);
        group.add(m);
      } else {
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.85 * p.scale, 1),
          stonePlazaMat,
        );
        rock.scale.set(1.2, 0.72, 1.0);
        rock.position.set(p.x, GROUND_Y + 0.45 * p.scale, p.z);
        rock.rotation.y = p.rot;
        rock.castShadow = true;
        rock.receiveShadow = true;
        group.add(rock);
      }
    } else if (p.kind === "tree_oak" || p.kind === "tree_pine") {
      const m = cloneModel(`exterior/${p.kind}`);
      if (m) {
        m.position.set(p.x, GROUND_Y, p.z);
        m.rotation.y = p.rot;
        m.scale.setScalar(p.scale);
        group.add(m);
      }
    }
  }

  group.updateMatrixWorld(true);
  return group;
}
