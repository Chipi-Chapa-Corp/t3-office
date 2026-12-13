import * as THREE from "three";
import type { OfficeLayout, OfficeZone, T3ThreadStatus } from "@t3-office/protocol";
import { type BuiltExteriorWorld, buildExteriorWorld } from "./exteriorWorld3d.ts";

export const WORLD_SCALE = 0.04;

export function toWorldX(layoutX: number): number {
  return layoutX * WORLD_SCALE;
}

export function toWorldZ(layoutY: number): number {
  return layoutY * WORLD_SCALE;
}

export function toLayoutX(worldX: number): number {
  return worldX / WORLD_SCALE;
}

export function toLayoutY(worldZ: number): number {
  return worldZ / WORLD_SCALE;
}

export type AgentBrand = "claude" | "codex" | "gemini" | "generic";

export function detectAgentBrand(provider: string | null, subtitle: string | null): AgentBrand {
  const hay = `${provider ?? ""} ${subtitle ?? ""}`.toLowerCase();
  if (hay.includes("claude") || hay.includes("anthropic") || hay.includes("sonnet") || hay.includes("opus") || hay.includes("haiku")) {
    return "claude";
  }
  if (hay.includes("codex") || hay.includes("openai") || hay.includes("gpt") || hay.includes("o1") || hay.includes("o3") || hay.includes("o4")) {
    return "codex";
  }
  if (hay.includes("gemini") || hay.includes("antigravity") || hay.includes("google")) {
    return "gemini";
  }
  return "generic";
}

export interface WorldLabelAnchor {
  readonly id: string;
  readonly kind: "room" | "status" | "subagent" | "portal";
  readonly text: string;
  readonly statusClass?: string;
  readonly color?: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface AnimatedAgentRig {
  readonly zoneId: string;
  readonly status: T3ThreadStatus | null;
  readonly root: THREE.Group;
  readonly head: THREE.Group;
  readonly leftArm: THREE.Group;
  readonly rightArm: THREE.Group;
  readonly brandEmblem: THREE.Group | null;
  readonly monitorMaterials: THREE.MeshStandardMaterial[];
  readonly workHalo: THREE.Group | null;
  readonly doneRing: THREE.Mesh | null;
  readonly floorGlowMat: THREE.MeshBasicMaterial;
}

export interface BuiltOfficeWorld {
  readonly root: THREE.Group;
  readonly exterior: BuiltExteriorWorld;
  readonly agentRigs: AnimatedAgentRig[];
  readonly newRoomSpinner: THREE.Group;
  readonly zoneFloorMats: Map<string, THREE.MeshBasicMaterial>;
  readonly labels: WorldLabelAnchor[];
  dispose(): void;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  const rr = Math.min(r, w / 2, h / 2);
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rr);
  s.lineTo(x + w, y + h - rr);
  s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  s.lineTo(x + rr, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - rr);
  s.lineTo(x, y + rr);
  s.quadraticCurveTo(x, y, x + rr, y);
  return s;
}

function createBeveledSlab(w: number, d: number, height: number, radius: number): THREE.ExtrudeGeometry {
  const shape = createRoundedRectShape(w, d, radius);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: Math.min(0.025, height * 0.25),
    bevelSize: Math.min(0.025, radius * 0.3),
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createHerringboneParquetTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 1024;
  const albedo = document.createElement("canvas");
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d")!;

  ctx.fillStyle = "#b78c62";
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#888888";
  bctx.fillRect(0, 0, size, size);

  const pw = 128;
  const ph = 32;
  const tones = ["#bd9268", "#b3875d", "#c49a70", "#a97d54", "#ba8f65", "#c89f76", "#af835a"];

  for (let row = 0; row < size / ph; row += 1) {
    const y = row * ph;
    const shift = (row % 2) * (pw / 2);
    for (let col = -1; col <= size / pw + 1; col += 1) {
      const x = col * pw + shift;
      const tone = tones[Math.abs(row * 5 + col * 3) % tones.length]!;
      ctx.fillStyle = tone;
      ctx.fillRect(x, y, pw, ph);

      for (let g = 0; g < 6; g += 1) {
        ctx.fillStyle = g % 2 === 0 ? "rgba(62,34,12,0.065)" : "rgba(255,244,226,0.05)";
        ctx.fillRect(x + 2, y + 4 + g * 4.5, pw - 4, 1.5);
      }

      ctx.strokeStyle = "rgba(52, 28, 12, 0.34)";
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x + 0.8, y + 0.8, pw - 1.6, ph - 1.6);

      bctx.fillStyle = (row + col) % 2 === 0 ? "#969696" : "#7e7e7e";
      bctx.fillRect(x + 2, y + 2, pw - 4, ph - 4);
      bctx.strokeStyle = "#262626";
      bctx.lineWidth = 2;
      bctx.strokeRect(x + 1, y + 1, pw - 2, ph - 2);
    }
  }

  const map = new THREE.CanvasTexture(albedo);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = anisotropy;

  return { map, bump };
}

function createHallwayBasaltTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#191a20";
  ctx.fillRect(0, 0, size, size);

  const tile = 256;
  const tones = ["#1c1d24", "#181920", "#1e2027", "#1a1b22"];
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      ctx.fillStyle = tones[(r * 3 + c) % tones.length]!;
      ctx.fillRect(c * tile + 2, r * tile + 2, tile - 4, tile - 4);
      ctx.strokeStyle = "rgba(255,255,255,0.05)";
      ctx.lineWidth = 2;
      ctx.strokeRect(c * tile + 2, r * tile + 2, tile - 4, tile - 4);
    }
  }

  const flecks = ["#2c2e38", "#252630", "#3a3d49", "#121318"];
  for (let i = 0; i < 600; i += 1) {
    ctx.fillStyle = flecks[i % flecks.length]!;
    ctx.fillRect((i * 193 + 17) % size, (i * 347 + 53) % size, 3 + (i % 4), 2 + (i % 3));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createMonitorCodeTexture(
  status: T3ThreadStatus | null,
  brand: AgentBrand,
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#080a0f";
  ctx.fillRect(0, 0, 512, 288);

  ctx.fillStyle = "#131620";
  ctx.fillRect(0, 0, 512, 30);
  ctx.fillStyle = "#ef4444";
  ctx.beginPath();
  ctx.arc(18, 15, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f59e0b";
  ctx.beginPath();
  ctx.arc(34, 15, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#22c55e";
  ctx.beginPath();
  ctx.arc(50, 15, 5, 0, Math.PI * 2);
  ctx.fill();

  const brandHex =
    brand === "claude"
      ? "#d97757"
      : brand === "codex"
        ? "#10a37f"
        : brand === "gemini"
          ? "#60a5fa"
          : "#38bdf8";

  const accent =
    status === "running" || status === "starting" || status === "preparing"
      ? brandHex
      : status === "completed"
        ? "#34d399"
        : status === "waiting" || status === "queued"
          ? "#fbbf24"
          : status === "failed"
            ? "#f87171"
            : "#71717a";

  ctx.fillStyle = "#0e1118";
  ctx.fillRect(0, 30, 82, 258);
  for (let i = 0; i < 7; i += 1) {
    ctx.fillStyle = i === 1 ? accent : "#272a36";
    ctx.fillRect(14, 48 + i * 28, 52, 8);
  }

  const lineColors = [accent, "#e4e4e7", "#a78bfa", "#34d399", "#94a3b8", brandHex, "#f4f4f5"];
  for (let i = 0; i < 11; i += 1) {
    const indent = (i % 3) * 24;
    const width = 96 + ((i * 87) % 240);
    ctx.fillStyle = lineColors[i % lineColors.length]!;
    ctx.fillRect(102 + indent, 48 + i * 20, Math.min(384 - indent, width), 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.56)");
  grad.addColorStop(0.55, "rgba(0, 0, 0, 0.22)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function statusMeta(status: T3ThreadStatus | null): {
  label: string;
  statusClass: string;
  glowHex: number;
  emissiveIntensity: number;
} {
  switch (status) {
    case "running":
    case "starting":
    case "preparing":
      return {
        label: "Working",
        statusClass: "is-working",
        glowHex: 0x38bdf8,
        emissiveIntensity: 1.0,
      };
    case "completed":
      return {
        label: "Done",
        statusClass: "is-done",
        glowHex: 0x10b981,
        emissiveIntensity: 0.78,
      };
    case "waiting":
    case "queued":
      return {
        label: "Waiting",
        statusClass: "is-waiting",
        glowHex: 0xf59e0b,
        emissiveIntensity: 0.68,
      };
    case "failed":
      return {
        label: "Error",
        statusClass: "is-failed",
        glowHex: 0xef4444,
        emissiveIntensity: 0.85,
      };
    default:
      return {
        label: "Idle",
        statusClass: "is-idle",
        glowHex: 0x52525b,
        emissiveIntensity: 0.42,
      };
  }
}

function createGeminiStarGeometry(radius: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, radius);
  s.quadraticCurveTo(radius * 0.16, radius * 0.16, radius, 0);
  s.quadraticCurveTo(radius * 0.16, -radius * 0.16, 0, -radius);
  s.quadraticCurveTo(-radius * 0.16, -radius * 0.16, -radius, 0);
  s.quadraticCurveTo(-radius * 0.16, radius * 0.16, 0, radius);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -0.025);
  return geo;
}

function createProviderBrandEmblem(brand: AgentBrand): THREE.Group {
  const g = new THREE.Group();
  if (brand === "claude") {
    const rayMat = new THREE.MeshStandardMaterial({
      color: 0xf29f7e,
      emissive: 0xd97757,
      emissiveIntensity: 1.25,
      roughness: 0.25,
    });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), rayMat);
    g.add(core);
    const rayGeo = new THREE.CapsuleGeometry(0.028, 0.18, 4, 8);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const ray = new THREE.Mesh(rayGeo, rayMat);
      ray.position.set(Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0);
      ray.rotation.z = a - Math.PI / 2;
      g.add(ray);
    }
    return g;
  }

  if (brand === "codex") {
    const knotMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x10a37f,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });
    const petalGeo = new THREE.TorusGeometry(0.11, 0.025, 8, 16);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const petal = new THREE.Mesh(petalGeo, knotMat);
      petal.position.set(Math.cos(a) * 0.095, Math.sin(a) * 0.095, 0);
      petal.rotation.y = 0.25;
      g.add(petal);
    }
    return g;
  }

  if (brand === "gemini") {
    const starMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: 0x6366f1,
      emissiveIntensity: 1.45,
      roughness: 0.15,
      metalness: 0.25,
    });
    const star = new THREE.Mesh(createGeminiStarGeometry(0.24), starMat);
    g.add(star);
    const miniStar = new THREE.Mesh(
      createGeminiStarGeometry(0.1),
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xc084fc,
        emissiveIntensity: 1.35,
      }),
    );
    miniStar.position.set(0.2, 0.16, 0.04);
    g.add(miniStar);
    return g;
  }

  const orb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.15, 0),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.1,
    }),
  );
  g.add(orb);
  return g;
}

