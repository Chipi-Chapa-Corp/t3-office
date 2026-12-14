import * as THREE from "three";
import { getSkateparkBounds, type OfficeLayout, type Rect } from "@t3-office/protocol";
import { WORLD_SCALE, toWorldX, toWorldZ } from "./office3dBuilder.ts";

const GROUND_Y = -0.36;

export interface SkateparkSurfaceSample {
  readonly insidePlaza: boolean;
  readonly surfaceY: number;
  readonly slopeWorldX: number;
  readonly slopeWorldZ: number;
  readonly launchSpeedFactor: number;
  readonly isRail: boolean;
  readonly isLip: boolean;
}

interface RampSpec {
  readonly id: string;
  readonly kind: "kicker" | "quarter" | "funbox" | "rail";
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
      id: "mega-kicker",
      kind: "kicker",
      cx: cx + 2.2,
      cz,
      halfW: 2.3,
      halfD: 1.75,
      height: 2.25,
      dirX: -1,
      dirZ: 0,
      launchFactor: 1.55,
    },
    {
      id: "west-vert-quarter",
      kind: "quarter",
      cx: r.minX + 1.85,
      cz,
      halfW: 1.65,
      halfD: 5.4,
      height: 3.15,
      dirX: -1,
      dirZ: 0,
      launchFactor: 1.75,
    },
    {
      id: "north-gap-east",
      kind: "kicker",
      cx: cx + 3.4,
      cz: cz - 5.2,
      halfW: 1.85,
      halfD: 1.55,
      height: 1.65,
      dirX: -1,
      dirZ: 0,
      launchFactor: 1.38,
    },
    {
      id: "north-gap-west",
      kind: "kicker",
      cx: cx - 2.6,
      cz: cz - 5.2,
      halfW: 1.85,
      halfD: 1.55,
      height: 1.65,
      dirX: 1,
      dirZ: 0,
      launchFactor: 1.38,
    },
    {
      id: "south-funbox",
      kind: "funbox",
      cx: cx + 0.3,
      cz: cz + 5.1,
      halfW: 3.1,
      halfD: 1.95,
      height: 1.05,
      dirX: 0,
      dirZ: 0,
      launchFactor: 1.15,
    },
    {
      id: "south-grind-rail",
      kind: "rail",
      cx: cx + 0.3,
      cz: cz + 5.1,
      halfW: 2.6,
      halfD: 0.32,
      height: 1.36,
      dirX: 0,
      dirZ: 0,
      launchFactor: 1.1,
    },
    {
      id: "southeast-quarter",
      kind: "quarter",
      cx: r.maxX - 1.55,
      cz: cz + 5.1,
      halfW: 1.4,
      halfD: 2.5,
      height: 2.05,
      dirX: 1,
      dirZ: 0,
      launchFactor: 1.48,
    },
  ];
}

