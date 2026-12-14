import * as THREE from "three";
import type { OfficeLayout, OfficeRoom, OfficeZone, Rect, T3ThreadStatus } from "@t3-office/protocol";
import { type BuiltExteriorWorld, buildExteriorWorld } from "./exteriorWorld3d.ts";
import {
  type InstanceTransform,
  type ModelKey,
  buildInstancedGLB,
  cloneModel,
  disposeObjectSafe,
  getPbrTextureSet,
  replaceNamedMaterial,
} from "./modelLoader.ts";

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
  if (
    hay.includes("claude") ||
    hay.includes("anthropic") ||
    hay.includes("sonnet") ||
    hay.includes("opus") ||
    hay.includes("haiku") ||
    hay.includes("fable")
  ) {
    return "claude";
  }
  if (
    hay.includes("codex") ||
    hay.includes("openai") ||
    hay.includes("gpt") ||
    hay.includes("astra") ||
    hay.includes("luna") ||
    hay.includes("sol")
  ) {
    return "codex";
  }
  if (
    hay.includes("gemini") ||
    hay.includes("antigravity") ||
    hay.includes("google") ||
    hay.includes("neon") ||
    hay.includes("carbon") ||
    hay.includes("hydrogen")
  ) {
    return "gemini";
  }
  return "generic";
}

export interface WorldLabelAnchor {
  readonly id: string;
  readonly kind: "room" | "status" | "subagent" | "portal";
  readonly text: string;
  readonly locked?: boolean;
  readonly statusClass?: string;
  readonly color?: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface AnimatedAgentRig {
  readonly zoneId: string;
  readonly roomId: string | null;
  readonly isMain: boolean;
  readonly brand: AgentBrand;
  status: T3ThreadStatus | null;
  offline: boolean;
  readonly worldX: number;
  readonly worldZ: number;
  readonly deskWorldX: number;
  readonly deskWorldZ: number;
  readonly baseY: number;
  readonly baseSeatZ: number;
  readonly baseChairZ: number;
  readonly baseRotY: number;
  readonly scootDir: 1 | -1;
  readonly root: THREE.Group;
  readonly chair: THREE.Object3D | null;
  readonly head: THREE.Object3D | null;
  readonly leftArm: THREE.Object3D | null;
  readonly rightArm: THREE.Object3D | null;
  readonly brandEmblem: THREE.Object3D | null;
  readonly monitorMaterials: THREE.MeshStandardMaterial[];
  readonly floorGlowMat: THREE.MeshBasicMaterial;
  readonly borderGlowMat: THREE.MeshBasicMaterial;
  readonly trimGlowMat: THREE.MeshStandardMaterial | null;
  currentRotY: number;
  currentLiftY: number;
  currentScootZ: number;
  lastErrorSmokeAt: number;
}

export interface ZoneHighlightMats {
  readonly floor: THREE.MeshBasicMaterial;
  readonly border: THREE.MeshBasicMaterial;
  readonly trim: THREE.MeshStandardMaterial | null;
}

export interface WorldBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly centerX: number;
  readonly centerZ: number;
}

export interface BuiltOfficeWorld {
  readonly root: THREE.Group;
  readonly exterior: BuiltExteriorWorld;
  readonly bounds: WorldBounds;
  readonly agentRigs: AnimatedAgentRig[];
  readonly newRoomSpinner: THREE.Group;
  readonly zoneHighlights: Map<string, ZoneHighlightMats>;
  readonly labels: WorldLabelAnchor[];
  readonly roomLights: Map<string, { readonly light: THREE.PointLight; offline: boolean }>;
  setWeather(night: number, rain: number, cloudCover: number, timeSec: number): void;
  setNightFactor(night: number): void;
  dispose(): void;
}

export interface DissolvingRoomSnapshot {
  readonly root: THREE.Group;
  readonly materials: Array<{ readonly mat: THREE.Material; readonly baseOpacity: number }>;
  readonly agents: Array<{
    readonly mesh: THREE.Group;
    readonly brand: AgentBrand;
    readonly worldX: number;
    readonly worldZ: number;
    readonly baseY: number;
    readonly isMain: boolean;
  }>;
  beginDissolve(): void;
  dispose(): void;
}

export function createDepartingAgentMesh(brand: AgentBrand, isMain: boolean): THREE.Group {
  const agentGroup = new THREE.Group();
  const model = cloneModel(`agent-${brand}`, { cloneMaterials: true }) ?? createFallbackAgentMesh(brand);
  agentGroup.add(model);
  agentGroup.scale.setScalar(isMain ? 1.12 : 0.96);
  return agentGroup;
}

const monitorTextureCache = new Map<string, THREE.CanvasTexture>();
let monitorOffTextureCache: THREE.CanvasTexture | null = null;

export function getMonitorOffTexture(anisotropy: number): THREE.CanvasTexture {
  if (monitorOffTextureCache) return monitorOffTextureCache;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 72;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 128, 72);
  grad.addColorStop(0, "#0b0e14");
  grad.addColorStop(0.5, "#05070a");
  grad.addColorStop(1, "#030406");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 72);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  monitorOffTextureCache = tex;
  return tex;
}

export function getMonitorCodeTexture(
  status: T3ThreadStatus | null,
  brand: AgentBrand,
  anisotropy: number,
): THREE.CanvasTexture {
  const key = `${brand}:${status ?? "idle"}`;
  const existing = monitorTextureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#090d16";
  ctx.fillRect(0, 0, 512, 288);

  ctx.fillStyle = "#151a26";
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
      ? "#eb8866"
      : brand === "codex"
        ? "#10b981"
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
            : "#94a3b8";

  ctx.fillStyle = "#0f131d";
  ctx.fillRect(0, 30, 88, 258);
  for (let i = 0; i < 7; i += 1) {
    ctx.fillStyle = i === 1 ? accent : "#2c3242";
    ctx.fillRect(14, 48 + i * 28, 58, 9);
  }

  const lineColors = [accent, "#f4f4f5", "#c084fc", "#34d399", "#cbd5e1", brandHex, "#fde68a"];
  for (let i = 0; i < 11; i += 1) {
    const indent = (i % 3) * 24;
    const width = 104 + ((i * 89) % 240);
    ctx.fillStyle = lineColors[i % lineColors.length]!;
    ctx.fillRect(106 + indent, 46 + i * 20, Math.min(384 - indent, width), 9);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  monitorTextureCache.set(key, tex);
  return tex;
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.52)");
  grad.addColorStop(0.55, "rgba(0, 0, 0, 0.2)");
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
        emissiveIntensity: 1.05,
      };
    case "completed":
      return {
        label: "Done",
        statusClass: "is-done",
        glowHex: 0x10b981,
        emissiveIntensity: 0.85,
      };
    case "waiting":
    case "queued":
      return {
        label: "Waiting",
        statusClass: "is-waiting",
        glowHex: 0xf59e0b,
        emissiveIntensity: 0.78,
      };
    case "failed":
      return {
        label: "Failed",
        statusClass: "is-failed",
        glowHex: 0xef4444,
        emissiveIntensity: 0.82,
      };
    default:
      return {
        label: "Idle",
        statusClass: "is-idle",
        glowHex: 0x71717a,
        emissiveIntensity: 0.62,
      };
  }
}

