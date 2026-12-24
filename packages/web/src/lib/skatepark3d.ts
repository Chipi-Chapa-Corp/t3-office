import * as THREE from "three";
import {
  WORLD_SCALE,
  createCollider,
  getSkateparkBounds,
  type Collider,
  type OfficeLayout,
  type Rect,
} from "@t3-office/protocol";
import { toWorldX, toWorldZ } from "./office3dBuilder.ts";

const GROUND_Y = -0.36;
const SLAB_TOP_OFFSET = 0.06;
const MAX_STEP_UP_HEIGHT = 0.44;
const BODY_REACH = 10;
const BODY_DIRECTIONS = Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)] as const);
const PUSH_STEP = 2;
const MAX_PUSHES = 9;
const DECK_DEPTH = 0.95;
const COPING_SUNK = 0.06;

export interface SkateparkSurfaceSample {
  readonly insidePlaza: boolean;
  readonly surfaceY: number;
  readonly slopeWorldX: number;
  readonly slopeWorldZ: number;
  readonly launchSpeedFactor: number;
  readonly isRail: boolean;
  readonly isLip: boolean;
  readonly isDeck: boolean;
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

interface SkateparkWorldRect {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly cx: number;
  readonly cz: number;
  readonly width: number;
  readonly depth: number;
}

const parkByLayout = new WeakMap<OfficeLayout, SkateparkWorldRect>();

export function getSkateparkWorldRect(layout: OfficeLayout): SkateparkWorldRect {
  const known = parkByLayout.get(layout);
  if (known) return known;
  const b: Rect = getSkateparkBounds(layout);
  const minX = layoutToWorldX(b.x);
  const maxX = layoutToWorldX(b.x + b.w);
  const minZ = layoutToWorldZ(b.y);
  const maxZ = layoutToWorldZ(b.y + b.h);
  const park = { minX, maxX, minZ, maxZ, cx: (minX + maxX) * 0.5, cz: (minZ + maxZ) * 0.5, width: maxX - minX, depth: maxZ - minZ };
  parkByLayout.set(layout, park);
  return park;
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
      halfD: 0.12,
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
  const power = kind === "quarter" ? 2.1 : kind === "spine" ? 1.85 : 1.55;
  const h = height * Math.pow(clamped, power);
  const dhdt = clamped > 0.001 ? height * power * Math.pow(clamped, power - 1) : 0;
  return { h, dhdt };
}

function evalFunboxHeight(s: RampSpec, dx: number, dz: number) {
  const flatHalfW = s.halfW * 0.44;
  const flatHalfD = s.halfD * 0.46;
  const rx = Math.min(1, Math.max(0, 1 - (Math.abs(dx) - flatHalfW) / (s.halfW - flatHalfW)));
  const rz = Math.min(1, Math.max(0, 1 - (Math.abs(dz) - flatHalfD) / (s.halfD - flatHalfD)));
  return { flatHalfW, flatHalfD, rx, rz, h: s.height * Math.min(rx, rz) };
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
      isDeck: false,
    };
  }

  const specs = buildRampSpecs(layout);
  let bestY = 0;
  let bestSlopeX = 0;
  let bestSlopeZ = 0;
  let bestLaunch = 0;
  let isRail = false;
  let isLip = false;
  let isDeck = false;

  for (const s of specs) {
    const dx = wx - s.cx;
    const dz = wz - s.cz;
    const pastLip = dx * s.dirX - s.halfW;
    if (s.kind === "quarter" && pastLip > 0 && pastLip <= DECK_DEPTH && Math.abs(dz) <= s.halfD && s.height > bestY) {
      bestY = s.height;
      bestSlopeX = 0;
      bestSlopeZ = 0;
      bestLaunch = 0;
      isRail = false;
      isLip = false;
      isDeck = true;
    }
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
      const { flatHalfW, flatHalfD, rx, rz, h } = evalFunboxHeight(s, dx, dz);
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
      isLip = u >= 0.78;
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
    isDeck,
  };
}