function createErgoChair(): THREE.Group {
  const g = new THREE.Group();
  const alu = new THREE.MeshStandardMaterial({ color: 0xa1a1aa, metalness: 0.82, roughness: 0.24 });
  const meshMat = new THREE.MeshStandardMaterial({ color: 0x1c1c22, roughness: 0.72 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x27272f, roughness: 0.42 });

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.42, 10), alu);
  stem.position.y = 0.27;
  g.add(stem);

  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.36, 8), alu);
    spoke.rotation.z = Math.PI / 2;
    spoke.rotation.y = a;
    spoke.position.set(Math.cos(a) * 0.18, 0.08, Math.sin(a) * 0.18);
    g.add(spoke);
    const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.035, 8), frameMat);
    caster.rotation.z = Math.PI / 2;
    caster.position.set(Math.cos(a) * 0.34, 0.036, Math.sin(a) * 0.34);
    g.add(caster);
  }

  const seat = new THREE.Mesh(createBeveledSlab(0.8, 0.76, 0.11, 0.2), meshMat);
  seat.position.set(0, 0.46, 0.02);
  seat.castShadow = true;
  g.add(seat);

  const backFrame = new THREE.Mesh(createBeveledSlab(0.76, 0.09, 0.82, 0.16), frameMat);
  backFrame.position.set(0, 0.58, -0.35);
  backFrame.rotation.x = -0.1;
  backFrame.castShadow = true;
  g.add(backFrame);

  const headrest = new THREE.Mesh(createBeveledSlab(0.46, 0.08, 0.2, 0.08), meshMat);
  headrest.position.set(0, 1.44, -0.42);
  g.add(headrest);

  for (const sx of [-0.42, 0.42]) {
    const armPost = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.26, 0.06), frameMat);
    armPost.position.set(sx, 0.62, -0.02);
    g.add(armPost);
    const armPad = new THREE.Mesh(createBeveledSlab(0.11, 0.44, 0.045, 0.04), meshMat);
    armPad.position.set(sx, 0.74, 0.02);
    g.add(armPad);
  }

  return g;
}

function createArchitectLamp(): THREE.Group {
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4a359, metalness: 0.85, roughness: 0.22 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.045, 16), brass);
  base.position.y = 0.022;
  g.add(base);

  const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.36, 8), brass);
  lower.position.set(0, 0.2, -0.05);
  lower.rotation.x = -0.25;
  g.add(lower);

  const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.34, 8), brass);
  upper.position.set(0, 0.48, 0.04);
  upper.rotation.x = 0.42;
  g.add(upper);

  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.16, 16, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xfff3d6,
      emissive: 0xffc978,
      emissiveIntensity: 1.35,
      roughness: 0.28,
      side: THREE.DoubleSide,
    }),
  );
  shade.position.set(0, 0.56, 0.16);
  shade.rotation.x = 0.38;
  g.add(shade);

  return g;
}

