import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  WORLD_SCALE,
  planJanitorRoom,
  CHAIR_ROLL_BACK,
  planWorkstation,
  type DeskSeating,
  type JanitorRoom,
  type OfficeLayout,
  type OfficeRoom,
  type OfficeZone,
  type PlacedObject,
  type Rect,
  type T3ThreadStatus,
} from "@t3-office/protocol";
import {
  type InstanceTransform,
  type ModelKey,
  type PrototypePart,
  buildInstancedGLB,
  cloneModel,
  disposeObjectSafe,
  getModelPrototype,
  getModelPrototypeParts,
  getPbrTextureSet,
} from "./modelLoader.ts";
import { type DeskWorker, createDeskWorker } from "./deskWorker3d.ts";
import { FLAP_WIDTH, type FlapBoardSpec, type FlapBoards, buildFlapBoards } from "./flapBoards3d.ts";
import { markPassable } from "./physics/passable.ts";
import { FLOOR_ORDER, FOUNDATION_ORDER } from "./render/drawOrder.ts";
import { type VakhterBoothRig, buildVakhterBooth3D } from "./vakhterBooth3d.ts";

export { WORLD_SCALE };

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

export interface TaskStatusColor {
  readonly hex: number;
  readonly css: string;
  readonly statusClass: "is-done" | "is-working" | "is-failed" | "is-idle";
}

export function getTaskStatusColor(status: T3ThreadStatus | null): TaskStatusColor {
  switch (status) {
    case "completed":
      return { hex: 0x22c55e, css: "#22c55e", statusClass: "is-done" };
    case "running":
    case "starting":
    case "preparing":
    case "waiting":
    case "queued":
      return { hex: 0x3b82f6, css: "#3b82f6", statusClass: "is-working" };
    case "failed":
      return { hex: 0xef4444, css: "#ef4444", statusClass: "is-failed" };
    case "idle":
    case "cancelled":
    case "interrupted":
    default:
      return { hex: 0x71717a, css: "#71717a", statusClass: "is-idle" };
  }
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

export function roomLabelText({ title }: OfficeRoom): string {
  return title.length > 34 ? `${title.slice(0, 33)}…` : title;
}

export function subagentLabelText({ label }: OfficeZone): string {
  return label.length > 20 ? `${label.slice(0, 19)}…` : label;
}

export interface MonitorScreenTarget {
  readonly mesh: THREE.Mesh;
  readonly materialIndex: number | null;
}

interface SeatedRobot {
  readonly fit: string;
  readonly prototype: THREE.Group | null;
  readonly root: THREE.Group;
  readonly worker: DeskWorker | null;
  readonly brandEmblem: THREE.Object3D | null;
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
  readonly baseChairZ: number;
  readonly baseRotY: number;
  readonly scootDir: 1 | -1;
  readonly stationGroup: THREE.Group;
  readonly halfW: number;
  readonly halfD: number;
  accentHex: number;
  readonly robot: SeatedRobot;
  readonly root: THREE.Group;
  readonly chair: THREE.Object3D | null;
  readonly chairSeat: THREE.Object3D | null;
  readonly chairBatchIdx: number;
  readonly chairScale: number;
  readonly chairPlan: PlacedObject<"ergo-chair">;
  readonly chairWorldX: number;
  readonly chairBaseWorldZ: number;
  readonly seatLift: number;
  lastChairScootZ: number;
  lastChairRotY: number;
  lastChairBounce: number;
  readonly worker: DeskWorker | null;
  readonly brandEmblem: THREE.Object3D | null;
  monitorMaterials: THREE.MeshStandardMaterial[];
  readonly monitorScreenMeshes: MonitorScreenTarget[];
  readonly floorGlowMat: THREE.MeshBasicMaterial | null;
  readonly borderGlowMat: THREE.MeshBasicMaterial | null;
  readonly trimGlowMat: THREE.MeshStandardMaterial | null;
  readonly deskAccentMat: THREE.MeshStandardMaterial | null;
  lastErrorSmokeAt: number;
}

export interface ZoneHighlightMats {
  readonly floor: THREE.MeshBasicMaterial;
  readonly border: THREE.MeshBasicMaterial;
  readonly trim: THREE.MeshStandardMaterial | null;
  readonly deskAccent: THREE.MeshStandardMaterial;
}

export interface WorldBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly centerX: number;
  readonly centerZ: number;
}

export interface ExteriorFootprint {
  readonly key: string;
  readonly width: number;
  readonly depth: number;
  readonly centerX: number;
  readonly centerZ: number;
}

export interface RoomLightSpec {
  readonly roomId: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  offline: boolean;
}

export interface AnimatedDoubleDoor {
  readonly id: string;
  readonly cx: number;
  readonly cz: number;
  readonly rotY: number;
  readonly spanW: number;
  readonly maxOpenRad: number;
  readonly leftPivot: THREE.Group;
  readonly rightPivot: THREE.Group;
  currentAngle: number;
  holdOpenSec: number;
  lastSwingDir: 1 | -1;
}

export interface DoorActorProximity {
  readonly x: number;
  readonly z: number;
  readonly vx?: number;
  readonly vz?: number;
}

export function stepAnimatedDoubleDoor(
  door: AnimatedDoubleDoor,
  actors: readonly DoorActorProximity[],
  dt: number,
): boolean {
  const cosD = Math.cos(door.rotY);
  const sinD = Math.sin(door.rotY);
  const halfAlong = door.spanW / 2 + 0.75;
  const triggerNormal = 2.35;

  let triggered = false;
  let closestDist = Infinity;
  let desiredDir: 1 | -1 = door.lastSwingDir;

  for (let i = 0; i < actors.length; i += 1) {
    const a = actors[i]!;
    const rx = a.x - door.cx;
    const rz = a.z - door.cz;
    const along = rx * cosD - rz * sinD;
    if (Math.abs(along) > halfAlong) continue;
    const normal = rx * sinD + rz * cosD;
    if (Math.abs(normal) > triggerNormal) continue;
    const d = Math.hypot(along, normal);
    if (d < closestDist) {
      closestDist = d;
      triggered = true;
      if (Math.abs(normal) > 0.12) {
        desiredDir = normal >= 0 ? -1 : 1;
      } else {
        const vNormal = (a.vx ?? 0) * sinD + (a.vz ?? 0) * cosD;
        if (Math.abs(vNormal) > 0.08) {
          desiredDir = vNormal > 0 ? 1 : -1;
        }
      }
    }
  }

  if (triggered) {
    if (Math.abs(door.currentAngle) <= 0.18) {
      door.lastSwingDir = desiredDir;
    }
    door.holdOpenSec = 0.28;
  } else if (door.holdOpenSec > 0) {
    door.holdOpenSec = Math.max(0, door.holdOpenSec - dt);
  }

  const targetAngle = triggered || door.holdOpenSec > 0 ? door.lastSwingDir * door.maxOpenRad : 0;
  const opening = Math.abs(targetAngle) > Math.abs(door.currentAngle);
  const rate = opening ? 9.5 : 3.8;
  const blend = 1 - Math.exp(-rate * Math.max(0, dt));
  const prevAngle = door.currentAngle;
  let nextAngle = prevAngle + (targetAngle - prevAngle) * blend;
  if (Math.abs(targetAngle - nextAngle) < 0.0015) {
    nextAngle = targetAngle;
  }

  if (Math.abs(nextAngle - prevAngle) < 1e-5) {
    return false;
  }

  door.currentAngle = nextAngle;
  door.leftPivot.rotation.y = door.rotY - nextAngle;
  door.rightPivot.rotation.y = door.rotY + nextAngle;
  door.leftPivot.updateMatrixWorld(true);
  door.rightPivot.updateMatrixWorld(true);
  return true;
}

export interface BuiltOfficeWorld {
  readonly root: THREE.Group;
  readonly floors: THREE.Group;
  readonly flapBoards: FlapBoards;
  readonly bounds: WorldBounds;
  readonly exteriorFootprint: ExteriorFootprint;
  sampleFloorY(x: number, z: number): number | null;
  readonly agentRigs: AnimatedAgentRig[];
  readonly agentRigByZoneId: ReadonlyMap<string, AnimatedAgentRig>;
  readonly animatedDoors: AnimatedDoubleDoor[];
  readonly newRoomSpinner: THREE.Group;
  readonly vakhterBooth: VakhterBoothRig;
  readonly janitorBucketMop: THREE.Object3D | null;
  readonly zoneHighlights: Map<string, ZoneHighlightMats>;
  readonly labels: WorldLabelAnchor[];
  readonly roomLightSpecs: RoomLightSpec[];
  readonly hallLightPos: { readonly x: number; readonly y: number; readonly z: number };
  setActiveZone(zoneId: string | null, timeSec: number): void;
  setZoneStatusColor(zoneId: string, hex: number): void;
  setTaskTitles(layout: OfficeLayout): void;
  updateRigChair(rig: AnimatedAgentRig): void;
  flushDynamicInstances(): void;
  setWeather(night: number, rain: number, cloudCover: number, timeSec: number): void;
  setNightFactor(night: number): void;
  dispose(successor?: BuiltOfficeWorld): void;
}

export interface DissolvingRoomSnapshot {
  readonly root: THREE.Group;
  readonly materials: Array<{ readonly mat: THREE.Material; readonly baseOpacity: number }>;
  readonly rigs: readonly AnimatedAgentRig[];
  beginDissolve(): void;
  dispose(): void;
}

export interface DissolvingCubicleSnapshot {
  readonly root: THREE.Group;
  readonly rig: AnimatedAgentRig;
  readonly materials: readonly { readonly mat: THREE.Material; readonly baseOpacity: number }[];
  readonly worldX: number;
  readonly worldZ: number;
  readonly halfW: number;
  readonly halfD: number;
  readonly accentHex: number;
  beginDissolve(): void;
  dispose(): void;
}

export function getRigChair({ chairPlan, worker, scootDir }: AnimatedAgentRig): PlacedObject<"ergo-chair"> {
  const { scoot, yaw } = worker ?? { scoot: CHAIR_ROLL_BACK, yaw: 0 };
  return { ...chairPlan, z: chairPlan.z + scoot * scootDir, rotY: chairPlan.rotY + yaw };
}

export function createDepartingAgentMesh(
  brand: AgentBrand,
  isMain: boolean,
  cloneMaterials = false,
): THREE.Group {
  const agentGroup = new THREE.Group();
  const model =
    cloneModel(`agent-${brand}`, { cloneMaterials }) ?? createFallbackAgentMesh(brand);
  agentGroup.add(model);
  agentGroup.scale.setScalar(isMain ? 1.12 : 0.96);
  return agentGroup;
}

const monitorTextureCache = new Map<string, THREE.CanvasTexture>();
const monitorScreenMatCache = new Map<string, THREE.MeshStandardMaterial>();
let monitorOffTextureCache: THREE.CanvasTexture | null = null;
const ROBOT_BASE_Y = 0;
const SHARED_UNIT_PLANE_GEO = new THREE.PlaneGeometry(1, 1);
const SHARED_UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const SHARED_DOOR_HANDLE_GEO = new THREE.CylinderGeometry(0.012, 0.012, 0.44, 8);
const SHARED_INLAY_RING_GEO = new THREE.RingGeometry(0.92, 1.06, 32);
const SHARED_MEDALLION_GEO = new THREE.CylinderGeometry(0.92, 0.96, 0.04, 28);
const ENTRANCE_STEPS = [
  { width: 3.4, depth: 0.4, topY: -0.15, start: 0.14 },
  { width: 3.58, depth: 0.4, topY: -0.22, start: 0.54 },
  { width: 3.76, depth: 0.42, topY: -0.29, start: 0.94 },
] as const;

interface WalkableSlab {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly top: number;
}

const SHARED_PLUS_BAR_GEO = new THREE.CapsuleGeometry(0.085, 0.56, 5, 10);

function createInstanceColoredEmissiveMaterial(emissiveIntensity: number): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity,
    roughness: 0.24,
    metalness: 0.25,
  });
  mat.customProgramCacheKey = () => "inst_emissive_std_v2";
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
#if defined( USE_COLOR )
  totalEmissiveRadiance *= vColor.rgb;
#endif`,
    );
  };
  return mat;
}