function keepBodyBesideRamps(x: number, y: number, currentElevY: number, layout: OfficeLayout): SkateparkWallResolution {
  for (let pushes = 0; pushes < MAX_PUSHES; pushes += 1) {
    const standing = Math.max(currentElevY, sampleSkateparkSurface(x, y, layout).surfaceY);
    let awayX = 0;
    let awayY = 0;
    for (const [dirX, dirY] of BODY_DIRECTIONS) {
      const beside = sampleSkateparkSurface(x + dirX * BODY_REACH, y + dirY * BODY_REACH, layout);
      if (beside.surfaceY - standing <= MAX_STEP_UP_HEIGHT) continue;
      awayX -= dirX;
      awayY -= dirY;
    }
    const strength = Math.hypot(awayX, awayY);
    if (strength < 0.01) return { x, y, hitWall: pushes > 0 };
    x += (awayX / strength) * PUSH_STEP;
    y += (awayY / strength) * PUSH_STEP;
  }
  return { x, y, hitWall: true };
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
    return keepBodyBesideRamps(nextLayoutX, nextLayoutY, currentElevY, layout);
  }
  const slideTo = (x: number, y: number): SkateparkWallResolution => ({
    ...keepBodyBesideRamps(x, y, currentElevY, layout),
    hitWall: true,
  });

  const tryX = sampleSkateparkSurface(nextLayoutX, prevLayoutY, layout);
  const canX = tryX.surfaceY - climbBase <= MAX_STEP_UP_HEIGHT;
  const tryY = sampleSkateparkSurface(prevLayoutX, nextLayoutY, layout);
  const canY = tryY.surfaceY - climbBase <= MAX_STEP_UP_HEIGHT;

  if (canX && !canY) {
    return slideTo(nextLayoutX, prevLayoutY);
  }
  if (canY && !canX) {
    return slideTo(prevLayoutX, nextLayoutY);
  }
  if (canX && canY) {
    const moveX = Math.abs(nextLayoutX - prevLayoutX);
    const moveY = Math.abs(nextLayoutY - prevLayoutY);
    return moveX >= moveY ? slideTo(nextLayoutX, prevLayoutY) : slideTo(prevLayoutX, nextLayoutY);
  }
  return slideTo(prevLayoutX, prevLayoutY);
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

const LAMP_INSET = 0.5;
const LAMP_RADIUS = 0.12;
const BACK_RAIL_OFFSET = 0.88;
const BACK_RAIL_HALF_THICKNESS = 0.06;

function lampSpots(park: ReturnType<typeof getSkateparkWorldRect>): ReadonlyArray<readonly [number, number]> {
  return [
    [park.minX + LAMP_INSET, park.minZ + LAMP_INSET],
    [park.maxX - LAMP_INSET, park.minZ + LAMP_INSET],
    [park.minX + LAMP_INSET, park.maxZ - LAMP_INSET],
    [park.maxX - LAMP_INSET, park.maxZ - LAMP_INSET],
  ];
}

export function buildSkateparkColliders(layout: OfficeLayout): Collider[] {
  const place = (x: number, z: number, halfW: number, halfD: number, round: number, top: number) =>
    createCollider(
      x / WORLD_SCALE,
      z / WORLD_SCALE,
      halfW / WORLD_SCALE,
      halfD / WORLD_SCALE,
      top,
      0,
      round / WORLD_SCALE,
    );
  return [
    ...lampSpots(getSkateparkWorldRect(layout)).map(([x, z]) => place(x, z, 0, 0, LAMP_RADIUS, 5.4)),
    ...buildRampSpecs(layout)
      .filter((ramp) => ramp.kind === "quarter")
      .map((ramp) =>
        place(
          ramp.cx + ramp.dirX * (ramp.halfW + BACK_RAIL_OFFSET),
          ramp.cz,
          BACK_RAIL_HALF_THICKNESS,
          ramp.halfD,
          0,
          ramp.height + 1,
        ),
      ),
  ];
}

interface Slab {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly isCurb: boolean;
}

const CURB_LIP = 0.02;

const slabsByLayout = new WeakMap<OfficeLayout, readonly Slab[]>();