function buildWorkstation(
  zone: OfficeZone,
  isMain: boolean,
  anisotropy: number,
  labels: WorldLabelAnchor[],
): {
  group: THREE.Group;
  rig: AnimatedAgentRig;
} {
  const group = new THREE.Group();
  const cx = toWorldX(zone.rect.x + zone.rect.w / 2);
  const cz = toWorldZ(zone.rect.y + zone.rect.h / 2);
  const zw = zone.rect.w * WORLD_SCALE;
  const zd = zone.rect.h * WORLD_SCALE;

  group.position.set(cx, 0, cz);

  const brand = detectAgentBrand(zone.provider, zone.subtitle);
  const meta = statusMeta(zone.status);
  const floorGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(zone.accentColor),
    transparent: true,
    opacity: 0.05,
    depthWrite: false,
  });
  const padGeo = createRoundedRectShape(zw - 0.35, zd - 0.35, 0.35);
  const floorPad = new THREE.Mesh(new THREE.ShapeGeometry(padGeo), floorGlowMat);
  floorPad.rotation.x = -Math.PI / 2;
  floorPad.position.y = 0.02;
  group.add(floorPad);

  if (isMain) {
    const slatW = Math.min(zw - 0.6, 6.0);
    const felt = new THREE.Mesh(
      new THREE.BoxGeometry(slatW + 0.2, 1.82, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.95 }),
    );
    felt.position.set(0, 0.91, -zd / 2 + 0.08);
    group.add(felt);

    const count = Math.floor(slatW / 0.24);
    const slatGeo = new THREE.BoxGeometry(0.11, 1.76, 0.07);
    const slatMat = new THREE.MeshStandardMaterial({ color: 0x7d5232, roughness: 0.48 });
    const inst = new THREE.InstancedMesh(slatGeo, slatMat, count);
    inst.castShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i += 1) {
      dummy.position.set(-slatW / 2 + 0.12 + i * 0.24, 0.91, -zd / 2 + 0.14);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  } else {
    const acousticMat = new THREE.MeshStandardMaterial({ color: 0x262830, roughness: 0.88 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x52525b, metalness: 0.6, roughness: 0.3 });
    const h = 1.28;
    const t = 0.1;

    const back = new THREE.Mesh(createBeveledSlab(zw - 0.16, t, h, 0.04), acousticMat);
    back.position.set(0, 0, -zd / 2 + 0.1);
    back.castShadow = true;
    back.receiveShadow = true;
    group.add(back);

    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(zw - 0.16, 0.04, t + 0.02), trimMat);
    backTrim.position.set(0, h + 0.02, -zd / 2 + 0.1);
    group.add(backTrim);

    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(createBeveledSlab(t, zd * 0.68, h, 0.04), acousticMat);
      panel.position.set(side * (zw / 2 - 0.1), 0, -zd * 0.14);
      panel.castShadow = true;
      panel.receiveShadow = true;
      group.add(panel);
    }
  }

  const deskW = isMain ? Math.min(zw - 1.4, 5.2) : Math.min(zw - 0.9, 3.1);
  const deskD = isMain ? 1.54 : 1.2;
  const deskY = 0.88;
  const deskZ = isMain ? 0.56 : 0.42;

  const walnutMat = new THREE.MeshStandardMaterial({
    color: isMain ? 0x875a38 : 0x996944,
    roughness: 0.38,
    metalness: 0.05,
  });
  const metalLegMat = new THREE.MeshStandardMaterial({
    color: 0x18181c,
    metalness: 0.72,
    roughness: 0.28,
  });

  const deskTop = new THREE.Mesh(createBeveledSlab(deskW, deskD, 0.095, 0.14), walnutMat);
  deskTop.position.set(0, deskY, deskZ);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  group.add(deskTop);

  const deskMat = new THREE.Mesh(
    createBeveledSlab(Math.min(deskW - 1.2, 2.3), 0.78, 0.012, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x131317, roughness: 0.85 }),
  );
  deskMat.position.set(0, deskY + 0.095, deskZ - 0.12);
  group.add(deskMat);

  for (const lx of [-deskW / 2 + 0.26, deskW / 2 - 0.26]) {
    const frameFoot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, deskD - 0.28), metalLegMat);
    frameFoot.position.set(lx, 0.025, deskZ);
    group.add(frameFoot);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, deskY, 0.07), metalLegMat);
    leg.position.set(lx, deskY / 2, deskZ);
    leg.castShadow = true;
    group.add(leg);
  }

  const screenTex = createMonitorCodeTexture(zone.status, brand, anisotropy);
  const monitorMaterials: THREE.MeshStandardMaterial[] = [];
  const monitorOffsets = isMain ? [-0.78, 0.78] : [0];
  const aluChassisMat = new THREE.MeshStandardMaterial({
    color: 0x2c2e38,
    roughness: 0.26,
    metalness: 0.72,
  });
  const bezelFaceMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.22 });

  for (const mx of monitorOffsets) {
    const monW = isMain ? 1.32 : 1.08;
    const monH = 0.74;
    const monGroup = new THREE.Group();
    monGroup.position.set(mx, deskY + 0.62, deskZ + 0.22);
    if (isMain) {
      monGroup.rotation.y = mx < 0 ? 0.18 : -0.18;
    }

    const backChassis = new THREE.Mesh(new THREE.BoxGeometry(monW, monH, 0.04), aluChassisMat);
    backChassis.castShadow = true;
    monGroup.add(backChassis);

    const frontBezel = new THREE.Mesh(new THREE.BoxGeometry(monW - 0.02, monH - 0.02, 0.015), bezelFaceMat);
    frontBezel.position.set(0, 0, -0.024);
    monGroup.add(frontBezel);

    const screenMat = new THREE.MeshStandardMaterial({
      map: screenTex,
      emissiveMap: screenTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: meta.emissiveIntensity,
      roughness: 0.14,
    });
    monitorMaterials.push(screenMat);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(monW - 0.09, monH - 0.09), screenMat);
    screen.position.set(0, 0, -0.036);
    screen.rotation.y = Math.PI;
    monGroup.add(screen);

    const rearGlow = new THREE.Mesh(
      new THREE.CircleGeometry(0.06, 14),
      new THREE.MeshStandardMaterial({
        color: brand === "claude" ? 0xd97757 : brand === "codex" ? 0x10a37f : 0x60a5fa,
        emissive: brand === "claude" ? 0xd97757 : brand === "codex" ? 0x10a37f : 0x60a5fa,
        emissiveIntensity: 0.85,
      }),
    );
    rearGlow.position.set(0, 0.04, 0.022);
    monGroup.add(rearGlow);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.42, 10), metalLegMat);
    arm.position.set(0, -0.34, 0.04);
    monGroup.add(arm);
    group.add(monGroup);
  }

  const keyboard = new THREE.Mesh(
    createBeveledSlab(0.88, 0.3, 0.032, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x222228, roughness: 0.42 }),
  );
  keyboard.position.set(-0.08, deskY + 0.105, deskZ - 0.22);
  group.add(keyboard);

  const mouse = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.055, 0.08, 6, 10),
    new THREE.MeshStandardMaterial({ color: 0x27272f, roughness: 0.32 }),
  );
  mouse.rotation.x = Math.PI / 2;
  mouse.scale.set(1, 1, 0.55);
  mouse.position.set(0.58, deskY + 0.12, deskZ - 0.22);
  group.add(mouse);

  if (isMain) {
    const lamp = createArchitectLamp();
    lamp.position.set(-deskW / 2 + 0.42, deskY + 0.1, deskZ + 0.18);
    lamp.rotation.y = 0.55;
    group.add(lamp);
  }

  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.075, 0.17, 14),
    new THREE.MeshStandardMaterial({ color: 0xe7dfd3, roughness: 0.25 }),
  );
  mug.position.set(deskW / 2 - 0.38, deskY + 0.18, deskZ - 0.14);
  group.add(mug);

  const seatZ = deskZ - 0.96;
  const chair = createErgoChair();
  chair.position.set(0, 0, seatZ);
  group.add(chair);

  const agentRoot = new THREE.Group();
  const agentScale = isMain ? 1.0 : 0.88;
  agentRoot.scale.setScalar(agentScale);
  agentRoot.position.set(0, 0.58, seatZ + 0.04);

  const brandBodyHex =
    brand === "claude"
      ? 0xd97757
      : brand === "codex"
        ? 0x18181b
        : brand === "gemini"
          ? 0x4f46e5
          : new THREE.Color(zone.accentColor).getHex();
  const brandHeadHex =
    brand === "claude"
      ? 0xf7e7dc
      : brand === "codex"
        ? 0xf4f4f5
        : brand === "gemini"
          ? 0xeef2ff
          : 0xf1f5f9;
  const brandAccentHex =
    brand === "claude"
      ? 0xffb08f
      : brand === "codex"
        ? 0x10a37f
        : brand === "gemini"
          ? 0x60a5fa
          : meta.glowHex;

  const torsoPts = [
    new THREE.Vector2(0.0, 0.08),
    new THREE.Vector2(0.24, 0.1),
    new THREE.Vector2(0.29, 0.28),
    new THREE.Vector2(0.27, 0.56),
    new THREE.Vector2(0.22, 0.68),
    new THREE.Vector2(0.0, 0.7),
  ];
  const bodyMat = new THREE.MeshStandardMaterial({
    color: brandBodyHex,
    roughness: 0.42,
    metalness: brand === "codex" ? 0.35 : 0.08,
  });
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 18), bodyMat);
  torso.castShadow = true;
  agentRoot.add(torso);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.055, 8, 18),
    new THREE.MeshStandardMaterial({ color: brandAccentHex, roughness: 0.36 }),
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.66;
  agentRoot.add(collar);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.96, 0);
  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 20, 16),
    new THREE.MeshStandardMaterial({ color: brandHeadHex, roughness: 0.28 }),
  );
  headMesh.scale.set(1.06, 0.96, 1.0);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  if (brand === "claude") {
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x261a14, roughness: 0.15 });
    for (const ex of [-0.095, 0.095]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), eyeMat);
      eye.position.set(ex, 0.02, 0.255);
      headGroup.add(eye);
    }
    const beret = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.29, 0.1, 18),
      new THREE.MeshStandardMaterial({ color: 0xd97757, roughness: 0.55 }),
    );
    beret.position.set(0, 0.22, -0.02);
    beret.rotation.x = -0.15;
    headGroup.add(beret);
  } else {
    const visor = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.085, 0.26, 8, 14),
      new THREE.MeshStandardMaterial({
        color: 0x09090b,
        emissive: brandAccentHex,
        emissiveIntensity: meta.emissiveIntensity * 0.95,
        roughness: 0.1,
      }),
    );
    visor.rotation.z = Math.PI / 2;
    visor.position.set(0, 0.02, 0.215);
    headGroup.add(visor);
  }

  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.295, 0.03, 8, 20, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.55 }),
  );
  band.position.y = 0.03;
  headGroup.add(band);

  for (const sx of [-0.3, 0.3]) {
    const earcup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.088, 0.068, 12),
      new THREE.MeshStandardMaterial({ color: brandAccentHex, roughness: 0.28, metalness: 0.3 }),
    );
    earcup.rotation.z = Math.PI / 2;
    earcup.position.set(sx, 0.02, 0);
    headGroup.add(earcup);
  }

  const brandEmblem = createProviderBrandEmblem(brand);
  brandEmblem.position.set(0, 0.58, 0);
  headGroup.add(brandEmblem);

  agentRoot.add(headGroup);

  const armMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(brandBodyHex).multiplyScalar(0.88),
    roughness: 0.44,
  });
  const makeAgentArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.33, 0.56, 0.04);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.28, 6, 10), armMat);
    arm.position.set(0, -0.18, 0.1);
    pivot.add(arm);
    return pivot;
  };

  const leftArm = makeAgentArm(-1);
  const rightArm = makeAgentArm(1);
  agentRoot.add(leftArm, rightArm);
  group.add(agentRoot);

  let workHalo: THREE.Group | null = null;
  const isWorking =
    zone.status === "running" || zone.status === "starting" || zone.status === "preparing";
  if (isWorking) {
    workHalo = new THREE.Group();
    workHalo.position.set(0, 2.38, seatZ);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.03, 8, 24),
      new THREE.MeshStandardMaterial({
        color: brandAccentHex,
        emissive: brandAccentHex,
        emissiveIntensity: 1.4,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    workHalo.add(ring);
    const orbGeo = new THREE.SphereGeometry(0.065, 10, 10);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: brandAccentHex,
      emissiveIntensity: 1.8,
    });
    for (let k = 0; k < 3; k += 1) {
      const angle = (k / 3) * Math.PI * 2;
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.set(Math.cos(angle) * 0.46, 0.05, Math.sin(angle) * 0.46);
      workHalo.add(orb);
    }
    group.add(workHalo);
  }

  let doneRing: THREE.Mesh | null = null;
  if (zone.status === "completed") {
    doneRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.4, 0.036, 8, 24),
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 1.3,
      }),
    );
    doneRing.rotation.x = Math.PI / 2;
    doneRing.position.set(0, 2.32, seatZ);
    group.add(doneRing);
  }

  labels.push({
    id: `status:${zone.id}`,
    kind: "status",
    text: meta.label,
    statusClass: meta.statusClass,
    x: cx,
    y: 2.82,
    z: cz + seatZ,
  });

  if (!isMain) {
    const shortTitle = zone.label.length > 18 ? `${zone.label.slice(0, 17)}…` : zone.label;
    labels.push({
      id: `sub:${zone.id}`,
      kind: "subagent",
      text: shortTitle,
      color: zone.accentColor,
      x: cx,
      y: 1.75,
      z: cz + deskZ + 0.55,
    });
  }

  return {
    group,
    rig: {
      zoneId: zone.id,
      status: zone.status,
      root: agentRoot,
      head: headGroup,
      leftArm,
      rightArm,
      brandEmblem,
      monitorMaterials,
      workHalo,
      doneRing,
      floorGlowMat,
    },
  };
}