interface OfficeSharedMaterials {
  readonly plinthMat: THREE.MeshStandardMaterial;
  readonly hallMat: THREE.MeshStandardMaterial;
  readonly roomFloorMat: THREE.MeshStandardMaterial;
  readonly stepMat: THREE.MeshStandardMaterial;
  readonly wallBaseMat: THREE.MeshStandardMaterial;
  readonly wallCapMat: THREE.MeshStandardMaterial;
  readonly wallGlassMat: THREE.MeshStandardMaterial;
  readonly wallMullionMat: THREE.MeshStandardMaterial;
  readonly doorLightMat: THREE.MeshStandardMaterial;
  readonly doorFrameMat: THREE.MeshStandardMaterial;
  readonly doorGlassMat: THREE.MeshPhysicalMaterial;
  readonly doorHandleMat: THREE.MeshStandardMaterial;
  readonly patioDeckMat: THREE.MeshStandardMaterial;
  readonly patioBorderMat: THREE.MeshStandardMaterial;
  readonly fencePostMat: THREE.MeshStandardMaterial;
  readonly fenceCedarMat: THREE.MeshStandardMaterial;
  readonly bollardLampMat: THREE.MeshStandardMaterial;
  readonly inlayRingMat: THREE.MeshStandardMaterial;
  readonly plusMat: THREE.MeshStandardMaterial;
  readonly slatFeltMat: THREE.MeshStandardMaterial;
  readonly slatWoodMat: THREE.MeshStandardMaterial;
  readonly cubicleBackMat: THREE.MeshStandardMaterial;
  readonly deskFallbackMat: THREE.MeshStandardMaterial;
  readonly metalDarkMat: THREE.MeshStandardMaterial;
  readonly batchFloorGlowMat: THREE.MeshBasicMaterial;
  readonly batchBorderGlowMat: THREE.MeshBasicMaterial;
  readonly batchDeskAccentMat: THREE.MeshStandardMaterial;
  readonly batchTrimGlowMat: THREE.MeshStandardMaterial;
  readonly activeFloorGlowMat: THREE.MeshBasicMaterial;
  readonly activeBorderGlowMat: THREE.MeshBasicMaterial;
  readonly activeDeskAccentMat: THREE.MeshStandardMaterial;
  readonly activeTrimGlowMat: THREE.MeshStandardMaterial;
}

let cachedOfficeMaterials: OfficeSharedMaterials | null = null;

export function getOfficeSharedMaterials(maxAnisotropy: number): OfficeSharedMaterials {
  if (cachedOfficeMaterials) return cachedOfficeMaterials;
  const oakPbr = getPbrTextureSet("oak_herringbone", maxAnisotropy, true);
  const terrazzoPbr = getPbrTextureSet("hallway_terrazzo", maxAnisotropy, true);
  const stonePbr = getPbrTextureSet("stone_paver", maxAnisotropy, false);

  cachedOfficeMaterials = {
    plinthMat: new THREE.MeshStandardMaterial({ color: 0x3b4658, roughness: 0.72, metalness: 0.04 }),
    hallMat: new THREE.MeshStandardMaterial({
      color: 0xf7ead6,
      normalMap: terrazzoPbr.normalMap,
      normalScale: new THREE.Vector2(0.1, 0.1),
      roughness: 0.88,
      metalness: 0.0,
    }),
    roomFloorMat: new THREE.MeshStandardMaterial({
      color: 0xf7d8ad,
      map: oakPbr.map,
      normalMap: oakPbr.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: 0.68,
      metalness: 0.02,
    }),
    stepMat: new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.74, metalness: 0.02 }),
    wallBaseMat: new THREE.MeshStandardMaterial({ color: 0xebe4d8, roughness: 0.68, metalness: 0.02 }),
    wallCapMat: new THREE.MeshStandardMaterial({ color: 0xd9873e, roughness: 0.46, metalness: 0.02 }),
    wallGlassMat: new THREE.MeshStandardMaterial({
      color: 0xdcf2ff,
      transparent: true,
      opacity: 0.12,
      roughness: 0.12,
      metalness: 0.06,
      depthWrite: false,
    }),
    wallMullionMat: new THREE.MeshStandardMaterial({ color: 0x455166, metalness: 0.1, roughness: 0.54 }),
    doorLightMat: new THREE.MeshStandardMaterial({
      color: 0xfff7e6,
      emissive: 0xffd28a,
      emissiveIntensity: 1.1,
    }),
    doorFrameMat: new THREE.MeshStandardMaterial({ color: 0x455166, roughness: 0.5, metalness: 0.1 }),
    doorGlassMat: new THREE.MeshPhysicalMaterial({
      color: 0xcbe3fa,
      transparent: true,
      opacity: 0.26,
      roughness: 0.08,
      metalness: 0.05,
      depthWrite: false,
    }),
    doorHandleMat: new THREE.MeshStandardMaterial({ color: 0xd4a855, roughness: 0.24, metalness: 0.85 }),
    patioDeckMat: new THREE.MeshStandardMaterial({
      color: 0xd6d2c8,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.78,
      metalness: 0.03,
    }),
    patioBorderMat: new THREE.MeshStandardMaterial({ color: 0x3b3f4a, roughness: 0.62, metalness: 0.08 }),
    fencePostMat: new THREE.MeshStandardMaterial({ color: 0x1b1d24, roughness: 0.36, metalness: 0.62 }),
    fenceCedarMat: new THREE.MeshStandardMaterial({ color: 0x9b663f, roughness: 0.56, metalness: 0.04 }),
    bollardLampMat: new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf5b856,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    }),
    inlayRingMat: new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0.55,
      roughness: 0.32,
      metalness: 0.25,
    }),
    plusMat: new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      emissive: 0x10b981,
      emissiveIntensity: 0.72,
      roughness: 0.2,
      metalness: 0.35,
    }),
    slatFeltMat: new THREE.MeshStandardMaterial({ color: 0x101116, roughness: 0.94 }),
    slatWoodMat: new THREE.MeshStandardMaterial({ color: 0x855836, roughness: 0.46 }),
    cubicleBackMat: new THREE.MeshStandardMaterial({ color: 0x252832, roughness: 0.86 }),
    deskFallbackMat: new THREE.MeshStandardMaterial({ color: 0x8c5e3a, roughness: 0.4 }),
    metalDarkMat: new THREE.MeshStandardMaterial({ color: 0x18181c, metalness: 0.7, roughness: 0.28 }),
    batchFloorGlowMat: new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.065,
      depthWrite: false,
    }),
    batchBorderGlowMat: new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
    batchDeskAccentMat: createInstanceColoredEmissiveMaterial(0.62),
    batchTrimGlowMat: createInstanceColoredEmissiveMaterial(0.55),
    activeFloorGlowMat: new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
    activeBorderGlowMat: new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    }),
    activeDeskAccentMat: new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 1.45,
      roughness: 0.24,
      metalness: 0.25,
    }),
    activeTrimGlowMat: new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 1.65,
      roughness: 0.25,
      metalness: 0.3,
    }),
  };
  return cachedOfficeMaterials;
}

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
  tex.anisotropy = Math.min(4, anisotropy);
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
  tex.anisotropy = Math.min(4, anisotropy);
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

export function getMonitorScreenMaterial(
  status: T3ThreadStatus | null,
  brand: AgentBrand,
  offline: boolean,
  anisotropy: number,
): THREE.MeshStandardMaterial {
  const key = `${brand}:${status ?? "idle"}:${offline ? 1 : 0}`;
  const existing = monitorScreenMatCache.get(key);
  if (existing) return existing;

  const meta = statusMeta(status);
  const screenTex = offline
    ? getMonitorOffTexture(anisotropy)
    : getMonitorCodeTexture(status, brand, anisotropy);
  const mat = new THREE.MeshStandardMaterial({
    name: "MonitorScreenMat",
    map: screenTex,
    emissiveMap: screenTex,
    emissive: new THREE.Color(offline ? 0x000000 : status === "failed" ? 0xff4444 : 0xffffff),
    emissiveIntensity: offline ? 0 : meta.emissiveIntensity,
    roughness: offline ? 0.28 : 0.12,
    metalness: 0.05,
  });
  monitorScreenMatCache.set(key, mat);
  return mat;
}

function createPerimeterFrameMesh(
  w: number,
  d: number,
  thickness: number,
  mat: THREE.MeshBasicMaterial,
): THREE.Mesh {
  const hw = w / 2;
  const hd = d / 2;
  const ihw = Math.max(0.01, hw - thickness);
  const ihd = Math.max(0.01, hd - thickness);

  const positions = new Float32Array([
    -hw, 0, -hd,
    hw, 0, -hd,
    hw, 0, hd,
    -hw, 0, hd,
    -ihw, 0, -ihd,
    ihw, 0, -ihd,
    ihw, 0, ihd,
    -ihw, 0, ihd,
  ]);
  const indices = [
    0, 4, 5, 0, 5, 1,
    1, 5, 6, 1, 6, 2,
    2, 6, 7, 2, 7, 3,
    3, 7, 4, 3, 4, 0,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return new THREE.Mesh(geo, mat);
}

function createDualAccentBarGeometry(
  accentW: number,
  deskZ: number,
  accentHalfD: number,
): THREE.BufferGeometry {
  const g1 = new THREE.BoxGeometry(accentW, 0.032, 0.024);
  g1.translate(0, 0.802, deskZ - accentHalfD);
  const g2 = new THREE.BoxGeometry(accentW, 0.032, 0.024);
  g2.translate(0, 0.802, deskZ + accentHalfD);
  const merged = mergeGeometries([g1, g2], false)!;
  g1.dispose();
  g2.dispose();
  return merged;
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

function createFallbackMonitor(
  screenMat: THREE.MeshStandardMaterial,
  castShadow: boolean,
): { readonly group: THREE.Group; readonly screen: THREE.Mesh } {
  const monGroup = new THREE.Group();
  const chassis = new THREE.Mesh(
    SHARED_UNIT_BOX_GEO,
    new THREE.MeshStandardMaterial({ color: 0x2c2e38, roughness: 0.28, metalness: 0.7 }),
  );
  chassis.userData.sharedGeometry = true;
  chassis.scale.set(1.24, 0.72, 0.045);
  chassis.position.set(0, 0.56, 0);
  chassis.castShadow = castShadow;
  monGroup.add(chassis);

  const screen = new THREE.Mesh(SHARED_UNIT_PLANE_GEO, screenMat);
  screen.userData.sharedGeometry = true;
  screen.userData.sharedMaterial = true;
  screen.scale.set(1.16, 0.64, 1);
  screen.position.set(0, 0.56, 0.028);
  monGroup.add(screen);

  const neck = new THREE.Mesh(
    SHARED_UNIT_BOX_GEO,
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.75, roughness: 0.25 }),
  );
  neck.userData.sharedGeometry = true;
  neck.scale.set(0.14, 0.28, 0.06);
  neck.position.set(0, 0.14, -0.02);
  monGroup.add(neck);
  return { group: monGroup, screen };
}

interface WallBoxSpec {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly rotY?: number;
}

interface ColoredPlaneSpec {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly colorHex: number;
}

interface ColoredBoxSpec {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly colorHex: number;
}

interface BatchedZoneHighlightEntry {
  readonly zoneId: string;
  readonly cx: number;
  readonly cz: number;
  readonly zw: number;
  readonly zd: number;
  readonly isMain: boolean;
  readonly deskZWorld: number;
  readonly accentW: number;
  readonly accentHalfD: number;
  readonly hasTrim: boolean;
  readonly trimX: number;
  readonly trimY: number;
  readonly trimZ: number;
  readonly trimW: number;
  readonly floorIdx: number;
  readonly borderStartIdx: number;
  readonly accentStartIdx: number;
  readonly trimIdx: number;
  colorHex: number;
}

interface ChairPlacement {
  readonly x: number;
  readonly z: number;
  readonly scale: number;
  readonly rotY: number;
  readonly seatLift: number;
}

interface ChairInstances {
  readonly mesh: THREE.InstancedMesh;
  readonly part: PrototypePart;
}

interface WorkstationBatchCollectors {
  readonly deskInstances: InstanceTransform[];
  readonly chairInstances: ChairPlacement[];
  readonly monitorChassisInstances: InstanceTransform[];
  readonly cubicleBackSpecs: WallBoxSpec[];
  readonly slatFeltSpecs: WallBoxSpec[];
  readonly slatWoodSpecs: WallBoxSpec[];
  readonly floorGlowSpecs: ColoredPlaneSpec[];
  readonly borderGlowSpecs: ColoredPlaneSpec[];
  readonly deskAccentSpecs: ColoredBoxSpec[];
  readonly trimGlowSpecs: ColoredBoxSpec[];
  readonly batchedHighlights: Map<string, BatchedZoneHighlightEntry>;
  readonly hasChairProto: boolean;
}

const boxDummy = new THREE.Object3D();
const scratchColor = new THREE.Color();
const chairBaseMat = new THREE.Matrix4();
const chairFinalMat = new THREE.Matrix4();
const chairPos = new THREE.Vector3();
const chairQuat = new THREE.Quaternion();
const chairScl = new THREE.Vector3();
const chairEuler = new THREE.Euler();

function setChairMatrix(
  { mesh, part }: ChairInstances,
  index: number,
  x: number,
  z: number,
  scale: number,
  seatLift: number,
  baseRotY: number,
  seatRotY: number,
): void {
  const isSeat = part.pivotName === "SeatPivot";
  chairPos.set(x, isSeat ? seatLift * scale : 0, z);
  chairQuat.setFromEuler(chairEuler.set(0, isSeat ? seatRotY : baseRotY, 0));
  chairBaseMat.compose(chairPos, chairQuat, chairScl.setScalar(scale));
  mesh.setMatrixAt(index, chairFinalMat.multiplyMatrices(chairBaseMat, part.localMatrix));
}