function scaleBoxTopUVs(geo: THREE.BoxGeometry, tileW: number, tileD: number): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  if (!pos || !norm) return;
  for (let i = 0; i < uv.count; i += 1) {
    const ny = norm.getY(i);
    if (ny > 0.5) {
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      uv.setXY(i, px / tileW, pz / tileD);
    }
  }
  uv.needsUpdate = true;
}

function createPerimeterFrame(
  w: number,
  d: number,
  thickness: number,
  mat: THREE.MeshBasicMaterial,
): THREE.Group {
  const frame = new THREE.Group();
  const top = new THREE.Mesh(new THREE.PlaneGeometry(w, thickness), mat);
  top.rotation.x = -Math.PI / 2;
  top.position.set(0, 0, -d / 2 + thickness / 2);

  const bottom = new THREE.Mesh(new THREE.PlaneGeometry(w, thickness), mat);
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.set(0, 0, d / 2 - thickness / 2);

  const left = new THREE.Mesh(new THREE.PlaneGeometry(thickness, Math.max(0.1, d - thickness * 2)), mat);
  left.rotation.x = -Math.PI / 2;
  left.position.set(-w / 2 + thickness / 2, 0, 0);

  const right = new THREE.Mesh(new THREE.PlaneGeometry(thickness, Math.max(0.1, d - thickness * 2)), mat);
  right.rotation.x = -Math.PI / 2;
  right.position.set(w / 2 - thickness / 2, 0, 0);

  frame.add(top, bottom, left, right);
  return frame;
}

function createFallbackAgentMesh(brand: AgentBrand): THREE.Group {
  const g = new THREE.Group();
  const color =
    brand === "claude"
      ? 0xd97757
      : brand === "codex"
        ? 0x10a37f
        : brand === "gemini"
          ? 0x6366f1
          : 0x38bdf8;
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.36, 1),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.4,
    }),
  );
  core.position.y = 0.96;
  core.name = "HeadPivot";
  core.castShadow = true;
  g.add(core);
  return g;
}

function createFallbackMonitor(screenMat: THREE.MeshStandardMaterial): THREE.Group {
  const monGroup = new THREE.Group();
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(1.24, 0.72, 0.045),
    new THREE.MeshStandardMaterial({ color: 0x2c2e38, roughness: 0.28, metalness: 0.7 }),
  );
  chassis.position.set(0, 0.56, 0);
  chassis.castShadow = true;
  monGroup.add(chassis);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.64), screenMat);
  screen.position.set(0, 0.56, 0.028);
  monGroup.add(screen);

  const neck = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.28, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.75, roughness: 0.25 }),
  );
  neck.position.set(0, 0.14, -0.02);
  monGroup.add(neck);
  return monGroup;
}