function evalCurvedRampHeight(t: number, height: number, power: number): { h: number; dhdt: number } {
  const clamped = Math.max(0, Math.min(1, t));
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
    wx >= park.minX - 0.5 &&
    wx <= park.maxX + 0.5 &&
    wz >= park.minZ - 0.5 &&
    wz <= park.maxZ + 0.5;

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
      const flatHalfW = s.halfW * 0.44;
      const flatHalfD = s.halfD * 0.46;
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

    const power = s.kind === "quarter" ? 2.15 : 1.55;
    const span = s.dirX !== 0 ? s.halfW * 2 : s.halfD * 2;
    const u =
      s.dirX === -1
        ? (s.halfW - dx) / span
        : s.dirX === 1
          ? (dx + s.halfW) / span
          : s.dirZ === -1
            ? (s.halfD - dz) / span
            : (dz + s.halfD) / span;
    const { h, dhdt } = evalCurvedRampHeight(u, s.height, power);
    if (h > bestY) {
      bestY = h;
      const dhds = dhdt / span;
      bestSlopeX = s.dirX * dhds;
      bestSlopeZ = s.dirZ * dhds;
      bestLaunch = s.launchFactor;
      isRail = false;
      isLip = u >= 0.76;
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

function createFunboxGeometry(width: number, depth: number, height: number): THREE.BufferGeometry {
  const hw = width / 2;
  const hd = depth / 2;
  const tw = hw * 0.44;
  const td = hd * 0.46;

  const positions = new Float32Array([
    // Top flat
    -tw, height, -td,  -tw, height, td,   tw, height, td,
    -tw, height, -td,   tw, height, td,   tw, height, -td,
    // West slope
    -hw, 0, -hd,  -hw, 0, hd,   -tw, height, td,
    -hw, 0, -hd,  -tw, height, td,  -tw, height, -td,
    // East slope
    tw, height, -td,  tw, height, td,   hw, 0, hd,
    tw, height, -td,  hw, 0, hd,   hw, 0, -hd,
    // North slope
    -hw, 0, -hd,  -tw, height, -td,  tw, height, -td,
    -hw, 0, -hd,   tw, height, -td,  hw, 0, -hd,
    // South slope
    -tw, height, td,  -hw, 0, hd,   hw, 0, hd,
    -tw, height, td,   hw, 0, hd,   tw, height, td,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildSkateparkMesh(layout: OfficeLayout): THREE.Group {
  const group = new THREE.Group();
  group.name = "HardcoreSkatepark";

  const park = getSkateparkWorldRect(layout);
  const hallMinX = layoutToWorldX(layout.hallwayRect.x);
  const hallCZ = layoutToWorldZ(layout.hallwayRect.y + layout.hallwayRect.h / 2);

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x3b4252,
    roughness: 0.86,
    metalness: 0.08,
  });
  const rampMat = new THREE.MeshStandardMaterial({
    color: 0x4c566a,
    roughness: 0.68,
    metalness: 0.16,
  });
  const rampDeckMat = new THREE.MeshStandardMaterial({
    color: 0x2e3440,
    roughness: 0.78,
    metalness: 0.18,
  });
  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.25,
    roughness: 0.48,
  });
  const copingMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.92,
  });
  const neonCyanMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.35,
    roughness: 0.24,
  });
  const neonPinkMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 1.35,
    roughness: 0.24,
  });
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.75,
  });

  // Main concrete plaza slab
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(park.width + 0.8, 0.12, park.depth + 0.8),
    concreteMat,
  );
  slab.position.set(park.cx, GROUND_Y + 0.02, park.cz);
  slab.receiveShadow = true;
  group.add(slab);

  // Asphalt run-up connector straight from west park door into the skatepark
  const runwayLen = Math.max(1.5, hallMinX - park.maxX);
  const runway = new THREE.Mesh(
    new THREE.BoxGeometry(runwayLen + 0.6, 0.08, 3.6),
    rampDeckMat,
  );
  runway.position.set(park.maxX + runwayLen / 2, GROUND_Y + 0.01, hallCZ);
  runway.receiveShadow = true;
  group.add(runway);

  // Painted runway guide chevron stripes
  for (let i = 0; i < 4; i += 1) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.02, 0.16), hazardYellowMat);
    stripe.position.set(park.maxX + 1.4 + i * 2.8, GROUND_Y + 0.055, hallCZ);
    group.add(stripe);
  }

  // Hazard yellow perimeter curbing strips along north & south plaza borders
  for (const sz of [park.minZ - 0.24, park.maxZ + 0.24]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(park.width + 0.8, 0.16, 0.22), hazardYellowMat);
    curb.position.set(park.cx, GROUND_Y + 0.08, sz);
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);
  }

  // Build every ramp, quarter-pipe, funbox, and grind rail from the exact physics spec
  const specs = buildRampSpecs(layout);
  for (const s of specs) {
    if (s.kind === "kicker" || s.kind === "quarter") {
      const power = s.kind === "quarter" ? 2.15 : 1.55;
      const dirX: -1 | 1 = s.dirX === 1 ? 1 : -1;
      const geo = createCurvedRampGeometry(s.halfW * 2, s.halfD * 2, s.height, dirX, power, 18);
      const mesh = new THREE.Mesh(geo, rampMat);
      mesh.position.set(s.cx, GROUND_Y + 0.06, s.cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      // Steel coping pipe along the launch lip
      const lipX = s.cx + dirX * s.halfW;
      const coping = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.065, s.halfD * 2 + 0.08, 10),
        copingMat,
      );
      coping.rotation.x = Math.PI / 2;
      coping.position.set(lipX, GROUND_Y + 0.06 + s.height, s.cz);
      coping.castShadow = true;
      group.add(coping);

      // Neon edge accent strips along both sides of the ramp
      const accentMat = s.id === "mega-kicker" || s.id === "west-vert-quarter" ? neonPinkMat : neonCyanMat;
      for (const side of [-1, 1]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, s.height, 0.12), accentMat);
        bar.position.set(lipX, GROUND_Y + 0.06 + s.height / 2, s.cz + side * (s.halfD + 0.04));
        group.add(bar);
      }

      // Quarter-pipe top deck platform behind the coping
      if (s.kind === "quarter") {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(0.95, s.height, s.halfD * 2), rampDeckMat);
        deck.position.set(lipX + dirX * 0.47, GROUND_Y + 0.06 + s.height / 2, s.cz);
        deck.castShadow = true;
        deck.receiveShadow = true;
        group.add(deck);

        const railPostH = 0.85;
        const backRail = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.035, s.halfD * 2, 8),
          copingMat,
        );
        backRail.rotation.x = Math.PI / 2;
        backRail.position.set(lipX + dirX * 0.88, GROUND_Y + 0.06 + s.height + railPostH, s.cz);
        group.add(backRail);
      }
      continue;
    }

    if (s.kind === "funbox") {
      const geo = createFunboxGeometry(s.halfW * 2, s.halfD * 2, s.height);
      const mesh = new THREE.Mesh(geo, rampMat);
      mesh.position.set(s.cx, GROUND_Y + 0.06, s.cz);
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
      railTop.position.set(s.cx, GROUND_Y + 0.06 + s.height, s.cz);
      railTop.castShadow = true;
      group.add(railTop);

      for (const px of [-s.halfW * 0.72, 0, s.halfW * 0.72]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.5, 8), poleMat);
        post.position.set(s.cx + px, GROUND_Y + 0.06 + s.height - 0.25, s.cz);
        group.add(post);
      }
    }
  }

  // 4 Neon Skatepark Floodlight Towers at the corners
  const corners = [
    [park.minX + 0.5, park.minZ + 0.5],
    [park.maxX - 0.5, park.minZ + 0.5],
    [park.minX + 0.5, park.maxZ - 0.5],
    [park.maxX - 0.5, park.maxZ - 0.5],
  ] as const;
  for (let i = 0; i < corners.length; i += 1) {
    const [tx, tz] = corners[i]!;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 5.2, 10), poleMat);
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