function addArchitecturalGlassWalls(
  group: THREE.Group,
  room: {
    x: number;
    z: number;
    w: number;
    d: number;
    doorX: number;
    doorW: number;
    doorOnBottom: boolean;
  },
  mats: {
    baseMat: THREE.MeshStandardMaterial;
    capWoodMat: THREE.MeshStandardMaterial;
    mullionMat: THREE.MeshStandardMaterial;
    glassMat: THREE.MeshStandardMaterial;
    doorLightMat: THREE.MeshStandardMaterial;
  },
): void {
  const t = 0.14;
  const lowH = 0.48;
  const glassH = 1.56;
  const totalH = lowH + glassH;

  const addSegment = (cx: number, cz: number, sx: number, sz: number) => {
    if (sx <= 0.05 && sz <= 0.05) return;
    const base = new THREE.Mesh(new THREE.BoxGeometry(sx, lowH, sz), mats.baseMat);
    base.position.set(cx, lowH / 2, cz);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(sx + 0.03, 0.045, sz + 0.03),
      mats.capWoodMat,
    );
    cap.position.set(cx, lowH + 0.022, cz);
    group.add(cap);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.97, glassH, sz * 0.97), mats.glassMat);
    glass.position.set(cx, lowH + glassH / 2, cz);
    group.add(glass);

    const header = new THREE.Mesh(
      new THREE.BoxGeometry(sx + 0.02, 0.08, sz + 0.02),
      mats.mullionMat,
    );
    header.position.set(cx, totalH + 0.04, cz);
    group.add(header);

    const isHorizontal = sx > sz;
    const span = isHorizontal ? sx : sz;
    const divs = Math.floor(span / 2.6);
    for (let i = 1; i < divs; i += 1) {
      const offset = -span / 2 + (i * span) / divs;
      const mullion = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, glassH, 0.055),
        mats.mullionMat,
      );
      mullion.position.set(
        isHorizontal ? cx + offset : cx,
        lowH + glassH / 2,
        isHorizontal ? cz : cz + offset,
      );
      group.add(mullion);
    }
  };

  const left = room.x;
  const right = room.x + room.w;
  const top = room.z;
  const bottom = room.z + room.d;

  addSegment(left, top + room.d / 2, t, room.d);
  addSegment(right, top + room.d / 2, t, room.d);

  const doorLeft = room.doorX;
  const doorRight = room.doorX + room.doorW;
  const doorZ = room.doorOnBottom ? bottom : top;

  if (room.doorOnBottom) {
    addSegment(left + room.w / 2, top, room.w, t);
    const seg1W = Math.max(0, doorLeft - left);
    const seg2W = Math.max(0, right - doorRight);
    if (seg1W > 0.1) addSegment(left + seg1W / 2, bottom, seg1W, t);
    if (seg2W > 0.1) addSegment(doorRight + seg2W / 2, bottom, seg2W, t);
  } else {
    addSegment(left + room.w / 2, bottom, room.w, t);
    const seg1W = Math.max(0, doorLeft - left);
    const seg2W = Math.max(0, right - doorRight);
    if (seg1W > 0.1) addSegment(left + seg1W / 2, top, seg1W, t);
    if (seg2W > 0.1) addSegment(doorRight + seg2W / 2, top, seg2W, t);
  }

  for (const jx of [doorLeft, doorRight]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.11, totalH + 0.08, 0.16), mats.mullionMat);
    jamb.position.set(jx, (totalH + 0.08) / 2, doorZ);
    jamb.castShadow = true;
    group.add(jamb);
  }
  const lintel = new THREE.Mesh(
    new THREE.BoxGeometry(room.doorW + 0.12, 0.09, 0.17),
    mats.mullionMat,
  );
  lintel.position.set(doorLeft + room.doorW / 2, totalH + 0.04, doorZ);
  group.add(lintel);

  const doorStrip = new THREE.Mesh(
    new THREE.BoxGeometry(room.doorW - 0.35, 0.024, 0.04),
    mats.doorLightMat,
  );
  doorStrip.position.set(doorLeft + room.doorW / 2, totalH - 0.01, doorZ);
  group.add(doorStrip);

  const postGeo = new THREE.CylinderGeometry(0.1, 0.1, totalH + 0.1, 10);
  for (const [px, pz] of [
    [left, top],
    [right, top],
    [left, bottom],
    [right, bottom],
  ]) {
    const post = new THREE.Mesh(postGeo, mats.mullionMat);
    post.position.set(px!, (totalH + 0.1) / 2, pz!);
    post.castShadow = true;
    group.add(post);
  }
}