function buildWorkstation(
  zone: OfficeZone,
  isMain: boolean,
  facingSouth: boolean,
  anisotropy: number,
  labels: WorldLabelAnchor[],
  sharedMats: {
    slatFeltMat: THREE.MeshStandardMaterial;
    slatWoodMat: THREE.MeshStandardMaterial;
    cubicleBackMat: THREE.MeshStandardMaterial;
    deskFallbackMat: THREE.MeshStandardMaterial;
    metalDarkMat: THREE.MeshStandardMaterial;
  },
  deskInstances?: InstanceTransform[],
  offline = false,
): { group: THREE.Group; rig: AnimatedAgentRig } {
  const group = new THREE.Group();
  const zw = zone.rect.w * WORLD_SCALE;
  const zd = zone.rect.h * WORLD_SCALE;
  const cx = toWorldX(zone.rect.x + zone.rect.w / 2);
  const cz = toWorldZ(zone.rect.y + zone.rect.h / 2);
  group.position.set(cx, 0, cz);
  const dir: 1 | -1 = facingSouth ? -1 : 1;

  const brand = detectAgentBrand(zone.provider, zone.subtitle);
  const meta = statusMeta(zone.status);
  const brandAccentHex =
    brand === "claude"
      ? 0xe88664
      : brand === "codex"
        ? 0x10b981
        : brand === "gemini"
          ? 0x60a5fa
          : new THREE.Color(zone.accentColor).getHex();

  const floorGlowMat = new THREE.MeshBasicMaterial({
    color: brandAccentHex,
    transparent: true,
    opacity: 0.05,
    depthWrite: false,
  });
  const floorPad = new THREE.Mesh(new THREE.PlaneGeometry(zw - 0.12, zd - 0.12), floorGlowMat);
  floorPad.rotation.x = -Math.PI / 2;
  floorPad.position.y = 0.018;
  group.add(floorPad);

  const borderGlowMat = new THREE.MeshBasicMaterial({
    color: brandAccentHex,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const borderFrame = createPerimeterFrame(zw - 0.06, zd - 0.06, isMain ? 0.09 : 0.1, borderGlowMat);
  borderFrame.position.y = 0.024;
  group.add(borderFrame);

  let trimGlowMat: THREE.MeshStandardMaterial | null = null;

  if (isMain) {
    const slatW = Math.min(zw - 0.5, 5.2);
    const felt = new THREE.Mesh(
      new THREE.BoxGeometry(slatW + 0.16, 1.72, 0.06),
      sharedMats.slatFeltMat,
    );
    felt.position.set(0, 0.86, dir * (-zd / 2 + 0.08));
    group.add(felt);

    const count = Math.max(4, Math.floor(slatW / 0.24));
    const slatGeo = new THREE.BoxGeometry(0.11, 1.66, 0.05);
    const inst = new THREE.InstancedMesh(slatGeo, sharedMats.slatWoodMat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i += 1) {
      dummy.position.set(-slatW / 2 + 0.12 + i * 0.24, 0.86, dir * (-zd / 2 + 0.13));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  } else {
    const backW = Math.max(1.2, zw - 0.7);
    const backH = 1.18;
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(backW, backH, 0.09),
      sharedMats.cubicleBackMat,
    );
    back.position.set(0, backH / 2, dir * (-zd / 2 + 0.08));
    back.castShadow = true;
    back.receiveShadow = true;
    group.add(back);

    trimGlowMat = new THREE.MeshStandardMaterial({
      color: brandAccentHex,
      emissive: brandAccentHex,
      emissiveIntensity: 0.25,
      roughness: 0.25,
      metalness: 0.3,
    });
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(backW + 0.02, 0.055, 0.11), trimGlowMat);
    topRail.position.set(0, backH + 0.028, dir * (-zd / 2 + 0.08));
    group.add(topRail);
  }

  const deskZ = dir * (-zd / 2 + (isMain ? 1.02 : 0.84));
  const deskTargetW = isMain ? Math.min(zw - 1.4, 4.3) : Math.min(zw - 1.3, 2.75);
  const deskScaleX = deskTargetW / 3.8;
  const deskScaleZ = isMain ? 0.96 : 0.8;
  const deskTopY = 0.84;
  const deskRotY = facingSouth ? Math.PI : 0;

  if (deskInstances) {
    deskInstances.push({
      x: cx,
      y: 0,
      z: cz + deskZ,
      sx: deskScaleX,
      sy: 1,
      sz: deskScaleZ,
      rotY: deskRotY,
    });
  } else {
    const deskModel = cloneModel("desk");
    if (deskModel) {
      deskModel.scale.set(deskScaleX, 1, deskScaleZ);
      deskModel.position.set(0, 0, deskZ);
      deskModel.rotation.y = deskRotY;
      group.add(deskModel);
    } else {
      const fallbackDesk = new THREE.Mesh(
        new THREE.BoxGeometry(deskTargetW, 0.08, 1.2 * deskScaleZ),
        sharedMats.deskFallbackMat,
      );
      fallbackDesk.position.set(0, deskTopY, deskZ);
      fallbackDesk.castShadow = true;
      fallbackDesk.receiveShadow = true;
      group.add(fallbackDesk);
    }
  }

  const screenTex = offline
    ? getMonitorOffTexture(anisotropy)
    : getMonitorCodeTexture(zone.status, brand, anisotropy);
  const monitorMaterials: THREE.MeshStandardMaterial[] = [];
  const monitorOffsets = isMain ? [-0.74, 0.74] : [0];
  const monZ = deskZ - dir * 0.24;

  for (const mx of monitorOffsets) {
    const screenMat = new THREE.MeshStandardMaterial({
      map: screenTex,
      emissiveMap: screenTex,
      emissive: new THREE.Color(offline ? 0x000000 : 0xffffff),
      emissiveIntensity: offline ? 0 : meta.emissiveIntensity,
      roughness: offline ? 0.28 : 0.12,
      metalness: 0.05,
    });
    monitorMaterials.push(screenMat);

    const monModel = cloneModel("monitor", { cloneMaterials: true });
    const monScale = isMain ? 0.96 : 0.84;
    const monRotY = deskRotY + (isMain ? (mx < 0 ? 0.16 : -0.16) * dir : 0);
    if (monModel) {
      replaceNamedMaterial(monModel, "MonitorScreenMat", screenMat);
      monModel.scale.setScalar(monScale);
      monModel.position.set(mx, deskTopY, monZ);
      monModel.rotation.y = monRotY;
      group.add(monModel);
    } else {
      const fallbackMon = createFallbackMonitor(screenMat);
      fallbackMon.scale.setScalar(monScale);
      fallbackMon.position.set(mx, deskTopY, monZ);
      fallbackMon.rotation.y = monRotY;
      group.add(fallbackMon);
    }
  }

  const seatZ = deskZ + dir * (isMain ? 1.12 : 0.92);
  const chairZ = seatZ + dir * 0.18;
  const baseRotY = facingSouth ? 0 : Math.PI;
  const chairModel = cloneModel("ergo-chair");
  if (chairModel) {
    chairModel.scale.setScalar(isMain ? 0.95 : 0.82);
    chairModel.position.set(0, 0, chairZ);
    chairModel.rotation.y = baseRotY;
    group.add(chairModel);
  }

  const agentRoot = new THREE.Group();
  const agentScale = isMain ? 1.12 : 0.96;
  const baseY = 0.04;
  agentRoot.scale.setScalar(agentScale);
  agentRoot.position.set(0, baseY, seatZ);
  agentRoot.rotation.y = baseRotY;
  agentRoot.visible = !offline;

  const modelKey: ModelKey = `agent-${brand}`;
  const agentMesh = cloneModel(modelKey) ?? createFallbackAgentMesh(brand);
  agentRoot.add(agentMesh);

  const head = agentMesh.getObjectByName("HeadPivot") ?? null;
  const leftArm = agentMesh.getObjectByName("LeftArmPivot") ?? null;
  const rightArm = agentMesh.getObjectByName("RightArmPivot") ?? null;
  const brandEmblem = agentMesh.getObjectByName("EmblemPivot") ?? null;

  group.add(agentRoot);

  if (!isMain) {
    const shortTitle = zone.label.length > 20 ? `${zone.label.slice(0, 19)}…` : zone.label;
    labels.push({
      id: `sub:${zone.id}`,
      kind: "subagent",
      text: shortTitle,
      color: zone.accentColor,
      x: cx,
      y: 1.72,
      z: cz + deskZ - dir * 0.15,
    });
  }

  return {
    group,
    rig: {
      zoneId: zone.id,
      roomId: zone.roomId,
      isMain,
      brand,
      status: zone.status,
      offline,
      worldX: cx,
      worldZ: cz + seatZ,
      deskWorldX: cx,
      deskWorldZ: cz + monZ,
      baseY,
      baseSeatZ: seatZ,
      baseChairZ: chairZ,
      baseRotY,
      scootDir: dir,
      root: agentRoot,
      chair: chairModel,
      head,
      leftArm,
      rightArm,
      brandEmblem,
      monitorMaterials,
      floorGlowMat,
      borderGlowMat,
      trimGlowMat,
      currentRotY: baseRotY,
      currentLiftY: 0,
      currentScootZ: 0,
      lastErrorSmokeAt: 0,
    },
  };
}

interface WallBoxSpec {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
}

function buildInstancedBoxes(
  specs: readonly WallBoxSpec[],
  mat: THREE.Material,
  castShadow: boolean,
  receiveShadow: boolean,
): THREE.InstancedMesh | null {
  if (specs.length === 0) return null;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const inst = new THREE.InstancedMesh(geo, mat, specs.length);
  inst.castShadow = castShadow;
  inst.receiveShadow = receiveShadow;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < specs.length; i += 1) {
    const s = specs[i]!;
    dummy.position.set(s.x, s.y, s.z);
    dummy.scale.set(s.sx, s.sy, s.sz);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  return inst;
}

export function buildOfficeWorld3D(
  layout: OfficeLayout,
  maxAnisotropy = 8,
  extraBoundsRects: readonly Rect[] = [],
): BuiltOfficeWorld {
  const root = new THREE.Group();
  const agentRigs: AnimatedAgentRig[] = [];
  const zoneHighlights = new Map<string, ZoneHighlightMats>();
  const labels: WorldLabelAnchor[] = [];

  const oakPbr = getPbrTextureSet("oak_herringbone", maxAnisotropy, true);
  const terrazzoPbr = getPbrTextureSet("hallway_terrazzo", maxAnisotropy, true);

  let bMinX = toWorldX(layout.hallwayRect.x);
  let bMaxX = toWorldX(
    Math.max(
      layout.hallwayRect.x + layout.hallwayRect.w,
      layout.newRoomDoor.rect.x + layout.newRoomDoor.rect.w,
    ),
  );
  let bMinZ = toWorldZ(layout.hallwayRect.y);
  let bMaxZ = toWorldZ(layout.hallwayRect.y + layout.hallwayRect.h);
  for (const room of layout.rooms) {
    bMinX = Math.min(bMinX, toWorldX(room.rect.x));
    bMaxX = Math.max(bMaxX, toWorldX(room.rect.x + room.rect.w));
    bMinZ = Math.min(bMinZ, toWorldZ(room.rect.y));
    bMaxZ = Math.max(bMaxZ, toWorldZ(room.rect.y + room.rect.h));
  }
  for (const r of extraBoundsRects) {
    bMinX = Math.min(bMinX, toWorldX(r.x));
    bMaxX = Math.max(bMaxX, toWorldX(r.x + r.w));
    bMinZ = Math.min(bMinZ, toWorldZ(r.y));
    bMaxZ = Math.max(bMaxZ, toWorldZ(r.y + r.h));
  }
  const footW = Math.max(4, bMaxX - bMinX);
  const footD = Math.max(4, bMaxZ - bMinZ);
  const occW = Math.max(8, footW);
  const occD = Math.max(8, footD);
  const occCX = (bMinX + bMaxX) / 2;
  const occCZ = (bMinZ + bMaxZ) / 2;

  const exterior = buildExteriorWorld(occW, occD, maxAnisotropy, occCX, occCZ);
  root.add(exterior.root);

  const podiumBaseMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e26,
    roughness: 0.72,
    metalness: 0.04,
  });
  const podiumBase = new THREE.Mesh(
    new THREE.BoxGeometry(footW + 0.56, 0.14, footD + 0.56),
    podiumBaseMat,
  );
  podiumBase.position.set(occCX, -0.31, occCZ);
  podiumBase.castShadow = true;
  podiumBase.receiveShadow = true;
  root.add(podiumBase);

  const podiumSlabMat = new THREE.MeshStandardMaterial({
    color: 0xc8c4bc,
    roughness: 0.78,
    metalness: 0.02,
  });
  const podiumSlab = new THREE.Mesh(
    new THREE.BoxGeometry(footW + 0.76, 0.18, footD + 0.76),
    podiumSlabMat,
  );
  podiumSlab.position.set(occCX, -0.17, occCZ);
  podiumSlab.castShadow = true;
  podiumSlab.receiveShadow = true;
  root.add(podiumSlab);

  const hw = layout.hallwayRect;
  const hallW = hw.w * WORLD_SCALE;
  const hallD = hw.h * WORLD_SCALE;
  const hallMinX = toWorldX(hw.x);
  const hallMaxX = hallMinX + hallW;
  const hallMinZ = toWorldZ(hw.y);
  const hallMaxZ = hallMinZ + hallD;
  const hallCX = hallMinX + hallW / 2;
  const hallCZ = hallMinZ + hallD / 2;

  const hallGeo = new THREE.BoxGeometry(hallW, 0.08, hallD);
  scaleBoxTopUVs(hallGeo, 3.8, 3.8);
  const hallMat = new THREE.MeshStandardMaterial({
    color: 0xd8dde5,
    map: terrazzoPbr.map,
    normalMap: terrazzoPbr.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: terrazzoPbr.roughnessMap,
    roughness: 0.72,
    metalness: 0.05,
  });
  const hallFloor = new THREE.Mesh(hallGeo, hallMat);
  hallFloor.position.set(hallCX, -0.04, hallCZ);
  hallFloor.receiveShadow = true;
  root.add(hallFloor);

  const sharedRoomFloorMat = new THREE.MeshStandardMaterial({
    map: oakPbr.map,
    normalMap: oakPbr.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: oakPbr.roughnessMap,
    roughness: 0.62,
    metalness: 0.03,
  });

  const baseSpecs: WallBoxSpec[] = [];
  const capSpecs: WallBoxSpec[] = [];
  const glassSpecs: WallBoxSpec[] = [];
  const mullionSpecs: WallBoxSpec[] = [];
  const doorLightSpecs: WallBoxSpec[] = [];

  const t = 0.14;
  const lowH = 0.46;
  const glassH = 1.54;
  const totalH = lowH + glassH;

  const pushWallSeg = (cx: number, cz: number, sx: number, sz: number) => {
    if (sx <= 0.05 && sz <= 0.05) return;
    const isHorizontal = sx > sz;
    baseSpecs.push({ x: cx, y: lowH / 2, z: cz, sx, sy: lowH, sz });
    capSpecs.push({ x: cx, y: lowH + 0.022, z: cz, sx: sx + 0.03, sy: 0.044, sz: sz + 0.03 });
    glassSpecs.push({
      x: cx,
      y: lowH + glassH / 2,
      z: cz,
      sx: isHorizontal ? sx : Math.max(0.03, sx * 0.36),
      sy: glassH,
      sz: isHorizontal ? Math.max(0.03, sz * 0.36) : sz,
    });
    mullionSpecs.push({
      x: cx,
      y: totalH + 0.04,
      z: cz,
      sx: sx + 0.02,
      sy: 0.08,
      sz: sz + 0.02,
    });
    const span = isHorizontal ? sx : sz;
    const divs = Math.floor(span / 2.8);
    for (let i = 1; i < divs; i += 1) {
      const offset = -span / 2 + (i * span) / divs;
      mullionSpecs.push({
        x: isHorizontal ? cx + offset : cx,
        y: lowH + glassH / 2,
        z: isHorizontal ? cz : cz + offset,
        sx: 0.055,
        sy: glassH,
        sz: 0.055,
      });
    }
  };

  const cornerKeys = new Set<string>();
  const pushCornerColumn = (px: number, pz: number) => {
    const key = `${px.toFixed(2)},${pz.toFixed(2)}`;
    if (cornerKeys.has(key)) return;
    cornerKeys.add(key);
    mullionSpecs.push({
      x: px,
      y: (totalH + 0.1) / 2,
      z: pz,
      sx: 0.18,
      sy: totalH + 0.1,
      sz: 0.18,
    });
  };

  const northRoomCutouts: Array<readonly [number, number]> = [];
  const southRoomCutouts: Array<readonly [number, number]> = [];

  for (const room of layout.rooms) {
    const rw = room.rect.w * WORLD_SCALE;
    const rd = room.rect.h * WORLD_SCALE;
    const rx = toWorldX(room.rect.x);
    const rz = toWorldZ(room.rect.y);

    const floorGeo = new THREE.BoxGeometry(rw, 0.084, rd);
    scaleBoxTopUVs(floorGeo, 3.6, 3.6);
    const floor = new THREE.Mesh(floorGeo, sharedRoomFloorMat);
    floor.position.set(rx + rw / 2, -0.038, rz + rd / 2);
    floor.receiveShadow = true;
    root.add(floor);

    const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
    const doorX = toWorldX(room.doorRect.x);
    const doorW = room.doorRect.w * WORLD_SCALE;
    const left = rx;
    const right = rx + rw;
    const top = rz;
    const bottom = rz + rd;
    const doorLeft = doorX;
    const doorRight = doorX + doorW;
    const doorZ = doorOnBottom ? bottom : top;

    pushWallSeg(left, top + rd / 2, t, rd);
    pushWallSeg(right, top + rd / 2, t, rd);

    if (doorOnBottom) {
      pushWallSeg(left + rw / 2, top, rw, t);
      const seg1W = Math.max(0, doorLeft - left);
      const seg2W = Math.max(0, right - doorRight);
      if (seg1W > 0.1) pushWallSeg(left + seg1W / 2, bottom, seg1W, t);
      if (seg2W > 0.1) pushWallSeg(doorRight + seg2W / 2, bottom, seg2W, t);
    } else {
      pushWallSeg(left + rw / 2, bottom, rw, t);
      const seg1W = Math.max(0, doorLeft - left);
      const seg2W = Math.max(0, right - doorRight);
      if (seg1W > 0.1) pushWallSeg(left + seg1W / 2, top, seg1W, t);
      if (seg2W > 0.1) pushWallSeg(doorRight + seg2W / 2, top, seg2W, t);
    }

    for (const jx of [doorLeft, doorRight]) {
      mullionSpecs.push({ x: jx, y: (totalH + 0.08) / 2, z: doorZ, sx: 0.11, sy: totalH + 0.08, sz: 0.16 });
    }
    mullionSpecs.push({
      x: doorLeft + doorW / 2,
      y: totalH + 0.04,
      z: doorZ,
      sx: doorW + 0.12,
      sy: 0.09,
      sz: 0.17,
    });
    doorLightSpecs.push({
      x: doorLeft + doorW / 2,
      y: totalH - 0.01,
      z: doorZ,
      sx: Math.max(0.4, doorW - 0.35),
      sy: 0.024,
      sz: 0.04,
    });
    if (bottom >= hallMinZ - 1.4 && bottom <= hallMinZ + 0.4) {
      northRoomCutouts.push([left, right]);
    }
    if (top >= hallMaxZ - 0.4 && top <= hallMaxZ + 1.4) {
      southRoomCutouts.push([left, right]);
    }

    for (const [px, pz] of [
      [left, top],
      [right, top],
      [left, bottom],
      [right, bottom],
    ] as const) {
      pushCornerColumn(px, pz);
    }

    const doorTitle = room.title.length > 34 ? `${room.title.slice(0, 33)}…` : room.title;
    labels.push({
      id: `room:${room.id}`,
      kind: "room",
      text: doorTitle,
      locked: !room.unlocked,
      color: room.ownerColor,
      x: toWorldX(room.doorRect.x + room.doorRect.w / 2),
      y: 2.38,
      z: doorOnBottom ? rz + rd : rz,
    });
  }

  const subtractSpans = (
    minVal: number,
    maxVal: number,
    cutouts: ReadonlyArray<readonly [number, number]>,
  ): Array<readonly [number, number]> => {
    let spans: Array<readonly [number, number]> = [[minVal, maxVal]];
    for (const [rawA, rawB] of cutouts) {
      const c0 = Math.max(minVal, Math.min(rawA, rawB));
      const c1 = Math.min(maxVal, Math.max(rawA, rawB));
      if (c1 <= c0) continue;
      const next: Array<readonly [number, number]> = [];
      for (const [a, b] of spans) {
        if (c1 <= a || c0 >= b) {
          next.push([a, b]);
        } else {
          if (c0 > a) next.push([a, c0]);
          if (c1 < b) next.push([c1, b]);
        }
      }
      spans = next;
    }
    return spans.filter(([a, b]) => b - a > 0.12);
  };

  for (const [x0, x1] of subtractSpans(hallMinX, hallMaxX, northRoomCutouts)) {
    pushWallSeg((x0 + x1) / 2, hallMinZ, x1 - x0, t);
    if (x0 > hallMinX + 0.08) {
      mullionSpecs.push({ x: x0, y: (totalH + 0.08) / 2, z: hallMinZ, sx: 0.11, sy: totalH + 0.08, sz: 0.16 });
    }
    if (x1 < hallMaxX - 0.08) {
      mullionSpecs.push({ x: x1, y: (totalH + 0.08) / 2, z: hallMinZ, sx: 0.11, sy: totalH + 0.08, sz: 0.16 });
    }
  }

  const mainDoorW = Math.min(2.8, Math.max(0, hallW - 1.2));
  const mainDoorLeft = hallCX - mainDoorW / 2;
  const mainDoorRight = hallCX + mainDoorW / 2;
  const southEntranceClear =
    mainDoorW >= 1.2 &&
    !southRoomCutouts.some(([a, b]) => a < mainDoorRight + 0.15 && b > mainDoorLeft - 0.15);

  const allSouthCutouts: Array<readonly [number, number]> = [...southRoomCutouts];
  if (southEntranceClear) {
    allSouthCutouts.push([mainDoorLeft, mainDoorRight]);
    for (const jx of [mainDoorLeft, mainDoorRight]) {
      mullionSpecs.push({ x: jx, y: (totalH + 0.08) / 2, z: hallMaxZ, sx: 0.11, sy: totalH + 0.08, sz: 0.16 });
    }
    mullionSpecs.push({
      x: hallCX,
      y: totalH + 0.04,
      z: hallMaxZ,
      sx: mainDoorW + 0.12,
      sy: 0.09,
      sz: 0.17,
    });
    doorLightSpecs.push({
      x: hallCX,
      y: totalH - 0.01,
      z: hallMaxZ,
      sx: Math.max(0.6, mainDoorW - 0.4),
      sy: 0.024,
      sz: 0.04,
    });

    if (Math.abs(hallMaxZ - bMaxZ) < 0.25) {
      const steps: ReadonlyArray<{
        readonly width: number;
        readonly depth: number;
        readonly topY: number;
        readonly zStart: number;
      }> = [
        { width: 3.4, depth: 0.4, topY: -0.15, zStart: hallMaxZ + 0.36 },
        { width: 3.58, depth: 0.4, topY: -0.22, zStart: hallMaxZ + 0.74 },
        { width: 3.76, depth: 0.42, topY: -0.29, zStart: hallMaxZ + 1.12 },
      ];
      const stepBottomY = -0.38;
      for (const step of steps) {
        const stepH = step.topY - stepBottomY;
        const stepMesh = new THREE.Mesh(
          new THREE.BoxGeometry(step.width, stepH, step.depth),
          podiumSlabMat,
        );
        stepMesh.position.set(hallCX, stepBottomY + stepH / 2, step.zStart + step.depth / 2);
        stepMesh.castShadow = true;
        stepMesh.receiveShadow = true;
        root.add(stepMesh);
      }

      const lastStepEndZ = hallMaxZ + 1.54;
      const walkInnerZ = occCZ + occD / 2 + 1.5;
      if (walkInnerZ > lastStepEndZ + 0.04) {
        const apronDepth = walkInnerZ - lastStepEndZ + 0.08;
        const apron = new THREE.Mesh(
          new THREE.BoxGeometry(3.56, 0.06, apronDepth),
          podiumSlabMat,
        );
        apron.position.set(hallCX, -0.345, lastStepEndZ - 0.04 + apronDepth / 2);
        apron.receiveShadow = true;
        root.add(apron);
      }
    }
  }

  for (const [x0, x1] of subtractSpans(hallMinX, hallMaxX, allSouthCutouts)) {
    pushWallSeg((x0 + x1) / 2, hallMaxZ, x1 - x0, t);
    const isMainLeft = southEntranceClear && Math.abs(x1 - mainDoorLeft) < 0.05;
    const isMainRight = southEntranceClear && Math.abs(x0 - mainDoorRight) < 0.05;
    if (x0 > hallMinX + 0.08 && !isMainRight) {
      mullionSpecs.push({ x: x0, y: (totalH + 0.08) / 2, z: hallMaxZ, sx: 0.11, sy: totalH + 0.08, sz: 0.16 });
    }
    if (x1 < hallMaxX - 0.08 && !isMainLeft) {
      mullionSpecs.push({ x: x1, y: (totalH + 0.08) / 2, z: hallMaxZ, sx: 0.11, sy: totalH + 0.08, sz: 0.16 });
    }
  }

  const westDoorW = Math.min(2.2, Math.max(0, hallD - 1.0));
  const westDoorTop = hallCZ - westDoorW / 2;
  const westDoorBottom = hallCZ + westDoorW / 2;
  const westCutouts: Array<readonly [number, number]> =
    westDoorW >= 1.0 ? [[westDoorTop, westDoorBottom]] : [];
  for (const [z0, z1] of subtractSpans(hallMinZ, hallMaxZ, westCutouts)) {
    pushWallSeg(hallMinX, (z0 + z1) / 2, t, z1 - z0);
  }
  if (westDoorW >= 1.0) {
    for (const jz of [westDoorTop, westDoorBottom]) {
      mullionSpecs.push({ x: hallMinX, y: (totalH + 0.08) / 2, z: jz, sx: 0.16, sy: totalH + 0.08, sz: 0.11 });
    }
    mullionSpecs.push({
      x: hallMinX,
      y: totalH + 0.04,
      z: hallCZ,
      sx: 0.17,
      sy: 0.09,
      sz: westDoorW + 0.12,
    });
  }

  const portalCenterZ = toWorldZ(layout.newRoomDoor.rect.y + layout.newRoomDoor.rect.h / 2);
  const eastDoorW = Math.min(2.2, Math.max(0, hallD - 1.0));
  const eastDoorTop = Math.max(hallMinZ + 0.4, portalCenterZ - eastDoorW / 2);
  const eastDoorBottom = Math.min(hallMaxZ - 0.4, portalCenterZ + eastDoorW / 2);
  const eastDoorSpan = eastDoorBottom - eastDoorTop;
  const eastCutouts: Array<readonly [number, number]> =
    eastDoorSpan >= 1.0 ? [[eastDoorTop, eastDoorBottom]] : [];
  for (const [z0, z1] of subtractSpans(hallMinZ, hallMaxZ, eastCutouts)) {
    pushWallSeg(hallMaxX, (z0 + z1) / 2, t, z1 - z0);
  }
  if (eastDoorSpan >= 1.0) {
    for (const jz of [eastDoorTop, eastDoorBottom]) {
      mullionSpecs.push({ x: hallMaxX, y: (totalH + 0.08) / 2, z: jz, sx: 0.16, sy: totalH + 0.08, sz: 0.11 });
    }
    mullionSpecs.push({
      x: hallMaxX,
      y: totalH + 0.04,
      z: (eastDoorTop + eastDoorBottom) / 2,
      sx: 0.17,
      sy: 0.09,
      sz: eastDoorSpan + 0.12,
    });
  }

  for (const [cxCorner, czCorner] of [
    [hallMinX, hallMinZ],
    [hallMaxX, hallMinZ],
    [hallMinX, hallMaxZ],
    [hallMaxX, hallMaxZ],
  ] as const) {
    pushCornerColumn(cxCorner, czCorner);
  }

  const wallBaseInst = buildInstancedBoxes(
    baseSpecs,
    new THREE.MeshStandardMaterial({ color: 0x1d1f27, roughness: 0.54 }),
    true,
    true,
  );
  const wallCapInst = buildInstancedBoxes(
    capSpecs,
    new THREE.MeshStandardMaterial({ color: 0x855836, roughness: 0.42 }),
    true,
    true,
  );
  const wallGlassInst = buildInstancedBoxes(
    glassSpecs,
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.16,
      roughness: 0.08,
      metalness: 0.12,
      depthWrite: false,
    }),
    false,
    false,
  );
  const wallMullionInst = buildInstancedBoxes(
    mullionSpecs,
    new THREE.MeshStandardMaterial({ color: 0x13141a, metalness: 0.7, roughness: 0.28 }),
    true,
    true,
  );
  const doorLightMat = new THREE.MeshStandardMaterial({
    color: 0xfff7e6,
    emissive: 0xffd28a,
    emissiveIntensity: 1.1,
  });
  const doorLightInst = buildInstancedBoxes(doorLightSpecs, doorLightMat, false, false);
  for (const inst of [wallBaseInst, wallCapInst, wallGlassInst, wallMullionInst, doorLightInst]) {
    if (inst) root.add(inst);
  }

  const sharedStationMats = {
    slatFeltMat: new THREE.MeshStandardMaterial({ color: 0x101116, roughness: 0.94 }),
    slatWoodMat: new THREE.MeshStandardMaterial({ color: 0x855836, roughness: 0.46 }),
    cubicleBackMat: new THREE.MeshStandardMaterial({ color: 0x252832, roughness: 0.86 }),
    deskFallbackMat: new THREE.MeshStandardMaterial({ color: 0x8c5e3a, roughness: 0.4 }),
    metalDarkMat: new THREE.MeshStandardMaterial({ color: 0x18181c, metalness: 0.7, roughness: 0.28 }),
  };

  const roomFacingSouth = new Set<string>();
  const roomOffline = new Set<string>();
  const roomLights = new Map<string, { readonly light: THREE.PointLight; offline: boolean }>();
  for (const room of layout.rooms) {
    if (room.doorRect.y < room.rect.y + room.rect.h / 2) {
      roomFacingSouth.add(room.id);
    }
    if (!room.hostEnabled) {
      roomOffline.add(room.id);
    }
    if (roomLights.size < 6) {
      const rLight = new THREE.PointLight(0xffd296, 0, 19, 1.15);
      rLight.position.set(
        toWorldX(room.rect.x + room.rect.w / 2),
        3.1,
        toWorldZ(room.rect.y + room.rect.h / 2),
      );
      root.add(rLight);
      roomLights.set(room.id, { light: rLight, offline: !room.hostEnabled });
    }
  }

  const hallLight = new THREE.PointLight(0xffe7c2, 0, 22, 1.5);
  hallLight.position.set(hallCX, 3.3, hallCZ);
  root.add(hallLight);

  const deskInstances: InstanceTransform[] = [];
  for (const zone of layout.zones) {
    if (zone.kind !== "main_desk" && zone.kind !== "cubicle") continue;
    const facingSouth = Boolean(zone.roomId && roomFacingSouth.has(zone.roomId));
    const isOffline = Boolean(zone.roomId && roomOffline.has(zone.roomId));
    const { group, rig } = buildWorkstation(
      zone,
      zone.kind === "main_desk",
      facingSouth,
      maxAnisotropy,
      labels,
      sharedStationMats,
      deskInstances,
      isOffline,
    );
    root.add(group);
    agentRigs.push(rig);
    zoneHighlights.set(zone.id, {
      floor: rig.floorGlowMat,
      border: rig.borderGlowMat,
      trim: rig.trimGlowMat,
    });
  }

  const batchedDesks = buildInstancedGLB("desk", deskInstances, {
    castShadow: true,
    receiveShadow: true,
  });
  if (batchedDesks) {
    root.add(batchedDesks);
  } else {
    for (const tr of deskInstances) {
      const fb = new THREE.Mesh(
        new THREE.BoxGeometry(3.8 * tr.sx, 0.08, 1.2 * tr.sz),
        sharedStationMats.deskFallbackMat,
      );
      fb.position.set(tr.x, 0.84, tr.z);
      root.add(fb);
    }
  }

  const door = layout.newRoomDoor;
  const dw = door.rect.w * WORLD_SCALE;
  const dd = door.rect.h * WORLD_SCALE;
  const dx = toWorldX(door.rect.x + door.rect.w / 2);
  const dz = toWorldZ(door.rect.y + door.rect.h / 2);

  const portalPad = new THREE.Mesh(
    new THREE.BoxGeometry(dw, 0.05, dd),
    new THREE.MeshStandardMaterial({
      color: 0x065f46,
      emissive: 0x10b981,
      emissiveIntensity: 0.38,
      roughness: 0.3,
    }),
  );
  portalPad.position.set(dx, 0.002, dz);
  portalPad.receiveShadow = true;
  root.add(portalPad);

  const newRoomSpinner = new THREE.Group();
  newRoomSpinner.position.set(dx, 1.45, dz);
  const plusMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 0.95,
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
    bounds: {
      minX: bMinX,
      maxX: bMaxX,
      minZ: bMinZ,
      maxZ: bMaxZ,
      centerX: occCX,
      centerZ: occCZ,
    },
    agentRigs,
    newRoomSpinner,
    zoneHighlights,
    labels,
    roomLights,
    setWeather(night: number, rain: number, cloudCover: number, timeSec: number): void {
      const clamped = Math.max(0, Math.min(1, night));
      const warmBoost = Math.max(clamped, rain * 0.45);
      exterior.setWeather(clamped, rain, cloudCover, timeSec);
      doorLightMat.emissiveIntensity = 0.32 + warmBoost * 0.95;
      hallLight.intensity = warmBoost * warmBoost * 2.4;
      const roomInt = warmBoost * warmBoost * 3.2;
      for (const entry of roomLights.values()) {
        entry.light.intensity = entry.offline ? 0 : roomInt;
      }
    },
    setNightFactor(night: number): void {
      const clamped = Math.max(0, Math.min(1, night));
      exterior.setWeather(clamped, 0, 0.35, 0);
      doorLightMat.emissiveIntensity = 0.32 + clamped * 0.95;
      hallLight.intensity = clamped * clamped * 2.4;
      const roomInt = clamped * clamped * 3.2;
      for (const entry of roomLights.values()) {
        entry.light.intensity = entry.offline ? 0 : roomInt;
      }
    },
    dispose() {
      exterior.dispose();
      disposeObjectSafe(root);
    },
  };
}