function getSlabs(layout: OfficeLayout): readonly Slab[] {
  const known = slabsByLayout.get(layout);
  if (known) return known;
  const slabs = planSlabs(layout);
  slabsByLayout.set(layout, slabs);
  return slabs;
}

function planSlabs(layout: OfficeLayout): readonly Slab[] {
  const park = getSkateparkWorldRect(layout);
  const { hallwayRect } = layout;
  const width = park.width + 0.8;
  const apronWidth = Math.min(2.6, Math.max(1.2, layoutToWorldX(hallwayRect.x) - park.maxX));
  const curb = { x: park.cx, width, depth: 0.22, height: 0.16, isCurb: true };
  return [
    { x: park.cx, z: park.cz, width, depth: park.depth + 0.8, height: 0.12, isCurb: false },
    {
      x: park.maxX + apronWidth / 2 - 0.2,
      z: layoutToWorldZ(hallwayRect.y + hallwayRect.h / 2),
      width: apronWidth,
      depth: 3.6,
      height: 0.08,
      isCurb: false,
    },
    { ...curb, z: park.minZ - 0.24 },
    { ...curb, z: park.maxZ + 0.24 },
  ];
}

export function sampleSkateparkGround(worldX: number, worldZ: number, layout: OfficeLayout): number | null {
  const isInside = getSlabs(layout).some(
    ({ x, z, width, depth }) => Math.abs(worldX - x) <= width / 2 && Math.abs(worldZ - z) <= depth / 2,
  );
  return isInside ? GROUND_Y + SLAB_TOP_OFFSET : null;
}