export function buildOfficeWorld3D(layout: OfficeLayout, maxAnisotropy = 8): BuiltOfficeWorld {
  const root = new THREE.Group();
  const agentRigs: AnimatedAgentRig[] = [];
  const zoneFloorMats = new Map<string, THREE.MeshBasicMaterial>();
  const labels: WorldLabelAnchor[] = [];

  const parquet = createHerringboneParquetTextures(maxAnisotropy);
  const basaltTex = createHallwayBasaltTexture(maxAnisotropy);

  const totalW = layout.width * WORLD_SCALE;
  const totalD = layout.height * WORLD_SCALE;

  const exterior = buildExteriorWorld(totalW, totalD, maxAnisotropy);
  root.add(exterior.root);

  const plinth = new THREE.Mesh(
    createBeveledSlab(totalW + 2.4, totalD + 2.4, 0.42, 0.6),
    new THREE.MeshStandardMaterial({ color: 0x16171d, roughness: 0.62 }),
  );
  plinth.position.set(totalW / 2, -0.48, totalD / 2);
  plinth.receiveShadow = true;
  root.add(plinth);

  const hw = layout.hallwayRect;
  const hallW = hw.w * WORLD_SCALE;
  const hallD = hw.h * WORLD_SCALE;
  const hallCX = toWorldX(hw.x + hw.w / 2);
  const hallCZ = toWorldZ(hw.y + hw.h / 2);

  const hallTex = basaltTex.clone();
  hallTex.needsUpdate = true;
  hallTex.repeat.set(Math.max(2, hallW / 4.0), Math.max(1, hallD / 4.0));

  const hallFloor = new THREE.Mesh(
    createBeveledSlab(hallW, hallD, 0.14, 0.25),
    new THREE.MeshStandardMaterial({ map: hallTex, roughness: 0.36, metalness: 0.14 }),
  );
  hallFloor.position.set(hallCX, -0.14, hallCZ);
  hallFloor.receiveShadow = true;
  root.add(hallFloor);

  const ledTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xd4a359,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  for (const dz of [-hallD / 2 + 0.12, hallD / 2 - 0.12]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.6, 0.02, 0.045), ledTrimMat);
    strip.position.set(hallCX, 0.015, hallCZ + dz);
    root.add(strip);
  }

  const wallMats = {
    baseMat: new THREE.MeshStandardMaterial({ color: 0x1d1e25, roughness: 0.54 }),
    capWoodMat: new THREE.MeshStandardMaterial({ color: 0x7d5232, roughness: 0.42 }),
    mullionMat: new THREE.MeshStandardMaterial({ color: 0x131419, metalness: 0.72, roughness: 0.26 }),
    glassMat: new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.17,
      roughness: 0.08,
      metalness: 0.12,
    }),
    doorLightMat: new THREE.MeshStandardMaterial({
      color: 0xfff7e6,
      emissive: 0xffd28a,
      emissiveIntensity: 1.4,
    }),
  };

  for (const room of layout.rooms) {
    const rw = room.rect.w * WORLD_SCALE;
    const rd = room.rect.h * WORLD_SCALE;
    const rx = toWorldX(room.rect.x);
    const rz = toWorldZ(room.rect.y);

    const roomWood = parquet.map.clone();
    roomWood.needsUpdate = true;
    roomWood.repeat.set(Math.max(2, rw / 4.2), Math.max(2, rd / 4.2));

    const roomBump = parquet.bump.clone();
    roomBump.needsUpdate = true;
    roomBump.repeat.set(Math.max(2, rw / 4.2), Math.max(2, rd / 4.2));

    const floor = new THREE.Mesh(
      createBeveledSlab(rw, rd, 0.16, 0.25),
      new THREE.MeshStandardMaterial({
        map: roomWood,
        bumpMap: roomBump,
        bumpScale: 0.022,
        roughness: 0.42,
      }),
    );
    floor.position.set(rx + rw / 2, -0.16, rz + rd / 2);
    floor.receiveShadow = true;
    root.add(floor);

    const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
    addArchitecturalGlassWalls(
      root,
      {
        x: rx,
        z: rz,
        w: rw,
        d: rd,
        doorX: toWorldX(room.doorRect.x),
        doorW: room.doorRect.w * WORLD_SCALE,
        doorOnBottom,
      },
      wallMats,
    );

    const doorTitle = room.title.length > 34 ? `${room.title.slice(0, 33)}…` : room.title;
    labels.push({
      id: `room:${room.id}`,
      kind: "room",
      text: doorTitle,
      color: room.ownerColor,
      x: toWorldX(room.doorRect.x + room.doorRect.w / 2),
      y: 2.38,
      z: doorOnBottom ? rz + rd : rz,
    });
  }

  for (const zone of layout.zones) {
    if (zone.kind !== "main_desk" && zone.kind !== "cubicle") continue;
    const { group, rig } = buildWorkstation(zone, zone.kind === "main_desk", maxAnisotropy, labels);
    root.add(group);
    agentRigs.push(rig);
    zoneFloorMats.set(zone.id, rig.floorGlowMat);
  }

  const door = layout.newRoomDoor;
  const dw = door.rect.w * WORLD_SCALE;
  const dd = door.rect.h * WORLD_SCALE;
  const dx = toWorldX(door.rect.x + door.rect.w / 2);
  const dz = toWorldZ(door.rect.y + door.rect.h / 2);

  const portalPad = new THREE.Mesh(
    createBeveledSlab(dw, dd, 0.16, 0.35),
    new THREE.MeshStandardMaterial({
      color: 0x064e3b,
      emissive: 0x10b981,
      emissiveIntensity: 0.34,
      roughness: 0.32,
    }),
  );
  portalPad.position.set(dx, -0.16, dz);
  portalPad.receiveShadow = true;
  root.add(portalPad);

  const newRoomSpinner = new THREE.Group();
  newRoomSpinner.position.set(dx, 1.45, dz);
  const plusMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 0.9,
    roughness: 0.18,
  });
  const bar1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.68, 6, 12), plusMat);
  const bar2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.68, 6, 12), plusMat);
  bar2.rotation.z = Math.PI / 2;
  newRoomSpinner.add(bar1, bar2);
  root.add(newRoomSpinner);

  labels.push({
    id: "portal:connect-t3",
    kind: "portal",
    text: "+ Connect T3",
    x: dx,
    y: 2.38,
    z: dz,
  });

  return {
    root,
    exterior,
    agentRigs,
    newRoomSpinner,
    zoneFloorMats,
    labels,
    dispose() {
      exterior.dispose();
      parquet.map.dispose();
      parquet.bump.dispose();
      basaltTex.dispose();
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (obj.geometry && !disposedGeos.has(obj.geometry)) {
            disposedGeos.add(obj.geometry);
            obj.geometry.dispose();
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (disposedMats.has(mat)) continue;
            disposedMats.add(mat);
            if ("map" in mat && mat.map instanceof THREE.Texture) mat.map.dispose();
            if ("bumpMap" in mat && mat.bumpMap instanceof THREE.Texture) mat.bumpMap.dispose();
            if ("emissiveMap" in mat && mat.emissiveMap instanceof THREE.Texture) {
              mat.emissiveMap.dispose();
            }
            mat.dispose();
          }
        }
      });
    },
  };
}