export function buildDissolvingRoomSnapshot(
  room: OfficeRoom,
  zones: readonly OfficeZone[],
  maxAnisotropy = 8,
): DissolvingRoomSnapshot {
  const root = new THREE.Group();
  const oakPbr = getPbrTextureSet("oak_herringbone", maxAnisotropy, true);

  const rw = room.rect.w * WORLD_SCALE;
  const rd = room.rect.h * WORLD_SCALE;
  const rx = toWorldX(room.rect.x);
  const rz = toWorldZ(room.rect.y);

  const floorGeo = new THREE.BoxGeometry(rw, 0.084, rd);
  scaleBoxTopUVs(floorGeo, 3.6, 3.6);
  const floor = new THREE.Mesh(
    floorGeo,
    new THREE.MeshStandardMaterial({
      map: oakPbr.map,
      normalMap: oakPbr.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: oakPbr.roughnessMap,
      roughness: 0.68,
      metalness: 0.04,
    }),
  );
  floor.position.set(rx + rw / 2, -0.036, rz + rd / 2);
  floor.receiveShadow = true;
  root.add(floor);

  const baseSpecs: WallBoxSpec[] = [];
  const capSpecs: WallBoxSpec[] = [];
  const glassSpecs: WallBoxSpec[] = [];
  const mullionSpecs: WallBoxSpec[] = [];
  const t = 0.14;
  const lowH = 0.46;
  const glassH = 1.54;
  const totalH = lowH + glassH;

  const pushSeg = (cx: number, cz: number, sx: number, sz: number) => {
    if (sx <= 0.05 && sz <= 0.05) return;
    baseSpecs.push({ x: cx, y: lowH / 2, z: cz, sx, sy: lowH, sz });
    capSpecs.push({ x: cx, y: lowH + 0.022, z: cz, sx: sx + 0.03, sy: 0.044, sz: sz + 0.03 });
    glassSpecs.push({ x: cx, y: lowH + glassH / 2, z: cz, sx: sx * 0.96, sy: glassH, sz: sz * 0.96 });
    mullionSpecs.push({ x: cx, y: totalH + 0.04, z: cz, sx: sx + 0.02, sy: 0.08, sz: sz + 0.02 });
  };

  const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
  const doorLeft = toWorldX(room.doorRect.x);
  const doorW = room.doorRect.w * WORLD_SCALE;
  const doorRight = doorLeft + doorW;
  const left = rx;
  const right = rx + rw;
  const top = rz;
  const bottom = rz + rd;

  pushSeg(left, top + rd / 2, t, rd);
  pushSeg(right, top + rd / 2, t, rd);
  if (doorOnBottom) {
    pushSeg(left + rw / 2, top, rw, t);
    const s1 = Math.max(0, doorLeft - left);
    const s2 = Math.max(0, right - doorRight);
    if (s1 > 0.1) pushSeg(left + s1 / 2, bottom, s1, t);
    if (s2 > 0.1) pushSeg(doorRight + s2 / 2, bottom, s2, t);
  } else {
    pushSeg(left + rw / 2, bottom, rw, t);
    const s1 = Math.max(0, doorLeft - left);
    const s2 = Math.max(0, right - doorRight);
    if (s1 > 0.1) pushSeg(left + s1 / 2, top, s1, t);
    if (s2 > 0.1) pushSeg(doorRight + s2 / 2, top, s2, t);
  }

  for (const inst of [
    buildInstancedBoxes(baseSpecs, new THREE.MeshStandardMaterial({ color: 0x1d1f27, roughness: 0.54 }), false, false),
    buildInstancedBoxes(capSpecs, new THREE.MeshStandardMaterial({ color: 0x855836, roughness: 0.42 }), false, false),
    buildInstancedBoxes(glassSpecs, new THREE.MeshStandardMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.16, depthWrite: false }), false, false),
    buildInstancedBoxes(mullionSpecs, new THREE.MeshStandardMaterial({ color: 0x13141a, metalness: 0.7, roughness: 0.28 }), false, false),
  ]) {
    if (inst) root.add(inst);
  }

  const sharedMats = {
    slatFeltMat: new THREE.MeshStandardMaterial({ color: 0x101116, roughness: 0.94 }),
    slatWoodMat: new THREE.MeshStandardMaterial({ color: 0x855836, roughness: 0.46 }),
    cubicleBackMat: new THREE.MeshStandardMaterial({ color: 0x252832, roughness: 0.86 }),
    deskFallbackMat: new THREE.MeshStandardMaterial({ color: 0x8c5e3a, roughness: 0.4 }),
    metalDarkMat: new THREE.MeshStandardMaterial({ color: 0x18181c, metalness: 0.7, roughness: 0.28 }),
  };

  const agents: DissolvingRoomSnapshot["agents"] = [];
  const unusedLabels: WorldLabelAnchor[] = [];
  for (const zone of zones) {
    if (zone.kind !== "main_desk" && zone.kind !== "cubicle") continue;
    const isMain = zone.kind === "main_desk";
    const { group, rig } = buildWorkstation(
      zone,
      isMain,
      !doorOnBottom,
      maxAnisotropy,
      unusedLabels,
      sharedMats,
    );
    group.remove(rig.root);
    root.add(group);
    const agentGroup = createDepartingAgentMesh(rig.brand, isMain);
    agentGroup.position.set(rig.worldX, rig.baseY, rig.worldZ);
    agentGroup.rotation.y = rig.baseRotY;
    agents.push({
      mesh: agentGroup,
      brand: rig.brand,
      worldX: rig.worldX,
      worldZ: rig.worldZ,
      baseY: rig.baseY,
      isMain,
    });
  }

  const seenMats = new Set<THREE.Material>();
  const materials: Array<{ readonly mat: THREE.Material; readonly baseOpacity: number }> = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    const clonedList = list.map((m) => (obj.userData.sharedMaterial ? m.clone() : m));
    obj.userData.sharedMaterial = false;
    obj.material = Array.isArray(obj.material) ? clonedList : clonedList[0]!;
    for (const mat of clonedList) {
      if (seenMats.has(mat)) continue;
      seenMats.add(mat);
      const baseOpacity = mat.transparent ? mat.opacity : 1;
      materials.push({ mat, baseOpacity });
    }
  });

  return {
    root,
    materials,
    agents,
    beginDissolve() {
      for (const item of materials) {
        if (!item.mat.transparent) {
          item.mat.transparent = true;
          item.mat.needsUpdate = true;
        }
      }
    },
    dispose() {
      disposeObjectSafe(root);
    },
  };
}