export function buildSkateparkMesh(layout: OfficeLayout): THREE.Group {
  const group = new THREE.Group();
  group.name = "Skatepark";

  const park = getSkateparkWorldRect(layout);

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xc9c4bb,
    roughness: 0.86,
  });
  const rampMat = new THREE.MeshStandardMaterial({
    color: 0xc7a27a,
    roughness: 0.62,
  });
  const rampDeckMat = new THREE.MeshStandardMaterial({
    color: 0x4a5a73,
    roughness: 0.58,
  });
  const copingMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.88,
  });
  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x713f12,
    emissiveIntensity: 0.3,
    roughness: 0.45,
  });
  const neonCyanMat = new THREE.MeshStandardMaterial({
    color: 0x5f8f8c,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.34,
    roughness: 0.25,
  });
  const neonPinkMat = new THREE.MeshStandardMaterial({
    color: 0xc98652,
    emissive: 0xec4899,
    emissiveIntensity: 0.34,
    roughness: 0.25,
  });
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.42,
    metalness: 0.65,
  });

  for (const { x, z, width, depth, height, isCurb } of getSlabs(layout)) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), isCurb ? hazardYellowMat : concreteMat);
    slab.position.set(x, GROUND_Y + SLAB_TOP_OFFSET - height / 2 + (isCurb ? CURB_LIP : 0), z);
    slab.castShadow = isCurb;
    slab.receiveShadow = true;
    group.add(slab);
  }

  const specs = buildRampSpecs(layout);
  for (const s of specs) {
    if (s.kind === "kicker" || s.kind === "quarter") {
      const power = s.kind === "quarter" ? 2.1 : 1.55;
      const dirX: -1 | 1 = s.dirX === 1 ? 1 : -1;
      const geo = createCurvedRampGeometry(s.halfW * 2, s.halfD * 2, s.height, dirX, power, 18);
      const mesh = new THREE.Mesh(geo, rampMat);
      mesh.position.set(s.cx, GROUND_Y + SLAB_TOP_OFFSET, s.cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      const lipX = s.cx + dirX * s.halfW;
      const coping = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.065, s.halfD * 2, 10),
        copingMat,
      );
      coping.rotation.x = Math.PI / 2;
      coping.position.set(lipX, GROUND_Y + SLAB_TOP_OFFSET + s.height - COPING_SUNK, s.cz);
      coping.castShadow = true;
      group.add(coping);

      const accentMat =
        s.id === "center-mega-kicker" || s.id === "west-mega-quarter" ? neonPinkMat : neonCyanMat;
      for (const side of [-1, 1]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, s.height - 0.1, 0.12), accentMat);
        bar.position.set(lipX, GROUND_Y + SLAB_TOP_OFFSET + s.height / 2 - 0.05, s.cz + side * (s.halfD - 0.03));
        group.add(bar);
      }

      if (s.kind === "quarter") {
        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(DECK_DEPTH, s.height, s.halfD * 2),
          rampDeckMat,
        );
        deck.position.set(lipX + dirX * 0.47, GROUND_Y + SLAB_TOP_OFFSET + s.height / 2, s.cz);
        deck.castShadow = true;
        deck.receiveShadow = true;
        group.add(deck);

        const railPostH = 0.85;
        const backRail = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.035, s.halfD * 2, 8),
          copingMat,
        );
        backRail.rotation.x = Math.PI / 2;
        backRail.position.set(lipX + dirX * BACK_RAIL_OFFSET, GROUND_Y + SLAB_TOP_OFFSET + s.height + railPostH, s.cz);
        group.add(backRail);

        const postCount = Math.max(3, Math.round(s.halfD));
        for (let pi = 0; pi <= postCount; pi += 1) {
          const pz = s.cz - s.halfD + (pi / postCount) * s.halfD * 2;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, railPostH, 8), poleMat);
          post.position.set(lipX + dirX * BACK_RAIL_OFFSET, GROUND_Y + SLAB_TOP_OFFSET + s.height + railPostH / 2, pz);
          group.add(post);
        }
      }
      continue;
    }

    if (s.kind === "spine") {
      const geo = createSpineGeometry(s.halfW * 2, s.halfD * 2, s.height, 1.85, 14);
      const mesh = new THREE.Mesh(geo, rampMat);
      mesh.position.set(s.cx, GROUND_Y + SLAB_TOP_OFFSET, s.cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      const apexCoping = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, s.halfD * 2, 10),
        copingMat,
      );
      apexCoping.rotation.x = Math.PI / 2;
      apexCoping.position.set(s.cx, GROUND_Y + SLAB_TOP_OFFSET + s.height - COPING_SUNK, s.cz);
      apexCoping.castShadow = true;
      group.add(apexCoping);
      continue;
    }

    if (s.kind === "funbox") {
      const geo = createFunboxGeometry(s.halfW * 2, s.halfD * 2, s.height);
      const mesh = new THREE.Mesh(geo, rampMat);
      mesh.position.set(s.cx, GROUND_Y + SLAB_TOP_OFFSET, s.cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      continue;
    }

    if (s.kind === "rail") {
      const railTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.052, s.halfW * 2, 10),
        neonCyanMat,
      );
      railTop.rotation.z = Math.PI / 2;
      railTop.position.set(s.cx, GROUND_Y + SLAB_TOP_OFFSET + s.height, s.cz);
      railTop.castShadow = true;
      group.add(railTop);
      for (const ox of [-s.halfW * 0.72, 0, s.halfW * 0.72]) {
        const footY = Math.max(
          ...specs.filter((ramp) => ramp.kind === "funbox").map((ramp) => evalFunboxHeight(ramp, s.cx + ox - ramp.cx, s.cz - ramp.cz).h),
        );
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, s.height - footY, 8), poleMat);
        leg.position.set(s.cx + ox, GROUND_Y + SLAB_TOP_OFFSET + (s.height + footY) / 2, s.cz);
        group.add(leg);
      }
    }
  }

  const corners = lampSpots(park);
  for (let i = 0; i < corners.length; i += 1) {
    const [tx, tz] = corners[i]!;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, LAMP_RADIUS, 5.2, 10), poleMat);
    pole.position.set(tx, GROUND_Y + 2.6, tz);
    pole.castShadow = true;
    group.add(pole);

    const lampHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.22, 0.36),
      i % 2 === 0 ? neonCyanMat : neonPinkMat,
    );
    lampHead.position.set(tx, GROUND_Y + 5.25, tz);
    group.add(lampHead);
  }

  group.updateMatrixWorld(true);
  return group;
}