function buildInstancedBoxes(
  specs: readonly WallBoxSpec[],
  mat: THREE.Material,
  castShadow: boolean,
  receiveShadow: boolean,
  sharedMaterial = false,
): THREE.InstancedMesh | null {
  if (specs.length === 0) return null;
  const inst = new THREE.InstancedMesh(SHARED_UNIT_BOX_GEO, mat, specs.length);
  inst.userData.sharedGeometry = true;
  if (sharedMaterial) {
    inst.userData.sharedMaterial = true;
  }
  inst.castShadow = castShadow;
  inst.receiveShadow = receiveShadow;
  inst.matrixAutoUpdate = false;
  for (let i = 0; i < specs.length; i += 1) {
    const s = specs[i]!;
    boxDummy.position.set(s.x, s.y, s.z);
    boxDummy.rotation.set(0, s.rotY ?? 0, 0);
    boxDummy.scale.set(s.sx, s.sy, s.sz);
    boxDummy.updateMatrix();
    inst.setMatrixAt(i, boxDummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  return inst;
}

function buildColoredInstancedPlanes(
  specs: readonly ColoredPlaneSpec[],
  mat: THREE.Material,
): THREE.InstancedMesh | null {
  if (specs.length === 0) return null;
  const inst = new THREE.InstancedMesh(SHARED_UNIT_PLANE_GEO, mat, specs.length);
  inst.userData.sharedGeometry = true;
  inst.userData.sharedMaterial = true;
  inst.matrixAutoUpdate = false;
  for (let i = 0; i < specs.length; i += 1) {
    const s = specs[i]!;
    boxDummy.position.set(s.x, s.y, s.z);
    boxDummy.rotation.set(-Math.PI / 2, 0, 0);
    boxDummy.scale.set(s.sx, s.sy, 1);
    boxDummy.updateMatrix();
    inst.setMatrixAt(i, boxDummy.matrix);
    scratchColor.setHex(s.colorHex);
    inst.setColorAt(i, scratchColor);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  return inst;
}

function buildColoredInstancedBoxes(
  specs: readonly ColoredBoxSpec[],
  mat: THREE.Material,
): THREE.InstancedMesh | null {
  if (specs.length === 0) return null;
  const inst = new THREE.InstancedMesh(SHARED_UNIT_BOX_GEO, mat, specs.length);
  inst.userData.sharedGeometry = true;
  inst.userData.sharedMaterial = true;
  inst.matrixAutoUpdate = false;
  for (let i = 0; i < specs.length; i += 1) {
    const s = specs[i]!;
    boxDummy.position.set(s.x, s.y, s.z);
    boxDummy.rotation.set(0, 0, 0);
    boxDummy.scale.set(s.sx, s.sy, s.sz);
    boxDummy.updateMatrix();
    inst.setMatrixAt(i, boxDummy.matrix);
    scratchColor.setHex(s.colorHex);
    inst.setColorAt(i, scratchColor);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  return inst;
}

function seatRobot(
  brand: AgentBrand,
  z: number,
  rotY: number,
  seating: DeskSeating,
  seed: number,
  previous: SeatedRobot | undefined,
): SeatedRobot {
  const modelKey: ModelKey = `agent-${brand}`;
  const prototype = getModelPrototype(modelKey);
  const fit = JSON.stringify([brand, z, rotY, seating]);
  if (previous?.fit === fit && previous.prototype === prototype) return previous;
  const root = markPassable(new THREE.Group(), "character");
  root.scale.setScalar(seating.fit.robotScale);
  root.position.set(0, ROBOT_BASE_Y, z);
  root.rotation.y = rotY;
  const mesh = cloneModel(modelKey) ?? createFallbackAgentMesh(brand);
  root.add(mesh);
  return {
    fit,
    prototype,
    root,
    worker: createDeskWorker(root, seating, seed),
    brandEmblem: mesh.getObjectByName("EmblemPivot") ?? null,
  };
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
  offline = false,
  batch?: WorkstationBatchCollectors,
  shareStaticMats = false,
  previousRobot?: SeatedRobot,
): { group: THREE.Group; rig: AnimatedAgentRig } {
  const group = new THREE.Group();
  const zw = zone.rect.w * WORLD_SCALE;
  const zd = zone.rect.h * WORLD_SCALE;
  const cx = toWorldX(zone.rect.x + zone.rect.w / 2);
  const cz = toWorldZ(zone.rect.y + zone.rect.h / 2);
  group.position.set(cx, 0, cz);
  const dir: 1 | -1 = facingSouth ? -1 : 1;
  const plan = planWorkstation(zone, facingSouth);

  const brand = detectAgentBrand(zone.provider, zone.subtitle);
  const taskStatusColor = getTaskStatusColor(zone.status);

  let floorGlowMat: THREE.MeshBasicMaterial | null = null;
  let borderGlowMat: THREE.MeshBasicMaterial | null = null;
  let trimGlowMat: THREE.MeshStandardMaterial | null = null;
  let deskAccentMat: THREE.MeshStandardMaterial | null = null;

  let floorIdx = -1;
  let borderStartIdx = -1;
  let accentStartIdx = -1;
  let trimIdx = -1;
  let trimX = cx;
  let trimY = 0;
  let trimZ = cz;
  let trimW = 0;

  if (batch) {
    floorIdx = batch.floorGlowSpecs.length;
    batch.floorGlowSpecs.push({
      x: cx,
      y: 0.018,
      z: cz,
      sx: zw - 0.12,
      sy: zd - 0.12,
      colorHex: taskStatusColor.hex,
    });
    const bw = zw - 0.06;
    const bd = zd - 0.06;
    const thick = isMain ? 0.09 : 0.1;
    const sideLen = Math.max(0.1, bd - thick * 2);
    borderStartIdx = batch.borderGlowSpecs.length;
    batch.borderGlowSpecs.push(
      { x: cx, y: 0.024, z: cz - bd / 2 + thick / 2, sx: bw, sy: thick, colorHex: taskStatusColor.hex },
      { x: cx, y: 0.024, z: cz + bd / 2 - thick / 2, sx: bw, sy: thick, colorHex: taskStatusColor.hex },
      { x: cx - bw / 2 + thick / 2, y: 0.024, z: cz, sx: thick, sy: sideLen, colorHex: taskStatusColor.hex },
      { x: cx + bw / 2 - thick / 2, y: 0.024, z: cz, sx: thick, sy: sideLen, colorHex: taskStatusColor.hex },
    );
  } else {
    floorGlowMat = new THREE.MeshBasicMaterial({
      color: taskStatusColor.hex,
      transparent: true,
      opacity: 0.065,
      depthWrite: false,
    });
    const floorPad = new THREE.Mesh(SHARED_UNIT_PLANE_GEO, floorGlowMat);
    floorPad.userData.sharedGeometry = true;
    floorPad.scale.set(zw - 0.12, zd - 0.12, 1);
    floorPad.rotation.x = -Math.PI / 2;
    floorPad.position.y = 0.018;
    group.add(floorPad);

    borderGlowMat = new THREE.MeshBasicMaterial({
      color: taskStatusColor.hex,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const borderFrame = createPerimeterFrameMesh(zw - 0.06, zd - 0.06, isMain ? 0.09 : 0.1, borderGlowMat);
    borderFrame.position.y = 0.024;
    group.add(borderFrame);
  }

  if (isMain) {
    const slatW = plan.back.width - 0.16;
    const feltLocalZ = plan.back.z - cz;
    const slatLocalZ = dir * (-zd / 2 + 0.13);
    const count = Math.max(4, Math.floor(slatW / 0.24));
    if (batch) {
      batch.slatFeltSpecs.push({
        x: cx,
        y: 0.86,
        z: cz + feltLocalZ,
        sx: slatW + 0.16,
        sy: 1.72,
        sz: 0.06,
      });
      for (let i = 0; i < count; i += 1) {
        batch.slatWoodSpecs.push({
          x: cx - slatW / 2 + 0.12 + i * 0.24,
          y: 0.86,
          z: cz + slatLocalZ,
          sx: 0.11,
          sy: 1.66,
          sz: 0.05,
        });
      }
    } else {
      const felt = new THREE.Mesh(SHARED_UNIT_BOX_GEO, sharedMats.slatFeltMat);
      felt.userData.sharedGeometry = true;
      if (shareStaticMats) felt.userData.sharedMaterial = true;
      felt.scale.set(slatW + 0.16, 1.72, 0.06);
      felt.position.set(0, 0.86, feltLocalZ);
      group.add(felt);

      const inst = new THREE.InstancedMesh(SHARED_UNIT_BOX_GEO, sharedMats.slatWoodMat, count);
      inst.userData.sharedGeometry = true;
      if (shareStaticMats) inst.userData.sharedMaterial = true;
      for (let i = 0; i < count; i += 1) {
        boxDummy.position.set(-slatW / 2 + 0.12 + i * 0.24, 0.86, slatLocalZ);
        boxDummy.rotation.set(0, 0, 0);
        boxDummy.scale.set(0.11, 1.66, 0.05);
        boxDummy.updateMatrix();
        inst.setMatrixAt(i, boxDummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
    }
  } else {
    const backW = plan.back.width;
    const backH = plan.back.top;
    const backLocalZ = plan.back.z - cz;
    if (batch) {
      batch.cubicleBackSpecs.push({
        x: cx,
        y: backH / 2,
        z: cz + backLocalZ,
        sx: backW,
        sy: backH,
        sz: 0.09,
      });
      trimIdx = batch.trimGlowSpecs.length;
      trimX = cx;
      trimY = backH + 0.028;
      trimZ = cz + backLocalZ;
      trimW = backW + 0.02;
      batch.trimGlowSpecs.push({
        x: trimX,
        y: trimY,
        z: trimZ,
        sx: trimW,
        sy: 0.055,
        sz: 0.11,
        colorHex: taskStatusColor.hex,
      });
    } else {
      const back = new THREE.Mesh(SHARED_UNIT_BOX_GEO, sharedMats.cubicleBackMat);
      back.userData.sharedGeometry = true;
      if (shareStaticMats) back.userData.sharedMaterial = true;
      back.scale.set(backW, backH, 0.09);
      back.position.set(0, backH / 2, backLocalZ);
      back.castShadow = true;
      back.receiveShadow = true;
      group.add(back);

      trimGlowMat = new THREE.MeshStandardMaterial({
        color: taskStatusColor.hex,
        emissive: taskStatusColor.hex,
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.3,
      });
      const topRail = new THREE.Mesh(SHARED_UNIT_BOX_GEO, trimGlowMat);
      topRail.userData.sharedGeometry = true;
      topRail.scale.set(backW + 0.02, 0.055, 0.11);
      topRail.position.set(0, backH + 0.028, backLocalZ);
      topRail.castShadow = false;
      group.add(topRail);
    }
  }

  const deskZ = plan.desk.z - cz;
  const deskScaleX = plan.desk.sx;
  const deskScaleZ = plan.desk.sz;
  const deskTargetW = deskScaleX * 3.8;
  const deskTopY = 0.84;
  const deskRotY = plan.desk.rotY;

  if (batch) {
    batch.deskInstances.push(plan.desk);
  } else {
    const deskModel = cloneModel("desk");
    if (deskModel) {
      deskModel.scale.set(deskScaleX, 1, deskScaleZ);
      deskModel.position.set(0, 0, deskZ);
      deskModel.rotation.y = deskRotY;
      group.add(deskModel);
    } else {
      const fallbackDesk = new THREE.Mesh(SHARED_UNIT_BOX_GEO, sharedMats.deskFallbackMat);
      fallbackDesk.userData.sharedGeometry = true;
      if (shareStaticMats) fallbackDesk.userData.sharedMaterial = true;
      fallbackDesk.scale.set(deskTargetW, 0.08, 1.2 * deskScaleZ);
      fallbackDesk.position.set(0, deskTopY, deskZ);
      fallbackDesk.castShadow = true;
      fallbackDesk.receiveShadow = true;
      group.add(fallbackDesk);
    }
  }

  const accentW = Math.max(0.6, deskTargetW - 0.06);
  const accentHalfD = 0.65 * deskScaleZ + 0.012;
  if (batch) {
    accentStartIdx = batch.deskAccentSpecs.length;
    batch.deskAccentSpecs.push(
      {
        x: cx,
        y: 0.802,
        z: cz + deskZ - accentHalfD,
        sx: accentW,
        sy: 0.032,
        sz: 0.024,
        colorHex: taskStatusColor.hex,
      },
      {
        x: cx,
        y: 0.802,
        z: cz + deskZ + accentHalfD,
        sx: accentW,
        sy: 0.032,
        sz: 0.024,
        colorHex: taskStatusColor.hex,
      },
    );
    batch.batchedHighlights.set(zone.id, {
      zoneId: zone.id,
      cx,
      cz,
      zw,
      zd,
      isMain,
      deskZWorld: cz + deskZ,
      accentW,
      accentHalfD,
      hasTrim: !isMain,
      trimX,
      trimY,
      trimZ,
      trimW,
      floorIdx,
      borderStartIdx,
      accentStartIdx,
      trimIdx,
      colorHex: taskStatusColor.hex,
    });
  } else {
    deskAccentMat = new THREE.MeshStandardMaterial({
      color: taskStatusColor.hex,
      emissive: taskStatusColor.hex,
      emissiveIntensity: 0.62,
      roughness: 0.24,
      metalness: 0.25,
    });
    const accentBarsMesh = new THREE.Mesh(
      createDualAccentBarGeometry(accentW, deskZ, accentHalfD),
      deskAccentMat,
    );
    accentBarsMesh.castShadow = false;
    accentBarsMesh.receiveShadow = false;
    group.add(accentBarsMesh);
  }

  const screenMat = getMonitorScreenMaterial(zone.status, brand, offline, anisotropy);
  const monitorMaterials: THREE.MeshStandardMaterial[] = [screenMat];
  const monitorScreenMeshes: MonitorScreenTarget[] = [];
  const monitorOffsets = isMain ? [-0.74, 0.74] : [0];
  const monZ = deskZ - dir * 0.24;
  const monitorProtoParts = batch ? getModelPrototypeParts("monitor") : null;

  for (const mx of monitorOffsets) {
    const monScale = isMain ? 0.96 : 0.84;
    const monRotY = deskRotY + (isMain ? (mx < 0 ? 0.16 : -0.16) * dir : 0);

    if (batch && monitorProtoParts && monitorProtoParts.length > 0) {
      batch.monitorChassisInstances.push({
        x: cx + mx,
        y: deskTopY,
        z: cz + monZ,
        sx: monScale,
        sy: monScale,
        sz: monScale,
        rotY: monRotY,
      });
      const screenHolder = new THREE.Group();
      screenHolder.position.set(mx, deskTopY, monZ);
      screenHolder.rotation.y = monRotY;
      screenHolder.scale.setScalar(monScale);
      screenHolder.updateMatrix();
      screenHolder.matrixAutoUpdate = false;
      for (let pi = 0; pi < monitorProtoParts.length; pi += 1) {
        const part = monitorProtoParts[pi]!;
        if (!part.materialNameLower.includes("monitorscreenmat")) continue;
        const screenMesh = new THREE.Mesh(part.geo, screenMat);
        screenMesh.userData.sharedGeometry = true;
        screenMesh.userData.sharedMaterial = true;
        screenMesh.matrixAutoUpdate = false;
        screenMesh.matrix.copy(part.localMatrix);
        screenHolder.add(screenMesh);
        monitorScreenMeshes.push({ mesh: screenMesh, materialIndex: null });
      }
      group.add(screenHolder);
    } else {
      const monModel = cloneModel("monitor");
      if (monModel) {
        monModel.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          obj.castShadow = isMain;
          obj.userData.sharedMaterial = true;
          if (Array.isArray(obj.material)) {
            let replaced = false;
            const next = obj.material.map((m, idx) => {
              if (m.name.toLowerCase().includes("monitorscreenmat")) {
                replaced = true;
                monitorScreenMeshes.push({ mesh: obj, materialIndex: idx });
                return screenMat;
              }
              return m;
            });
            if (replaced) {
              obj.material = next;
            }
          } else if (obj.material && obj.material.name.toLowerCase().includes("monitorscreenmat")) {
            obj.material = screenMat;
            monitorScreenMeshes.push({ mesh: obj, materialIndex: null });
          }
        });
        monModel.scale.setScalar(monScale);
        monModel.position.set(mx, deskTopY, monZ);
        monModel.rotation.y = monRotY;
        group.add(monModel);
      } else {
        const fallbackMon = createFallbackMonitor(screenMat, isMain);
        monitorScreenMeshes.push({ mesh: fallbackMon.screen, materialIndex: null });
        fallbackMon.group.scale.setScalar(monScale);
        fallbackMon.group.position.set(mx, deskTopY, monZ);
        fallbackMon.group.rotation.y = monRotY;
        group.add(fallbackMon.group);
      }
    }
  }

  const { seating, chair, rolledOutChair } = plan;
  const { robotScale: agentScale, chairScale } = seating.fit;
  const seatZ = deskZ + dir * seating.seatToDesk;
  const baseRotY = chair.rotY;
  let chairModel: THREE.Object3D | null = null;
  let chairSeat: THREE.Object3D | null = null;
  let chairBatchIdx = -1;

  if (batch && batch.hasChairProto) {
    chairBatchIdx = batch.chairInstances.length;
    batch.chairInstances.push({
      x: cx,
      z: rolledOutChair.z,
      scale: chairScale,
      rotY: baseRotY,
      seatLift: seating.seatLift,
    });
  } else {
    chairModel = cloneModel("ergo-chair");
    if (chairModel) {
      if (!isMain) {
        chairModel.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = false;
          }
        });
      }
      chairModel.scale.setScalar(chairScale);
      chairModel.position.set(0, 0, rolledOutChair.z - cz);
      chairModel.rotation.y = baseRotY;
      chairSeat = chairModel.getObjectByName("SeatPivot")!;
      chairSeat.position.y = seating.seatLift;
      group.add(chairModel);
    }
  }

  const robot = seatRobot(
    brand,
    seatZ,
    baseRotY,
    seating,
    Math.abs(Math.sin(cx * 12.9898 + cz * 78.233) * 43758.5453) % 1,
    previousRobot,
  );
  robot.root.visible = !offline;
  group.add(robot.root);
  if (batch) {
    group.updateMatrix();
    group.matrixAutoUpdate = false;
  }

  if (!isMain) {
    labels.push({
      id: `sub:${zone.id}`,
      kind: "subagent",
      text: subagentLabelText(zone),
      color: taskStatusColor.css,
      statusClass: taskStatusColor.statusClass,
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
      baseY: ROBOT_BASE_Y,
      baseChairZ: chair.z - cz,
      baseRotY,
      scootDir: dir,
      stationGroup: group,
      halfW: zw / 2,
      halfD: zd / 2,
      accentHex: taskStatusColor.hex,
      robot,
      root: robot.root,
      chair: chairModel,
      chairSeat,
      chairBatchIdx,
      chairScale,
      chairPlan: chair,
      chairWorldX: cx,
      chairBaseWorldZ: chair.z,
      seatLift: seating.seatLift,
      lastChairScootZ: rolledOutChair.z - chair.z,
      lastChairRotY: baseRotY,
      lastChairBounce: 0,
      worker: robot.worker,
      brandEmblem: robot.brandEmblem,
      monitorMaterials,
      monitorScreenMeshes,
      floorGlowMat,
      borderGlowMat,
      trimGlowMat,
      deskAccentMat,
      lastErrorSmokeAt: 0,
    },
  };
}

export function buildOfficeWorld3D(
  layout: OfficeLayout,
  maxAnisotropy = 8,
  extraBoundsRects: readonly Rect[] = [],
  unbatchedZoneIds?: ReadonlySet<string>,
  exteriorWalkMaxZ?: number,
  previous?: BuiltOfficeWorld,
): BuiltOfficeWorld {
  const root = new THREE.Group();
  const floors = new THREE.Group();
  root.add(floors);
  const agentRigs: AnimatedAgentRig[] = [];
  const agentRigByZoneId = new Map<string, AnimatedAgentRig>();
  const zoneHighlights = new Map<string, ZoneHighlightMats>();
  const labels: WorldLabelAnchor[] = [];
  const mats = getOfficeSharedMaterials(maxAnisotropy);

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
  if (layout.janitorRoom) {
    const jr = layout.janitorRoom.rect;
    bMinX = Math.min(bMinX, toWorldX(jr.x));
    bMaxX = Math.max(bMaxX, toWorldX(jr.x + jr.w));
    bMinZ = Math.min(bMinZ, toWorldZ(jr.y));
    bMaxZ = Math.max(bMaxZ, toWorldZ(jr.y + jr.h));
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

  const qCX = Math.round(occCX / 4) * 4;
  const qCZ = Math.round(occCZ / 4) * 4;
  const qW = Math.ceil((occW + Math.abs(qCX - occCX) * 2) / 12) * 12;
  const qD = Math.ceil((occD + Math.abs(qCZ - occCZ) * 2) / 12) * 12;
  const exteriorFootprint: ExteriorFootprint = {
    key: `${qW}:${qD}:${qCX}:${qCZ}`,
    width: qW,
    depth: qD,
    centerX: qCX,
    centerZ: qCZ,
  };

  const hw = layout.hallwayRect;
  const hallW = hw.w * WORLD_SCALE;
  const hallD = hw.h * WORLD_SCALE;
  const hallMinX = toWorldX(hw.x);
  const hallMaxX = hallMinX + hallW;
  const hallMinZ = toWorldZ(hw.y);
  const hallMaxZ = hallMinZ + hallD;
  const hallCX = hallMinX + hallW / 2;
  const hallCZ = hallMinZ + hallD / 2;

  const plinthMargin = 0.14;
  const plinthHeight = 0.24;
  const plinthCenterY = -0.075 - plinthHeight / 2;
  const walkableSlabs: WalkableSlab[] = [];
  const layFloor = (geometry: THREE.BufferGeometry): THREE.BufferGeometry => {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    walkableSlabs.push({ minX: min.x, maxX: max.x, minZ: min.z, maxZ: max.z, top: max.y });
    return geometry;
  };
  const plinthSpecs: WallBoxSpec[] = [
    {
      x: hallCX,
      y: plinthCenterY,
      z: hallCZ,
      sx: hallW + plinthMargin * 2,
      sy: plinthHeight,
      sz: hallD + plinthMargin * 2,
    },
  ];
  for (const room of layout.rooms) {
    const rw = room.rect.w * WORLD_SCALE;
    const rd = room.rect.h * WORLD_SCALE;
    const rx = toWorldX(room.rect.x);
    const rz = toWorldZ(room.rect.y);
    plinthSpecs.push({
      x: rx + rw / 2,
      y: plinthCenterY,
      z: rz + rd / 2,
      sx: rw + plinthMargin * 2,
      sy: plinthHeight,
      sz: rd + plinthMargin * 2,
    });
    const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
    const bridgeZ1 = doorOnBottom ? rz + rd : hallMaxZ;
    const bridgeZ2 = doorOnBottom ? hallMinZ : rz;
    const bridgeD = Math.abs(bridgeZ2 - bridgeZ1) + 0.16;
    plinthSpecs.push({
      x: rx + rw / 2,
      y: plinthCenterY,
      z: (bridgeZ1 + bridgeZ2) / 2,
      sx: rw + plinthMargin * 2,
      sy: plinthHeight,
      sz: bridgeD,
    });
  }
  if (layout.janitorRoom) {
    const jr = layout.janitorRoom.rect;
    const jrw = jr.w * WORLD_SCALE;
    const jrd = jr.h * WORLD_SCALE;
    const jrx = toWorldX(jr.x);
    const jrz = toWorldZ(jr.y);
    plinthSpecs.push({
      x: jrx + jrw / 2,
      y: plinthCenterY,
      z: jrz + jrd / 2,
      sx: jrw + plinthMargin * 2,
      sy: plinthHeight,
      sz: jrd + plinthMargin * 2,
    });
    const bridgeZ1 = jrz + jrd;
    const bridgeZ2 = hallMinZ;
    const bridgeD = Math.abs(bridgeZ2 - bridgeZ1) + 0.16;
    plinthSpecs.push({
      x: jrx + jrw / 2,
      y: plinthCenterY,
      z: (bridgeZ1 + bridgeZ2) / 2,
      sx: jrw + plinthMargin * 2,
      sy: plinthHeight,
      sz: bridgeD,
    });
  }

  const hallFloorGeos: THREE.BufferGeometry[] = [];
  const mainHallGeo = new THREE.BoxGeometry(hallW, 0.08, hallD);
  scaleBoxTopUVs(mainHallGeo, 3.8, 3.8);
  mainHallGeo.translate(hallCX, -0.04, hallCZ);
  hallFloorGeos.push(layFloor(mainHallGeo));

  for (const room of layout.rooms) {
    const rw = room.rect.w * WORLD_SCALE;
    const rd = room.rect.h * WORLD_SCALE;
    const rx = toWorldX(room.rect.x);
    const rz = toWorldZ(room.rect.y);
    const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
    const bridgeZ1 = doorOnBottom ? rz + rd : hallMaxZ;
    const bridgeZ2 = doorOnBottom ? hallMinZ : rz;
    const bridgeSpan = Math.abs(bridgeZ2 - bridgeZ1);
    if (bridgeSpan > 0.04) {
      const bridgeD = bridgeSpan + 0.16;
      const bridgeGeo = new THREE.BoxGeometry(rw, 0.076, bridgeD);
      scaleBoxTopUVs(bridgeGeo, 3.8, 3.8);
      bridgeGeo.translate(rx + rw / 2, -0.042, (bridgeZ1 + bridgeZ2) / 2);
      hallFloorGeos.push(layFloor(bridgeGeo));
    }
  }
  const mergedHallGeo = mergeGeometries(hallFloorGeos, false)!;
  for (const g of hallFloorGeos) g.dispose();
  const hallFloor = new THREE.Mesh(mergedHallGeo, mats.hallMat);
  hallFloor.userData.sharedMaterial = true;
  hallFloor.receiveShadow = true;
  hallFloor.renderOrder = FLOOR_ORDER;
  hallFloor.matrixAutoUpdate = false;
  floors.add(hallFloor);

  const baseSpecs: WallBoxSpec[] = [];
  const capSpecs: WallBoxSpec[] = [];
  const glassSpecs: WallBoxSpec[] = [];
  const mullionSpecs: WallBoxSpec[] = [];
  const doorLightSpecs: WallBoxSpec[] = [];
  const stepSpecs: WallBoxSpec[] = [];

  const t = 0.14;
  const lowH = 0.46;
  const glassH = 1.54;
  const totalH = lowH + glassH;
  const postDepth = 0.19;
  const jambWidth = 0.12;
  const wallSegKeys = new Set<string>();

  const pushWallSeg = (cx: number, cz: number, sx: number, sz: number) => {
    if (sx <= 0.05 && sz <= 0.05) return;
    const isHorizontal = sx > sz;
    const segKey = `${isHorizontal ? "H" : "V"}:${cx.toFixed(2)},${cz.toFixed(2)},${sx.toFixed(2)},${sz.toFixed(2)}`;
    if (wallSegKeys.has(segKey)) return;
    wallSegKeys.add(segKey);

    const span = isHorizontal ? sx : sz;
    const trimSpan = span > 0.22 ? span - 0.08 : span;
    const baseSX = isHorizontal ? trimSpan : sx;
    const baseSZ = isHorizontal ? sz : trimSpan;
    const capH = 0.048;
    const paneH = glassH - capH;
    const capOverhang = 0.026;

    baseSpecs.push({ x: cx, y: lowH / 2, z: cz, sx: baseSX, sy: lowH, sz: baseSZ });
    capSpecs.push({
      x: cx,
      y: lowH + capH / 2,
      z: cz,
      sx: isHorizontal ? trimSpan : sx + capOverhang,
      sy: capH,
      sz: isHorizontal ? sz + capOverhang : trimSpan,
    });
    glassSpecs.push({
      x: cx,
      y: lowH + capH + paneH / 2,
      z: cz,
      sx: isHorizontal ? Math.max(0.02, trimSpan) : Math.max(0.025, sx * 0.26),
      sy: paneH - 0.012,
      sz: isHorizontal ? Math.max(0.025, sz * 0.26) : Math.max(0.02, trimSpan),
    });
    mullionSpecs.push({
      x: cx,
      y: totalH + 0.036,
      z: cz,
      sx: isHorizontal ? trimSpan : sx + 0.016,
      sy: 0.072,
      sz: isHorizontal ? sz + 0.016 : trimSpan,
    });
    const divs = Math.floor(span / 2.8);
    for (let i = 1; i < divs; i += 1) {
      const offset = -span / 2 + (i * span) / divs;
      mullionSpecs.push({
        x: isHorizontal ? cx + offset : cx,
        y: lowH + capH + paneH / 2,
        z: isHorizontal ? cz : cz + offset,
        sx: 0.052,
        sy: paneH,
        sz: 0.052,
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
      y: (totalH + 0.11) / 2,
      z: pz,
      sx: postDepth,
      sy: totalH + 0.11,
      sz: postDepth,
    });
  };

  const pushDoorJamb = (px: number, pz: number, horizontalWall: boolean) => {
    const key = `${px.toFixed(2)},${pz.toFixed(2)}`;
    if (cornerKeys.has(key)) return;
    cornerKeys.add(key);
    mullionSpecs.push({
      x: px,
      y: (totalH + 0.1) / 2,
      z: pz,
      sx: horizontalWall ? jambWidth : postDepth,
      sy: totalH + 0.1,
      sz: horizontalWall ? postDepth : jambWidth,
    });
  };

  interface RoomCutout {
    readonly x0: number;
    readonly x1: number;
    readonly edgeZ: number;
  }
  const northRoomCutouts: RoomCutout[] = [];
  const southRoomCutouts: RoomCutout[] = [];
  const roomFloorGeos: THREE.BufferGeometry[] = [];
  const flapBoardSpecs: FlapBoardSpec[] = [];

  for (const room of layout.rooms) {
    const rw = room.rect.w * WORLD_SCALE;
    const rd = room.rect.h * WORLD_SCALE;
    const rx = toWorldX(room.rect.x);
    const rz = toWorldZ(room.rect.y);

    const floorGeo = new THREE.BoxGeometry(rw, 0.084, rd);
    scaleBoxTopUVs(floorGeo, 3.6, 3.6);
    floorGeo.translate(rx + rw / 2, -0.038, rz + rd / 2);
    roomFloorGeos.push(layFloor(floorGeo));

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
      pushDoorJamb(jx, doorZ, true);
    }
    mullionSpecs.push({
      x: doorLeft + doorW / 2,
      y: totalH + 0.038,
      z: doorZ,
      sx: Math.max(0.1, doorW - jambWidth + 0.02),
      sy: 0.084,
      sz: 0.172,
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
      northRoomCutouts.push({ x0: left, x1: right, edgeZ: bottom });
    }
    if (top >= hallMaxZ - 0.4 && top <= hallMaxZ + 1.4) {
      southRoomCutouts.push({ x0: left, x1: right, edgeZ: top });
    }

    for (const [px, pz] of [
      [left, top],
      [right, top],
      [left, bottom],
      [right, bottom],
    ] as const) {
      pushCornerColumn(px, pz);
    }

    const hallBoardX = doorRight + jambWidth / 2;
    flapBoardSpecs.push({
      id: `hall:${room.id}`,
      zoneId: room.mainDeskZoneId,
      title: room.title,
      colorHex: getTaskStatusColor(room.status).hex,
      x: hallBoardX,
      y: totalH - 0.01,
      z: doorZ,
      align: "start",
      hang: "below",
      maxColumns: Math.min(24, Math.floor((right - hallBoardX - 0.4) / FLAP_WIDTH)),
      maxRows: 3,
    });

    labels.push({
      id: `room:${room.id}`,
      kind: "room",
      text: roomLabelText(room),
      locked: !room.unlocked,
      color: room.ownerColor,
      x: toWorldX(room.doorRect.x + room.doorRect.w / 2),
      y: 2.38,
      z: doorOnBottom ? rz + rd : rz,
    });
  }

  let janitorBucketMop: THREE.Object3D | null = null;
  const janitorRoom: JanitorRoom | undefined = layout.janitorRoom;
  if (janitorRoom) {
    const jrw = janitorRoom.rect.w * WORLD_SCALE;
    const jrd = janitorRoom.rect.h * WORLD_SCALE;
    const jrx = toWorldX(janitorRoom.rect.x);
    const jrz = toWorldZ(janitorRoom.rect.y);

    const jrFloorGeo = new THREE.BoxGeometry(jrw, 0.084, jrd);
    scaleBoxTopUVs(jrFloorGeo, 3.6, 3.6);
    jrFloorGeo.translate(jrx + jrw / 2, -0.038, jrz + jrd / 2);
    roomFloorGeos.push(layFloor(jrFloorGeo));

    const doorX = toWorldX(janitorRoom.doorRect.x);
    const doorW = janitorRoom.doorRect.w * WORLD_SCALE;
    const left = jrx;
    const right = jrx + jrw;
    const top = jrz;
    const bottom = jrz + jrd;
    const doorLeft = doorX;
    const doorRight = doorX + doorW;

    pushWallSeg(left, top + jrd / 2, t, jrd);
    pushWallSeg(right, top + jrd / 2, t, jrd);
    pushWallSeg(left + jrw / 2, top, jrw, t);
    const seg1W = Math.max(0, doorLeft - left);
    const seg2W = Math.max(0, right - doorRight);
    if (seg1W > 0.1) pushWallSeg(left + seg1W / 2, bottom, seg1W, t);
    if (seg2W > 0.1) pushWallSeg(doorRight + seg2W / 2, bottom, seg2W, t);

    for (const jx of [doorLeft, doorRight]) {
      pushDoorJamb(jx, bottom, true);
    }
    mullionSpecs.push({
      x: doorLeft + doorW / 2,
      y: totalH + 0.038,
      z: bottom,
      sx: Math.max(0.1, doorW - jambWidth + 0.02),
      sy: 0.084,
      sz: 0.172,
    });
    doorLightSpecs.push({
      x: doorLeft + doorW / 2,
      y: totalH - 0.01,
      z: bottom,
      sx: Math.max(0.4, doorW - 0.35),
      sy: 0.024,
      sz: 0.04,
    });
    if (bottom >= hallMinZ - 1.4 && bottom <= hallMinZ + 0.4) {
      northRoomCutouts.push({ x0: left, x1: right, edgeZ: bottom });
    }
    for (const [px, pz] of [
      [left, top],
      [right, top],
      [left, bottom],
      [right, bottom],
    ] as const) {
      pushCornerColumn(px, pz);
    }

    labels.push({
      id: `room:${janitorRoom.id}`,
      kind: "room",
      text: janitorRoom.label,
      locked: false,
      color: "#38bdf8",
      x: doorLeft + doorW / 2,
      y: 2.38,
      z: bottom,
    });

    for (const object of planJanitorRoom(layout)) {
      const mesh = cloneModel(object.model, { cloneMaterials: object.model === "furniture/mop_bucket" });
      if (!mesh) continue;
      mesh.position.set(object.x, object.y, object.z);
      mesh.scale.set(object.sx, object.sy, object.sz);
      mesh.rotation.y = object.rotY;
      janitorBucketMop ??= mesh.getObjectByName("BucketMop") ?? null;
      root.add(mesh);
    }
  }

  if (roomFloorGeos.length > 0) {
    const mergedRoomFloorGeo = mergeGeometries(roomFloorGeos, false)!;
    for (const g of roomFloorGeos) g.dispose();
    const roomFloorsMesh = new THREE.Mesh(mergedRoomFloorGeo, mats.roomFloorMat);
    roomFloorsMesh.userData.sharedMaterial = true;
    roomFloorsMesh.receiveShadow = true;
    roomFloorsMesh.renderOrder = FLOOR_ORDER;
    roomFloorsMesh.matrixAutoUpdate = false;
    floors.add(roomFloorsMesh);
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

  const returnWallKeys = new Set<string>();
  const pushReturnWall = (x: number, zA: number, zB: number) => {
    const zMin = Math.min(zA, zB);
    const zMax = Math.max(zA, zB);
    const span = zMax - zMin;
    if (span <= 0.05) return;
    const key = `${x.toFixed(2)},${zMin.toFixed(2)},${zMax.toFixed(2)}`;
    if (returnWallKeys.has(key)) return;
    returnWallKeys.add(key);
    pushWallSeg(x, (zMin + zMax) / 2, t, span);
  };

  const northCutoutRanges: Array<readonly [number, number]> = northRoomCutouts.map((c) => [
    c.x0,
    c.x1,
  ]);
  for (const [x0, x1] of subtractSpans(hallMinX, hallMaxX, northCutoutRanges)) {
    pushWallSeg((x0 + x1) / 2, hallMinZ, x1 - x0, t);
    const leftAdj = northRoomCutouts.find((c) => Math.abs(c.x1 - x0) < 0.08);
    const rightAdj = northRoomCutouts.find((c) => Math.abs(c.x0 - x1) < 0.08);
    if (leftAdj && hallMinZ - leftAdj.edgeZ > 0.05) {
      pushReturnWall(x0, leftAdj.edgeZ, hallMinZ);
      pushCornerColumn(x0, hallMinZ);
    } else if (x0 > hallMinX + 0.08) {
      pushDoorJamb(x0, hallMinZ, true);
    }
    if (rightAdj && hallMinZ - rightAdj.edgeZ > 0.05) {
      pushReturnWall(x1, rightAdj.edgeZ, hallMinZ);
      pushCornerColumn(x1, hallMinZ);
    } else if (x1 < hallMaxX - 0.08) {
      pushDoorJamb(x1, hallMinZ, true);
    }
    if (leftAdj && rightAdj && x1 - x0 < 3.5) {
      const gapZ = Math.min(leftAdj.edgeZ, rightAdj.edgeZ);
      const gapD = hallMinZ - gapZ;
      if (gapD > 0.05) {
        plinthSpecs.push({
          x: (x0 + x1) / 2,
          y: -0.042,
          z: (gapZ + hallMinZ) / 2,
          sx: x1 - x0 + 0.16,
          sy: 0.078,
          sz: gapD + 0.16,
        });
        plinthSpecs.push({
          x: (x0 + x1) / 2,
          y: plinthCenterY,
          z: (gapZ + hallMinZ) / 2,
          sx: x1 - x0 + plinthMargin * 2,
          sy: plinthHeight,
          sz: gapD + 0.16,
        });
      }
    }
  }
  for (const c of northRoomCutouts) {
    if (hallMinZ - c.edgeZ <= 0.05) continue;
    if (Math.abs(c.x0 - hallMinX) < 0.08) {
      pushReturnWall(c.x0, c.edgeZ, hallMinZ);
    }
    if (Math.abs(c.x1 - hallMaxX) < 0.08) {
      pushReturnWall(c.x1, c.edgeZ, hallMinZ);
    }
  }

  const pushEntranceSteps = (
    pathLength: number,
    place: (along: number, width: number, y: number, height: number, depth: number) => WallBoxSpec,
  ) => {
    const bottomY = -0.38;
    for (const { width, depth, topY, start } of ENTRANCE_STEPS) {
      const height = topY - bottomY;
      stepSpecs.push(place(start + depth / 2, width, bottomY + height / 2, height, depth));
    }
    const stepsEnd = 1.36;
    if (pathLength <= stepsEnd + 0.04) return;
    const apronDepth = pathLength - stepsEnd + 0.08;
    stepSpecs.push(place(stepsEnd - 0.04 + apronDepth / 2, 3.56, -0.345, 0.06, apronDepth));
  };

  const mainDoorW = Math.min(2.8, Math.max(0, hallW - 1.2));
  const mainDoorLeft = hallCX - mainDoorW / 2;
  const mainDoorRight = hallCX + mainDoorW / 2;
  const southCutoutRanges: Array<readonly [number, number]> = southRoomCutouts.map((c) => [
    c.x0,
    c.x1,
  ]);
  const southEntranceClear =
    mainDoorW >= 1.2 &&
    !southCutoutRanges.some(([a, b]) => a < mainDoorRight + 0.15 && b > mainDoorLeft - 0.15);

  const allSouthCutouts: Array<readonly [number, number]> = [...southCutoutRanges];
  if (southEntranceClear) {
    allSouthCutouts.push([mainDoorLeft, mainDoorRight]);
    for (const jx of [mainDoorLeft, mainDoorRight]) {
      pushDoorJamb(jx, hallMaxZ, true);
    }
    mullionSpecs.push({
      x: hallCX,
      y: totalH + 0.038,
      z: hallMaxZ,
      sx: Math.max(0.1, mainDoorW - jambWidth + 0.02),
      sy: 0.084,
      sz: 0.172,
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
      const walkInnerZ = exteriorWalkMaxZ ?? qCZ + qD / 2 + 1.45;
      pushEntranceSteps(walkInnerZ - hallMaxZ, (along, width, y, height, depth) => ({
        x: hallCX,
        y,
        z: hallMaxZ + along,
        sx: width,
        sy: height,
        sz: depth,
      }));
    }
  }

  for (const [x0, x1] of subtractSpans(hallMinX, hallMaxX, allSouthCutouts)) {
    pushWallSeg((x0 + x1) / 2, hallMaxZ, x1 - x0, t);
    const isMainLeft = southEntranceClear && Math.abs(x1 - mainDoorLeft) < 0.05;
    const isMainRight = southEntranceClear && Math.abs(x0 - mainDoorRight) < 0.05;
    const leftAdj = isMainRight ? undefined : southRoomCutouts.find((c) => Math.abs(c.x1 - x0) < 0.08);
    const rightAdj = isMainLeft ? undefined : southRoomCutouts.find((c) => Math.abs(c.x0 - x1) < 0.08);
    if (leftAdj && leftAdj.edgeZ - hallMaxZ > 0.05) {
      pushReturnWall(x0, hallMaxZ, leftAdj.edgeZ);
      pushCornerColumn(x0, hallMaxZ);
    } else if (x0 > hallMinX + 0.08 && !isMainRight) {
      pushDoorJamb(x0, hallMaxZ, true);
    }
    if (rightAdj && rightAdj.edgeZ - hallMaxZ > 0.05) {
      pushReturnWall(x1, hallMaxZ, rightAdj.edgeZ);
      pushCornerColumn(x1, hallMaxZ);
    } else if (x1 < hallMaxX - 0.08 && !isMainLeft) {
      pushDoorJamb(x1, hallMaxZ, true);
    }
    if (leftAdj && rightAdj && x1 - x0 < 3.5) {
      const gapZ = Math.max(leftAdj.edgeZ, rightAdj.edgeZ);
      const gapD = gapZ - hallMaxZ;
      if (gapD > 0.05) {
        plinthSpecs.push({
          x: (x0 + x1) / 2,
          y: -0.042,
          z: (hallMaxZ + gapZ) / 2,
          sx: x1 - x0 + 0.16,
          sy: 0.078,
          sz: gapD + 0.16,
        });
        plinthSpecs.push({
          x: (x0 + x1) / 2,
          y: plinthCenterY,
          z: (hallMaxZ + gapZ) / 2,
          sx: x1 - x0 + plinthMargin * 2,
          sy: plinthHeight,
          sz: gapD + 0.16,
        });
      }
    }
  }
  for (const c of southRoomCutouts) {
    if (c.edgeZ - hallMaxZ <= 0.05) continue;
    if (Math.abs(c.x0 - hallMinX) < 0.08) {
      pushReturnWall(c.x0, hallMaxZ, c.edgeZ);
    }
    if (Math.abs(c.x1 - hallMaxX) < 0.08) {
      pushReturnWall(c.x1, hallMaxZ, c.edgeZ);
    }
  }

  const animatedDoors: AnimatedDoubleDoor[] = [];

  const pushDoubleGlassDoor = (
    id: string,
    cx: number,
    cz: number,
    spanW: number,
    rotY: number,
  ) => {
    const leafW = Math.max(0.42, spanW / 2 - 0.04);
    const leafH = totalH - 0.04;
    const frameT = 0.055;
    const depth = 0.052;
    const cosD = Math.cos(rotY);
    const sinD = Math.sin(rotY);

    const buildLeafPivot = (side: -1 | 1): THREE.Group => {
      const pivLocalX = side * (spanW / 2 - 0.03);
      const pivot = new THREE.Group();
      pivot.position.set(cx + pivLocalX * cosD, 0, cz - pivLocalX * sinD);
      pivot.rotation.y = rotY;
      pivot.matrixAutoUpdate = true;

      const offsetX = -side * (leafW / 2);

      const addBox = (
        lx: number,
        ly: number,
        lz: number,
        sx: number,
        sy: number,
        sz: number,
        mat: THREE.Material,
        receiveShadow: boolean,
      ) => {
        const mesh = new THREE.Mesh(SHARED_UNIT_BOX_GEO, mat);
        mesh.userData.sharedGeometry = true;
        mesh.userData.sharedMaterial = true;
        mesh.position.set(lx, ly, lz);
        mesh.scale.set(sx, sy, sz);
        mesh.castShadow = false;
        mesh.receiveShadow = receiveShadow;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        pivot.add(mesh);
      };

      addBox(offsetX, leafH / 2 + 0.02, 0, leafW - frameT * 1.6, leafH - frameT * 2.4, 0.018, mats.doorGlassMat, false);
      addBox(offsetX, leafH - frameT / 2 + 0.02, 0, leafW, frameT, depth, mats.doorFrameMat, true);
      addBox(offsetX, frameT * 1.1 + 0.01, 0, leafW, frameT * 2.2, depth, mats.doorFrameMat, true);
      addBox(-side * (frameT / 2), leafH / 2 + 0.02, 0, frameT, leafH, depth, mats.doorFrameMat, true);
      addBox(-side * (leafW - frameT / 2), leafH / 2 + 0.02, 0, frameT, leafH, depth, mats.doorFrameMat, true);

      for (const hz of [-0.045, 0.045]) {
        const handle = new THREE.Mesh(SHARED_DOOR_HANDLE_GEO, mats.doorHandleMat);
        handle.userData.sharedGeometry = true;
        handle.userData.sharedMaterial = true;
        handle.position.set(-side * (leafW - 0.14), 1.02, hz);
        handle.matrixAutoUpdate = false;
        handle.updateMatrix();
        pivot.add(handle);
      }

      pivot.updateMatrixWorld(true);
      root.add(markPassable(pivot, "door"));
      return pivot;
    };

    const leftPivot = buildLeafPivot(-1);
    const rightPivot = buildLeafPivot(1);
    animatedDoors.push({
      id,
      cx,
      cz,
      rotY,
      spanW,
      maxOpenRad: 1.42,
      leftPivot,
      rightPivot,
      currentAngle: 0,
      holdOpenSec: 0,
      lastSwingDir: -1,
    });
  };

  if (southEntranceClear) {
    pushDoubleGlassDoor("south-entrance", hallCX, hallMaxZ, mainDoorW, 0);
  }
  if (janitorRoom) {
    const jDoorCX = toWorldX(janitorRoom.doorRect.x + janitorRoom.doorRect.w / 2);
    const jDoorW = janitorRoom.doorRect.w * WORLD_SCALE;
    const jDoorZ = toWorldZ(janitorRoom.rect.y + janitorRoom.rect.h);
    pushDoubleGlassDoor("janitor-door", jDoorCX, jDoorZ, jDoorW, 0);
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
      pushDoorJamb(hallMinX, jz, false);
    }
    mullionSpecs.push({
      x: hallMinX,
      y: totalH + 0.038,
      z: hallCZ,
      sx: 0.172,
      sy: 0.084,
      sz: Math.max(0.1, westDoorW - jambWidth + 0.02),
    });
    pushDoubleGlassDoor("west-park-door", hallMinX, hallCZ, westDoorW, Math.PI / 2);
    pushEntranceSteps(hallMinX - (qCX - qW / 2 - 1.45), (along, width, y, height, depth) => ({
      x: hallMinX - along,
      y,
      z: hallCZ,
      sx: depth,
      sy: height,
      sz: width,
    }));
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
      pushDoorJamb(hallMaxX, jz, false);
    }
    mullionSpecs.push({
      x: hallMaxX,
      y: totalH + 0.038,
      z: (eastDoorTop + eastDoorBottom) / 2,
      sx: 0.172,
      sy: 0.084,
      sz: Math.max(0.1, eastDoorSpan - jambWidth + 0.02),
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

  const door = layout.newRoomDoor;
  const dw = door.rect.w * WORLD_SCALE;
  const dd = door.rect.h * WORLD_SCALE;
  const dx = toWorldX(door.rect.x + door.rect.w / 2);
  const dz = toWorldZ(door.rect.y + door.rect.h / 2);
  const patioLeft = dx - dw / 2;
  const patioRight = dx + dw / 2;
  const patioTop = dz - dd / 2;
  const patioBottom = dz + dd / 2;

  plinthSpecs.push({
    x: dx,
    y: -0.155,
    z: dz,
    sx: dw + 0.34,
    sy: 0.24,
    sz: dd + 0.34,
  });

  for (const { x, y, z, sx, sy, sz } of [...plinthSpecs, ...stepSpecs]) {
    walkableSlabs.push({ minX: x - sx / 2, maxX: x + sx / 2, minZ: z - sz / 2, maxZ: z + sz / 2, top: y + sy / 2 });
  }

  const foundation = buildInstancedBoxes(plinthSpecs, mats.plinthMat, false, true, true)!;
  foundation.renderOrder = FOUNDATION_ORDER;
  root.add(foundation);

  for (const inst of [
    buildInstancedBoxes(stepSpecs, mats.stepMat, false, true, true),
    buildInstancedBoxes(baseSpecs, mats.wallBaseMat, true, true, true),
    buildInstancedBoxes(capSpecs, mats.wallCapMat, true, true, true),
    buildInstancedBoxes(glassSpecs, mats.wallGlassMat, false, false, true),
    buildInstancedBoxes(mullionSpecs, mats.wallMullionMat, false, true, true),
    buildInstancedBoxes(doorLightSpecs, mats.doorLightMat, false, false, true),
  ]) {
    if (inst) root.add(inst);
  }

  const roomFacingSouth = new Set<string>();
  const roomOffline = new Set<string>();
  const roomLightSpecs: RoomLightSpec[] = [];
  for (const room of layout.rooms) {
    if (room.doorRect.y < room.rect.y + room.rect.h / 2) {
      roomFacingSouth.add(room.id);
    }
    if (!room.hostEnabled) {
      roomOffline.add(room.id);
    }
    roomLightSpecs.push({
      roomId: room.id,
      x: toWorldX(room.rect.x + room.rect.w / 2),
      y: 3.1,
      z: toWorldZ(room.rect.y + room.rect.h / 2),
      offline: !room.hostEnabled,
    });
  }
  if (janitorRoom) {
    roomLightSpecs.push({
      roomId: janitorRoom.id,
      x: toWorldX(janitorRoom.rect.x + janitorRoom.rect.w / 2),
      y: 3.1,
      z: toWorldZ(janitorRoom.rect.y + janitorRoom.rect.h / 2),
      offline: false,
    });
  }

  const hallLightPos = { x: hallCX, y: 3.3, z: hallCZ };

  const chairProtoParts: readonly PrototypePart[] | null = getModelPrototypeParts("ergo-chair");
  const batch: WorkstationBatchCollectors = {
    deskInstances: [],
    chairInstances: [],
    monitorChassisInstances: [],
    cubicleBackSpecs: [],
    slatFeltSpecs: [],
    slatWoodSpecs: [],
    floorGlowSpecs: [],
    borderGlowSpecs: [],
    deskAccentSpecs: [],
    trimGlowSpecs: [],
    batchedHighlights: new Map(),
    hasChairProto: Boolean(chairProtoParts && chairProtoParts.length > 0),
  };

  for (const zone of layout.zones) {
    if (zone.kind !== "main_desk" && zone.kind !== "cubicle") continue;
    const facingSouth = Boolean(zone.roomId && roomFacingSouth.has(zone.roomId));
    const isOffline = Boolean(zone.roomId && roomOffline.has(zone.roomId));
    const isUnbatched = Boolean(unbatchedZoneIds?.has(zone.id));
    const { group, rig } = buildWorkstation(
      zone,
      zone.kind === "main_desk",
      facingSouth,
      maxAnisotropy,
      labels,
      mats,
      isOffline,
      isUnbatched ? undefined : batch,
      true,
      previous?.agentRigByZoneId.get(zone.id)?.robot,
    );
    root.add(group);
    agentRigs.push(rig);
    agentRigByZoneId.set(rig.zoneId, rig);
    if (rig.floorGlowMat && rig.borderGlowMat && rig.deskAccentMat) {
      zoneHighlights.set(zone.id, {
        floor: rig.floorGlowMat,
        border: rig.borderGlowMat,
        trim: rig.trimGlowMat,
        deskAccent: rig.deskAccentMat,
      });
    }
    const isMain = zone.kind === "main_desk";
    const partitionW = isMain ? Math.min(zone.rect.w * WORLD_SCALE - 0.5, 5.2) + 0.16 : Math.max(1.2, zone.rect.w * WORLD_SCALE - 0.7);
    flapBoardSpecs.push({
      id: `desk:${zone.id}`,
      zoneId: zone.id,
      title: zone.label,
      colorHex: rig.accentHex,
      x: toWorldX(zone.rect.x + zone.rect.w / 2),
      y: isMain ? 1.72 : 1.235,
      z: facingSouth ? toWorldZ(zone.rect.y + zone.rect.h) - 0.08 : toWorldZ(zone.rect.y) + 0.08,
      align: "center",
      hang: "above",
      maxColumns: Math.floor((partitionW - 0.15) / FLAP_WIDTH),
      maxRows: 2,
    });
  }

  const flapBoards = buildFlapBoards(flapBoardSpecs, mats.wallMullionMat, mats.batchTrimGlowMat);
  root.add(flapBoards.root);

  for (const inst of [
    buildInstancedBoxes(batch.cubicleBackSpecs, mats.cubicleBackMat, true, true, true),
    buildInstancedBoxes(batch.slatFeltSpecs, mats.slatFeltMat, false, true, true),
    buildInstancedBoxes(batch.slatWoodSpecs, mats.slatWoodMat, false, true, true),
  ]) {
    if (inst) root.add(inst);
  }

  const floorGlowInst = buildColoredInstancedPlanes(batch.floorGlowSpecs, mats.batchFloorGlowMat);
  const borderGlowInst = buildColoredInstancedPlanes(batch.borderGlowSpecs, mats.batchBorderGlowMat);
  const deskAccentInst = buildColoredInstancedBoxes(batch.deskAccentSpecs, mats.batchDeskAccentMat);
  const trimGlowInst = buildColoredInstancedBoxes(batch.trimGlowSpecs, mats.batchTrimGlowMat);
  for (const inst of [floorGlowInst, borderGlowInst, deskAccentInst, trimGlowInst]) {
    if (inst) root.add(inst);
  }

  const activeOverlayGroup = new THREE.Group();
  activeOverlayGroup.visible = false;
  const activeFloorMesh = new THREE.Mesh(SHARED_UNIT_PLANE_GEO, mats.activeFloorGlowMat);
  activeFloorMesh.userData.sharedGeometry = true;
  activeFloorMesh.userData.sharedMaterial = true;
  activeFloorMesh.rotation.x = -Math.PI / 2;
  const activeBorderEdges: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i += 1) {
    const edge = new THREE.Mesh(SHARED_UNIT_PLANE_GEO, mats.activeBorderGlowMat);
    edge.userData.sharedGeometry = true;
    edge.userData.sharedMaterial = true;
    edge.rotation.x = -Math.PI / 2;
    activeBorderEdges.push(edge);
    activeOverlayGroup.add(edge);
  }
  const activeAccentBars: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i += 1) {
    const bar = new THREE.Mesh(SHARED_UNIT_BOX_GEO, mats.activeDeskAccentMat);
    bar.userData.sharedGeometry = true;
    bar.userData.sharedMaterial = true;
    activeAccentBars.push(bar);
    activeOverlayGroup.add(bar);
  }
  const activeTrimBar = new THREE.Mesh(SHARED_UNIT_BOX_GEO, mats.activeTrimGlowMat);
  activeTrimBar.userData.sharedGeometry = true;
  activeTrimBar.userData.sharedMaterial = true;
  activeOverlayGroup.add(activeFloorMesh, activeTrimBar);
  root.add(activeOverlayGroup);

  const batchedDesks = buildInstancedGLB("desk", batch.deskInstances, {
    castShadow: true,
    receiveShadow: true,
  });
  if (batchedDesks) {
    root.add(batchedDesks);
  } else {
    for (const tr of batch.deskInstances) {
      const fb = new THREE.Mesh(
        new THREE.BoxGeometry(3.8 * tr.sx, 0.08, 1.2 * tr.sz),
        mats.deskFallbackMat,
      );
      fb.userData.sharedMaterial = true;
      fb.position.set(tr.x, 0.84, tr.z);
      fb.updateMatrix();
      fb.matrixAutoUpdate = false;
      root.add(fb);
    }
  }

  const batchedMonitorChassis = buildInstancedGLB("monitor", batch.monitorChassisInstances, {
    castShadow: false,
    receiveShadow: true,
    excludeMaterialKeyword: "monitorscreenmat",
  });
  if (batchedMonitorChassis) {
    root.add(batchedMonitorChassis);
  }

  const chairInstMeshes: ChairInstances[] = [];
  if (batch.chairInstances.length > 0 && chairProtoParts && chairProtoParts.length > 0) {
    const chairGroup = new THREE.Group();
    chairGroup.matrixAutoUpdate = false;
    for (let p = 0; p < chairProtoParts.length; p += 1) {
      const part = chairProtoParts[p]!;
      const inst = new THREE.InstancedMesh(part.geo, part.mat, batch.chairInstances.length);
      inst.castShadow = false;
      inst.receiveShadow = true;
      inst.userData.sharedGeometry = true;
      inst.userData.sharedMaterial = true;
      inst.matrixAutoUpdate = false;
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const instances = { mesh: inst, part };
      for (const [i, { x, z, scale, rotY, seatLift }] of batch.chairInstances.entries()) {
        setChairMatrix(instances, i, x, z, scale, seatLift, rotY, rotY);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      chairGroup.add(inst);
      chairInstMeshes.push(instances);
    }
    root.add(chairGroup);
  }

  const patioDeckGeo = new THREE.BoxGeometry(dw + 0.08, 0.09, dd + 0.08);
  scaleBoxTopUVs(patioDeckGeo, 2.4, 2.4);
  patioDeckGeo.translate(dx, -0.02, dz);

  const bridgeW = Math.max(0.4, patioLeft - hallMaxX + 0.24);
  const bridgeD = Math.min(dd - 0.6, eastDoorSpan + 0.36);
  const bridgeGeo = new THREE.BoxGeometry(bridgeW, 0.082, bridgeD);
  scaleBoxTopUVs(bridgeGeo, 2.4, 2.4);
  bridgeGeo.translate(hallMaxX + (patioLeft - hallMaxX) / 2, -0.024, dz);

  const mergedPatioGeo = mergeGeometries([layFloor(patioDeckGeo), layFloor(bridgeGeo)], false)!;
  patioDeckGeo.dispose();
  bridgeGeo.dispose();
  const patioDeck = new THREE.Mesh(mergedPatioGeo, mats.patioDeckMat);
  patioDeck.userData.sharedMaterial = true;
  patioDeck.receiveShadow = true;
  patioDeck.matrixAutoUpdate = false;
  floors.add(patioDeck);

  const postSpecs: WallBoxSpec[] = [];
  const railSpecs: WallBoxSpec[] = [];
  const lampCapSpecs: WallBoxSpec[] = [];
  const fenceH = 0.74;
  const postW = 0.095;
  const inset = 0.02;
  const fx0 = patioLeft - inset;
  const fx1 = patioRight + inset;
  const fz0 = patioTop - inset;
  const fz1 = patioBottom + inset;

  const pushFenceRun = (xA: number, zA: number, xB: number, zB: number, withPosts: boolean) => {
    const len = Math.hypot(xB - xA, zB - zA);
    if (len < 0.2) return;
    const horiz = Math.abs(xB - xA) >= Math.abs(zB - zA);
    const segs = Math.max(1, Math.round(len / 1.45));
    if (withPosts) {
      for (let i = 0; i <= segs; i += 1) {
        const u = i / segs;
        const px = xA + (xB - xA) * u;
        const pz = zA + (zB - zA) * u;
        postSpecs.push({ x: px, y: fenceH / 2 + 0.02, z: pz, sx: postW, sy: fenceH, sz: postW });
      }
    }
    const cxRun = (xA + xB) / 2;
    const czRun = (zA + zB) / 2;
    for (const ry of [0.22, 0.44, 0.64]) {
      railSpecs.push({
        x: cxRun,
        y: ry,
        z: czRun,
        sx: horiz ? len : 0.045,
        sy: 0.085,
        sz: horiz ? 0.045 : len,
      });
    }
    railSpecs.push({
      x: cxRun,
      y: fenceH + 0.03,
      z: czRun,
      sx: horiz ? len + 0.06 : 0.11,
      sy: 0.042,
      sz: horiz ? 0.11 : len + 0.06,
    });
  };

  pushFenceRun(fx0, fz0, fx1, fz0, true);
  pushFenceRun(fx1, fz0, fx1, fz1, true);
  pushFenceRun(fx0, fz1, fx1, fz1, true);
  const openHalf = Math.min(dd * 0.34, bridgeD / 2 + 0.04);
  const gateTopZ = dz - openHalf;
  const gateBotZ = dz + openHalf;
  const cheekTopLen = Math.max(0, gateTopZ - fz0);
  const cheekBotLen = Math.max(0, fz1 - gateBotZ);
  if (cheekTopLen > 0.24) {
    pushFenceRun(fx0, fz0, fx0, gateTopZ, true);
  }
  if (cheekBotLen > 0.24) {
    pushFenceRun(fx0, gateBotZ, fx0, fz1, true);
  }
  if (fx0 > hallMaxX + 0.08) {
    pushFenceRun(hallMaxX + 0.04, gateTopZ, fx0, gateTopZ, false);
    pushFenceRun(hallMaxX + 0.04, gateBotZ, fx0, gateBotZ, false);
  }

  for (const [bx, bz] of [
    [fx0, fz0],
    [fx1, fz0],
    [fx1, fz1],
    [fx0, fz1],
    [fx0, gateTopZ],
    [fx0, gateBotZ],
  ] as const) {
    lampCapSpecs.push({ x: bx, y: fenceH + 0.095, z: bz, sx: 0.11, sy: 0.075, sz: 0.11 });
    postSpecs.push({ x: bx, y: fenceH + 0.15, z: bz, sx: 0.145, sy: 0.032, sz: 0.145 });
  }

  for (const inst of [
    buildInstancedBoxes(postSpecs, mats.fencePostMat, true, true, true),
    buildInstancedBoxes(railSpecs, mats.fenceCedarMat, true, true, true),
    buildInstancedBoxes(lampCapSpecs, mats.bollardLampMat, false, false, true),
  ]) {
    if (inst) root.add(inst);
  }

  const inlayRing = new THREE.Mesh(SHARED_INLAY_RING_GEO, mats.inlayRingMat);
  inlayRing.userData.sharedGeometry = true;
  inlayRing.userData.sharedMaterial = true;
  inlayRing.rotation.x = -Math.PI / 2;
  inlayRing.position.set(dx, 0.029, dz);
  inlayRing.updateMatrix();
  inlayRing.matrixAutoUpdate = false;
  root.add(inlayRing);

  const innerMedallion = new THREE.Mesh(SHARED_MEDALLION_GEO, mats.patioBorderMat);
  innerMedallion.userData.sharedGeometry = true;
  innerMedallion.userData.sharedMaterial = true;
  innerMedallion.position.set(dx, 0.02, dz);
  innerMedallion.receiveShadow = true;
  innerMedallion.updateMatrix();
  innerMedallion.matrixAutoUpdate = false;
  root.add(innerMedallion);

  const newRoomSpinner = new THREE.Group();
  newRoomSpinner.position.set(dx, 1.32, dz);
  const bar1 = new THREE.Mesh(SHARED_PLUS_BAR_GEO, mats.plusMat);
  bar1.userData.sharedGeometry = true;
  bar1.userData.sharedMaterial = true;
  bar1.matrixAutoUpdate = false;
  const bar2 = new THREE.Mesh(SHARED_PLUS_BAR_GEO, mats.plusMat);
  bar2.userData.sharedGeometry = true;
  bar2.userData.sharedMaterial = true;
  bar2.rotation.z = Math.PI / 2;
  bar2.updateMatrix();
  bar2.matrixAutoUpdate = false;
  newRoomSpinner.add(bar1, bar2);
  root.add(markPassable(newRoomSpinner, "hologram"));

  labels.push({
    id: "portal:connect-t3",
    kind: "portal",
    text: "+ Connect T3",
    x: dx,
    y: 2.26,
    z: dz,
  });

  const vakhterBooth = buildVakhterBooth3D(layout.hallwayRect, previous?.vakhterBooth);
  root.add(vakhterBooth.root);

  root.updateMatrixWorld(true);

  let currentActiveZoneId: string | null = null;
  let currentActiveOverlayHex = -1;
  let chairsDirty = false;

  const positionActiveOverlay = (entry: BatchedZoneHighlightEntry) => {
    activeFloorMesh.position.set(entry.cx, 0.02, entry.cz);
    activeFloorMesh.scale.set(entry.zw - 0.12, entry.zd - 0.12, 1);

    const bw = entry.zw - 0.06;
    const bd = entry.zd - 0.06;
    const thick = entry.isMain ? 0.09 : 0.1;
    const sideLen = Math.max(0.1, bd - thick * 2);

    activeBorderEdges[0]!.position.set(entry.cx, 0.026, entry.cz - bd / 2 + thick / 2);
    activeBorderEdges[0]!.scale.set(bw, thick, 1);
    activeBorderEdges[1]!.position.set(entry.cx, 0.026, entry.cz + bd / 2 - thick / 2);
    activeBorderEdges[1]!.scale.set(bw, thick, 1);
    activeBorderEdges[2]!.position.set(entry.cx - bw / 2 + thick / 2, 0.026, entry.cz);
    activeBorderEdges[2]!.scale.set(thick, sideLen, 1);
    activeBorderEdges[3]!.position.set(entry.cx + bw / 2 - thick / 2, 0.026, entry.cz);
    activeBorderEdges[3]!.scale.set(thick, sideLen, 1);

    activeAccentBars[0]!.position.set(entry.cx, 0.803, entry.deskZWorld - entry.accentHalfD);
    activeAccentBars[0]!.scale.set(entry.accentW + 0.004, 0.034, 0.026);
    activeAccentBars[1]!.position.set(entry.cx, 0.803, entry.deskZWorld + entry.accentHalfD);
    activeAccentBars[1]!.scale.set(entry.accentW + 0.004, 0.034, 0.026);

    if (entry.hasTrim) {
      activeTrimBar.visible = true;
      activeTrimBar.position.set(entry.trimX, entry.trimY + 0.002, entry.trimZ);
      activeTrimBar.scale.set(entry.trimW + 0.004, 0.058, 0.114);
    } else {
      activeTrimBar.visible = false;
    }
    activeOverlayGroup.updateMatrixWorld(true);
  };

  const syncActiveOverlayColor = (hex: number) => {
    if (currentActiveOverlayHex === hex) return;
    currentActiveOverlayHex = hex;
    mats.activeFloorGlowMat.color.setHex(hex);
    mats.activeBorderGlowMat.color.setHex(hex);
    mats.activeDeskAccentMat.color.setHex(hex);
    mats.activeDeskAccentMat.emissive.setHex(hex);
    mats.activeTrimGlowMat.color.setHex(hex);
    mats.activeTrimGlowMat.emissive.setHex(hex);
  };

  return {
    root,
    floors,
    flapBoards,
    bounds: {
      minX: bMinX,
      maxX: bMaxX,
      minZ: bMinZ,
      maxZ: bMaxZ,
      centerX: occCX,
      centerZ: occCZ,
    },
    exteriorFootprint,
    sampleFloorY(x, z) {
      let top: number | null = null;
      for (const slab of walkableSlabs) {
        if (x < slab.minX || x > slab.maxX || z < slab.minZ || z > slab.maxZ) continue;
        if (top === null || slab.top > top) top = slab.top;
      }
      return top;
    },
    agentRigs,
    agentRigByZoneId,
    animatedDoors,
    newRoomSpinner,
    vakhterBooth,
    janitorBucketMop,
    zoneHighlights,
    labels,
    roomLightSpecs,
    hallLightPos,
    setActiveZone(zoneId: string | null, timeSec: number): void {
      flapBoards.update();
      if (currentActiveZoneId && currentActiveZoneId !== zoneId) {
        const prevUnbatched = zoneHighlights.get(currentActiveZoneId);
        if (prevUnbatched) {
          prevUnbatched.floor.opacity = 0.065;
          prevUnbatched.border.opacity = 0.28;
          if (prevUnbatched.trim) prevUnbatched.trim.emissiveIntensity = 0.55;
          prevUnbatched.deskAccent.emissiveIntensity = 0.62;
        }
      }

      if (!zoneId) {
        activeOverlayGroup.visible = false;
        currentActiveZoneId = null;
        return;
      }

      const batched = batch.batchedHighlights.get(zoneId);
      if (batched) {
        if (currentActiveZoneId !== zoneId) {
          positionActiveOverlay(batched);
        }
        syncActiveOverlayColor(batched.colorHex);
        activeOverlayGroup.visible = true;
        const s52 = Math.sin(timeSec * 5.2);
        mats.activeFloorGlowMat.opacity = 0.22 + Math.sin(timeSec * 4.2) * 0.05;
        mats.activeBorderGlowMat.opacity = 0.86 + s52 * 0.14;
        mats.activeDeskAccentMat.emissiveIntensity = 1.45 + s52 * 0.3;
        mats.activeTrimGlowMat.emissiveIntensity = 1.65 + s52 * 0.35;
        currentActiveZoneId = zoneId;
        return;
      }

      activeOverlayGroup.visible = false;
      const unbatched = zoneHighlights.get(zoneId);
      if (unbatched) {
        const s52 = Math.sin(timeSec * 5.2);
        unbatched.floor.opacity = 0.22 + Math.sin(timeSec * 4.2) * 0.05;
        unbatched.border.opacity = 0.86 + s52 * 0.14;
        if (unbatched.trim) unbatched.trim.emissiveIntensity = 1.65 + s52 * 0.35;
        unbatched.deskAccent.emissiveIntensity = 1.45 + s52 * 0.3;
      }
      currentActiveZoneId = zoneId;
    },
    setTaskTitles({ rooms, zones }: OfficeLayout): void {
      for (const room of rooms) flapBoards.setTitle(`hall:${room.id}`, room.title);
      for (const zone of zones) flapBoards.setTitle(`desk:${zone.id}`, zone.label);
    },
    setZoneStatusColor(zoneId: string, hex: number): void {
      flapBoards.setStatusColor(zoneId, hex);
      const rig = agentRigByZoneId.get(zoneId);
      if (rig) {
        rig.accentHex = hex;
        if (rig.floorGlowMat) rig.floorGlowMat.color.setHex(hex);
        if (rig.borderGlowMat) rig.borderGlowMat.color.setHex(hex);
        if (rig.trimGlowMat) {
          rig.trimGlowMat.color.setHex(hex);
          rig.trimGlowMat.emissive.setHex(hex);
        }
        if (rig.deskAccentMat) {
          rig.deskAccentMat.color.setHex(hex);
          rig.deskAccentMat.emissive.setHex(hex);
        }
      }
      const batched = batch.batchedHighlights.get(zoneId);
      if (batched) {
        batched.colorHex = hex;
        scratchColor.setHex(hex);
        if (floorGlowInst && batched.floorIdx >= 0) {
          floorGlowInst.setColorAt(batched.floorIdx, scratchColor);
          if (floorGlowInst.instanceColor) floorGlowInst.instanceColor.needsUpdate = true;
        }
        if (borderGlowInst && batched.borderStartIdx >= 0) {
          for (let k = 0; k < 4; k += 1) {
            borderGlowInst.setColorAt(batched.borderStartIdx + k, scratchColor);
          }
          if (borderGlowInst.instanceColor) borderGlowInst.instanceColor.needsUpdate = true;
        }
        if (deskAccentInst && batched.accentStartIdx >= 0) {
          deskAccentInst.setColorAt(batched.accentStartIdx, scratchColor);
          deskAccentInst.setColorAt(batched.accentStartIdx + 1, scratchColor);
          if (deskAccentInst.instanceColor) deskAccentInst.instanceColor.needsUpdate = true;
        }
        if (trimGlowInst && batched.trimIdx >= 0) {
          trimGlowInst.setColorAt(batched.trimIdx, scratchColor);
          if (trimGlowInst.instanceColor) trimGlowInst.instanceColor.needsUpdate = true;
        }
        if (currentActiveZoneId === zoneId) {
          syncActiveOverlayColor(hex);
        }
      }
    },
    updateRigChair(rig: AnimatedAgentRig): void {
      if (!rig.worker) return;
      const scootZ = rig.worker.scoot * rig.scootDir;
      const rotY = rig.baseRotY + rig.worker.yaw;
      const { bounce } = rig.worker;
      if (rig.chair) {
        rig.chair.position.z = rig.baseChairZ + scootZ;
        rig.chairSeat!.rotation.y = rotY - rig.baseRotY;
        rig.chairSeat!.position.y = rig.seatLift + bounce / rig.chairScale;
        rig.chair.updateMatrixWorld();
        return;
      }
      if (rig.chairBatchIdx < 0 || chairInstMeshes.length === 0) return;
      if (
        Math.abs(scootZ - rig.lastChairScootZ) < 0.0005 &&
        Math.abs(rotY - rig.lastChairRotY) < 0.001 &&
        Math.abs(bounce - rig.lastChairBounce) < 0.001
      ) {
        return;
      }
      rig.lastChairScootZ = scootZ;
      rig.lastChairRotY = rotY;
      rig.lastChairBounce = bounce;
      const { chairBatchIdx, chairWorldX, chairBaseWorldZ, chairScale, seatLift, baseRotY } = rig;
      for (const instances of chairInstMeshes) {
        setChairMatrix(
          instances,
          chairBatchIdx,
          chairWorldX,
          chairBaseWorldZ + scootZ,
          chairScale,
          seatLift + bounce / chairScale,
          baseRotY,
          rotY,
        );
      }
      chairsDirty = true;
    },
    flushDynamicInstances(): void {
      if (!chairsDirty) return;
      chairsDirty = false;
      for (let i = 0; i < chairInstMeshes.length; i += 1) {
        chairInstMeshes[i]!.mesh.instanceMatrix.needsUpdate = true;
      }
    },
    setWeather(night: number, rain: number, _cloudCover: number, _timeSec: number): void {
      const clamped = Math.max(0, Math.min(1, night));
      const warmBoost = Math.max(clamped, rain * 0.45);
      mats.doorLightMat.emissiveIntensity = 0.32 + warmBoost * 0.95;
      mats.bollardLampMat.emissiveIntensity = 0.25 + warmBoost * 1.45;
    },
    setNightFactor(night: number): void {
      const clamped = Math.max(0, Math.min(1, night));
      mats.doorLightMat.emissiveIntensity = 0.32 + clamped * 0.95;
      mats.bollardLampMat.emissiveIntensity = 0.25 + clamped * 1.45;
    },
    dispose(successor) {
      if (successor?.vakhterBooth !== vakhterBooth) vakhterBooth.dispose();
      disposeObjectSafe(root);
    },
  };
}

function createStationSharedMaterials(): {
  slatFeltMat: THREE.MeshStandardMaterial;
  slatWoodMat: THREE.MeshStandardMaterial;
  cubicleBackMat: THREE.MeshStandardMaterial;
  deskFallbackMat: THREE.MeshStandardMaterial;
  metalDarkMat: THREE.MeshStandardMaterial;
} {
  return {
    slatFeltMat: new THREE.MeshStandardMaterial({ color: 0x101116, roughness: 0.94 }),
    slatWoodMat: new THREE.MeshStandardMaterial({ color: 0x855836, roughness: 0.46 }),
    cubicleBackMat: new THREE.MeshStandardMaterial({ color: 0x252832, roughness: 0.86 }),
    deskFallbackMat: new THREE.MeshStandardMaterial({ color: 0x8c5e3a, roughness: 0.4 }),
    metalDarkMat: new THREE.MeshStandardMaterial({ color: 0x18181c, metalness: 0.7, roughness: 0.28 }),
  };
}

function collectDissolvingMaterials(
  root: THREE.Group,
  extraCandidates: readonly THREE.Material[] = [],
): Array<{ readonly mat: THREE.Material; readonly baseOpacity: number }> {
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
  for (const mat of extraCandidates) {
    if (!seenMats.has(mat)) {
      mat.dispose();
    }
  }
  return materials;
}

function enableMaterialsTransparency(
  materials: readonly { readonly mat: THREE.Material; readonly baseOpacity: number }[],
): void {
  for (const item of materials) {
    if (!item.mat.transparent) {
      item.mat.transparent = true;
      item.mat.needsUpdate = true;
    }
  }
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

  const sharedMats = createStationSharedMaterials();

  const rigs: AnimatedAgentRig[] = [];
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
    rigs.push(rig);
  }

  const materials = collectDissolvingMaterials(root, Object.values(sharedMats));

  return {
    root,
    materials,
    rigs,
    beginDissolve() {
      enableMaterialsTransparency(materials);
    },
    dispose() {
      disposeObjectSafe(root);
    },
  };
}

export function buildDissolvingCubicleSnapshot(
  zone: OfficeZone,
  facingSouth: boolean,
  maxAnisotropy = 8,
): DissolvingCubicleSnapshot {
  const root = new THREE.Group();
  const sharedMats = createStationSharedMaterials();
  const unusedLabels: WorldLabelAnchor[] = [];
  const { group, rig } = buildWorkstation(
    zone,
    false,
    facingSouth,
    maxAnisotropy,
    unusedLabels,
    sharedMats,
  );
  group.remove(rig.root);
  root.add(group);

  const materials = collectDissolvingMaterials(root, Object.values(sharedMats));
  const worldX = toWorldX(zone.rect.x + zone.rect.w / 2);
  const worldZ = toWorldZ(zone.rect.y + zone.rect.h / 2);
  const halfW = (zone.rect.w * WORLD_SCALE) / 2;
  const halfD = (zone.rect.h * WORLD_SCALE) / 2;
  const accentHex = getTaskStatusColor(zone.status).hex;

  return {
    root,
    rig,
    materials,
    worldX,
    worldZ,
    halfW,
    halfD,
    accentHex,
    beginDissolve() {
      enableMaterialsTransparency(materials);
    },
    dispose() {
      disposeObjectSafe(root);
    },
  };
}
