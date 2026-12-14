import { memo, useEffect, useRef } from "react";
import * as THREE from "three";
import { createProductionAtmospherePipeline } from "../lib/atmosphereEngine.ts";
import type {
  AvatarState,
  Facing,
  FurnitureKind,
  OfficeLayout,
  PlacedFurniture,
  Rect,
} from "@t3-office/protocol";
import type { AvatarStore } from "../lib/avatarStore.ts";
import {
  FURNITURE_FOOTPRINTS,
  SITTABLE_FURNITURE,
  buildOfficeColliders,
  clampToWalkableOffice,
  getSeatHeight,
  isPointWalkable,
  pickAvailableSeatSlot,
  resolveCircleCollisions,
} from "../lib/collisions.ts";
import { type BuiltExteriorWorld, buildExteriorWorld } from "../lib/exteriorWorld3d.ts";
import { applyFurnitureLightState, createFurnitureMesh } from "../lib/furniture3d.ts";
import {
  cloneModel,
  disposeObjectSafe,
  onModelsReady,
  preloadOfficeModels,
  tintNamedMaterial,
} from "../lib/modelLoader.ts";
import {
  type BuiltOfficeWorld,
  type DissolvingCubicleSnapshot,
  type DissolvingRoomSnapshot,
  WORLD_SCALE,
  type WorldLabelAnchor,
  buildDissolvingCubicleSnapshot,
  buildDissolvingRoomSnapshot,
  buildOfficeWorld3D,
  createDepartingAgentMesh,
  createSoftShadowTexture,
  detectAgentBrand,
  getMonitorScreenMaterial,
  getTaskStatusColor,
  toLayoutX,
  toLayoutY,
  toWorldX,
  toWorldZ,
} from "../lib/office3dBuilder.ts";
import type { OfficeSoundEngine } from "../lib/soundEngine.ts";

export interface SmokePuffEvent {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly intensity: number;
}

export interface FurnitureInteractionEvent {
  readonly id: number;
  readonly furnitureId: string;
  readonly kind: FurnitureKind;
  readonly actorId: string;
  readonly actorName: string;
  readonly reels?: readonly string[];
  readonly outcome: "jackpot" | "win" | "lose" | "toggle_on" | "toggle_off" | "effect";
  readonly label: string;
  readonly lit?: boolean;
  readonly timestamp: number;
}

export type AtmosphereMode = "auto" | "day" | "dusk" | "night";
export type RainMode = "auto" | "on" | "off";

export interface OfficeScene3DProps {
  readonly layout: OfficeLayout;
  readonly layoutKey: string;
  readonly avatarStore: AvatarStore;
  readonly soundEngine: OfficeSoundEngine;
  readonly selfId: string | null;
  readonly activeZoneId: string | null;
  readonly isSelfTyping: boolean;
  readonly isSelfTalking: boolean;
  readonly walkTarget: { x: number; y: number } | null;
  readonly smokePuffs: readonly SmokePuffEvent[];
  readonly furniture: readonly PlacedFurniture[];
  readonly furnitureInteractions: readonly FurnitureInteractionEvent[];
  readonly atmosphereMode?: AtmosphereMode;
  readonly rainMode?: RainMode;
  readonly sidebarWidth?: number;
  readonly serverClockOffsetMs?: number;
  readonly weatherSeed?: number;
  readonly buildMode: boolean;
  readonly buildTool: FurnitureKind | "delete";
  readonly onPlaceFurniture: (kind: FurnitureKind, x: number, y: number, rotation: number) => void;
  readonly onRemoveFurniture: (id: string) => void;
  readonly onInteractFurniture: (furnitureId: string) => void;
  readonly onClearWalkTarget: () => void;
  readonly onMoveSelf: (x: number, y: number, facing: Facing) => void;
  readonly onSitSelf: (
    furnitureId: string | null,
    x: number,
    y: number,
    rotation: number | null,
    seatSlot?: number | null,
  ) => void;
  readonly onSmokeState: (inhaling: boolean, intensity?: number) => void;
  readonly onDrinkState?: (active: boolean, sipsLeft: number) => void;
  readonly externalDrinking?: boolean;
  readonly onCancelMiniGame?: () => void;
  readonly onEnterConnectTile: () => void;
  readonly onSceneReady?: () => void;
}

interface PlayerMeshRig {
  readonly root: THREE.Group;
  readonly bodyPivot: THREE.Object3D;
  readonly headPivot: THREE.Object3D;
  readonly mouth: THREE.Object3D | null;
  readonly leftLeg: THREE.Object3D | null;
  readonly rightLeg: THREE.Object3D | null;
  readonly leftKnee: THREE.Object3D | null;
  readonly rightKnee: THREE.Object3D | null;
  readonly leftArm: THREE.Object3D | null;
  readonly rightArm: THREE.Object3D | null;
  readonly leftElbow: THREE.Object3D | null;
  readonly rightElbow: THREE.Object3D | null;
  readonly cigarette: THREE.Group;
  readonly emberMat: THREE.MeshStandardMaterial;
  readonly cigLight: THREE.PointLight;
  readonly drinkGroup: THREE.Group;
  readonly drinkBodyMat: THREE.MeshStandardMaterial;
  readonly drinkRim: THREE.Mesh;
  readonly pttRing: THREE.Mesh;
  readonly selfRing: THREE.Mesh;
  readonly color: string;
  wasDrinking: boolean;
  lastSipSoundAt: number;
  targetX: number;
  targetZ: number;
  lastX: number;
  lastZ: number;
  lastShoutAt: number;
  currentYaw: number;
}

interface Particle {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly grow: number;
  readonly spin: number;
  readonly baseScale?: number;
  readonly windCurl?: number;
  readonly shrink?: number;
  age: number;
  readonly maxAge: number;
  readonly initialOpacity: number;
}

interface TeleportBeam {
  readonly ring: THREE.Mesh;
  readonly ringMat: THREE.MeshBasicMaterial;
  readonly pillar: THREE.Mesh;
  readonly pillarMat: THREE.MeshBasicMaterial;
  age: number;
  readonly maxAge: number;
}

interface SavedEmissive {
  readonly mat: THREE.MeshStandardMaterial;
  readonly color: THREE.Color;
  readonly intensity: number;
}

interface DepartingAgent {
  readonly roomId: string;
  readonly mesh: THREE.Group;
  readonly leftArm: THREE.Object3D | null;
  readonly rightArm: THREE.Object3D | null;
  readonly waypoints: Array<{ readonly x: number; readonly z: number }>;
  readonly doorWaypointIndex: number;
  waypointIdx: number;
  exitedRoom: boolean;
  delay: number;
  baseY: number;
  yaw: number;
  speed: number;
  stuckTime: number;
  age: number;
  readonly bypassSide: 1 | -1;
}

interface DissolvingRoomEntry {
  readonly roomId: string;
  readonly rect: Rect;
  readonly snapshot: DissolvingRoomSnapshot;
  readonly cx: number;
  readonly cz: number;
  readonly halfW: number;
  readonly halfD: number;
  dissolving: boolean;
  dissolveAge: number;
  readonly dissolveDuration: number;
  lastSparkAt: number;
}

interface DissolvingCubicleEntry {
  readonly zoneId: string;
  readonly snapshot: DissolvingCubicleSnapshot;
  delay: number;
  dissolving: boolean;
  age: number;
  readonly duration: number;
  lastParticleAt: number;
}

interface MaterializingZoneEntry {
  age: number;
  readonly duration: number;
  lastSparkAt: number;
}

interface ArrivingAgent {
  readonly zoneId: string;
  readonly mesh: THREE.Group;
  readonly leftArm: THREE.Object3D | null;
  readonly rightArm: THREE.Object3D | null;
  readonly waypoints: Array<{ readonly x: number; readonly z: number }>;
  readonly doorWaypointIndex: number;
  waypointIdx: number;
  enteredRoom: boolean;
  delay: number;
  readonly baseY: number;
  yaw: number;
  readonly speed: number;
  stuckTime: number;
  age: number;
  readonly bypassSide: 1 | -1;
  readonly accentHex: number;
}

interface LabelRenderState {
  visible: boolean;
  x: number;
  y: number;
}

interface ActiveFurnitureFx {
  readonly id: number;
  readonly furnitureId: string;
  readonly kind: FurnitureKind;
  readonly outcome: FurnitureInteractionEvent["outcome"];
  readonly reels: readonly string[];
  readonly label: string;
  readonly el: HTMLDivElement;
  readonly reelEls: readonly HTMLSpanElement[];
  readonly labelEl: HTMLDivElement | null;
  age: number;
  readonly duration: number;
  nextTickAt: number;
  tickStep: number;
  revealedReels: number;
  resultTriggered: boolean;
  lastSteamAt: number;
}

const SLOT_SYMBOLS = ["🍒", "🍋", "🔔", "⭐", "💎", "7️⃣"] as const;
const SHADOW_BOUND = 26;
const PLAYER_COLLISION_RADIUS = 9;
const SHARED_SMOKE_GEO = new THREE.SphereGeometry(0.18, 7, 7);
const SHARED_RING_GEO = new THREE.TorusGeometry(0.22, 0.042, 7, 18);
const SHARED_SHOUT_GEO = new THREE.RingGeometry(0.11, 0.16, 14, 1, -0.8, 1.6);
const SHARED_SPARK_GEO = new THREE.OctahedronGeometry(0.06, 0);

function lerpAngle(current: number, target: number, factor: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

function isFurnitureInDoorway(
  x: number,
  y: number,
  kind: FurnitureKind,
  rotation: number,
  layout: OfficeLayout,
): boolean {
  const fp = FURNITURE_FOOTPRINTS[kind];
  const cos = Math.abs(Math.cos(rotation));
  const sin = Math.abs(Math.sin(rotation));
  const halfW = (fp.w * cos + fp.h * sin) / 2;
  const halfH = (fp.w * sin + fp.h * cos) / 2;
  const fMinX = x - halfW;
  const fMaxX = x + halfW;
  const fMinY = y - halfH;
  const fMaxY = y + halfH;

  for (const room of layout.rooms) {
    const d = room.doorRect;
    const doorOnBottom = d.y > room.rect.y + room.rect.h / 2;
    const doorLineY = doorOnBottom ? room.rect.y + room.rect.h : room.rect.y;
    const boxMinX = d.x - 24;
    const boxMaxX = d.x + d.w + 24;
    const boxMinY = doorOnBottom ? doorLineY - 56 : doorLineY - 64;
    const boxMaxY = doorOnBottom ? doorLineY + 64 : doorLineY + 56;
    if (fMaxX >= boxMinX && fMinX <= boxMaxX && fMaxY >= boxMinY && fMinY <= boxMaxY) {
      return true;
    }
  }

  const hw = layout.hallwayRect;
  const hallCenterX = hw.x + hw.w / 2;
  const hallBottomY = hw.y + hw.h;
  const mainMinX = hallCenterX - 55;
  const mainMaxX = hallCenterX + 55;
  const mainMinY = hallBottomY - 48;
  const mainMaxY = hallBottomY + 40;
  const southRoomCoversEntrance = layout.rooms.some(
    (r) =>
      r.rect.y >= hallBottomY - 12 &&
      r.rect.y <= hallBottomY + 40 &&
      r.rect.x < mainMaxX &&
      r.rect.x + r.rect.w > mainMinX,
  );
  if (
    !southRoomCoversEntrance &&
    fMaxX >= mainMinX &&
    fMinX <= mainMaxX &&
    fMaxY >= mainMinY &&
    fMinY <= mainMaxY
  ) {
    return true;
  }

  return false;
}

function setGhostTint(ghost: THREE.Group, valid: boolean): void {
  const hex = valid ? 0xffffff : 0xef4444;
  ghost.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.isGhostCompass) return;
    if (obj.material instanceof THREE.MeshBasicMaterial) {
      obj.material.color.setHex(hex);
      obj.material.opacity = valid ? 0.42 : 0.56;
    }
  });
}

function createCigaretteAttach(): {
  group: THREE.Group;
  emberMat: THREE.MeshStandardMaterial;
  cigLight: THREE.PointLight;
} {
  const cig = new THREE.Group();
  const paper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0065, 0.0065, 0.082, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }),
  );
  paper.rotation.x = Math.PI / 2;
  paper.position.set(0, 0, 0.041);
  const filter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0068, 0.0068, 0.024, 8),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.75 }),
  );
  filter.rotation.x = Math.PI / 2;
  filter.position.set(0, 0, 0.012);
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    emissive: 0xff5511,
    emissiveIntensity: 1.4,
  });
  const ember = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0062, 0.014, 8), emberMat);
  ember.rotation.x = Math.PI / 2;
  ember.position.set(0, 0, 0.086);
  const cigLight = new THREE.PointLight(0xff6b2b, 0, 1.15, 2.0);
  cigLight.position.set(0, 0, 0.098);
  cig.add(paper, filter, ember, cigLight);
  cig.position.set(-0.022, -0.012, 0.042);
  cig.rotation.set(0.08, Math.PI - 0.25, 0);
  cig.visible = false;
  return { group: cig, emberMat, cigLight };
}

function createPlayerRig(
  avatar: AvatarState,
  isSelf: boolean,
  shadowTex: THREE.CanvasTexture,
): PlayerMeshRig {
  const root = new THREE.Group();

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.014;
  shadowDisc.userData.sharedMaterial = false;
  root.add(shadowDisc);

  const color = new THREE.Color(avatar.color);
  const pttRing = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.68, 24),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );
  pttRing.rotation.x = -Math.PI / 2;
  pttRing.position.y = 0.026;
  pttRing.visible = avatar.holdingPtt;
  root.add(pttRing);

  const selfRing = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.54, 24),
    new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isSelf ? 0.65 : 0.2,
      depthWrite: false,
    }),
  );
  selfRing.rotation.x = -Math.PI / 2;
  selfRing.position.y = 0.022;
  root.add(selfRing);

  const { group: cigarette, emberMat, cigLight } = createCigaretteAttach();

  const drinkGroup = new THREE.Group();
  const drinkBodyMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.28,
    metalness: 0.52,
  });
  const drinkCan = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.024, 0.105, 12),
    drinkBodyMat,
  );
  const drinkRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.012, 12),
    new THREE.MeshStandardMaterial({ color: 0xe4e4e7, metalness: 0.85, roughness: 0.22 }),
  );
  drinkRim.position.y = 0.056;
  drinkGroup.add(drinkCan, drinkRim);
  drinkGroup.position.set(0, 0, 0.015);
  drinkGroup.rotation.set(Math.PI / 2, 0, 0);
  drinkGroup.visible = false;

  const glb = cloneModel("player", { cloneMaterials: true });
  let bodyPivot: THREE.Object3D;
  let headPivot: THREE.Object3D;
  let mouth: THREE.Object3D | null = null;
  let leftLeg: THREE.Object3D | null = null;
  let rightLeg: THREE.Object3D | null = null;
  let leftKnee: THREE.Object3D | null = null;
  let rightKnee: THREE.Object3D | null = null;
  let leftArm: THREE.Object3D | null = null;
  let rightArm: THREE.Object3D | null = null;
  let leftElbow: THREE.Object3D | null = null;
  let rightElbow: THREE.Object3D | null = null;

  if (glb) {
    tintNamedMaterial(glb, "HoodieMat", avatar.color);
    root.add(glb);
    bodyPivot = glb.getObjectByName("BodyPivot") ?? glb;
    headPivot = glb.getObjectByName("HeadPivot") ?? bodyPivot;
    mouth = glb.getObjectByName("Mouth") ?? null;
    leftLeg = glb.getObjectByName("LeftLegPivot") ?? null;
    rightLeg = glb.getObjectByName("RightLegPivot") ?? null;
    leftKnee = glb.getObjectByName("LeftKneePivot") ?? null;
    rightKnee = glb.getObjectByName("RightKneePivot") ?? null;
    leftArm = glb.getObjectByName("LeftArmPivot") ?? null;
    rightArm = glb.getObjectByName("RightArmPivot") ?? null;
    leftElbow = glb.getObjectByName("LeftElbowPivot") ?? null;
    rightElbow = glb.getObjectByName("RightElbowPivot") ?? null;
    const leftHandAttach = glb.getObjectByName("LeftHandAttach") ?? leftElbow ?? leftArm ?? bodyPivot;
    const rightHandAttach = glb.getObjectByName("RightHandAttach") ?? rightElbow ?? rightArm ?? headPivot;
    if (mouth) {
      mouth.visible = false;
    }
    rightHandAttach.add(cigarette);
    leftHandAttach.add(drinkGroup);
  } else {
    bodyPivot = new THREE.Group();
    root.add(bodyPivot);
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.24, 0.5, 6, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.52 }),
    );
    body.position.y = 0.72;
    body.castShadow = true;
    bodyPivot.add(body);
    headPivot = new THREE.Group();
    headPivot.position.y = 1.24;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xf6cdb0, roughness: 0.5 }),
    );
    head.castShadow = true;
    headPivot.add(head, cigarette);
    bodyPivot.add(headPivot, drinkGroup);
  }

  const wx = toWorldX(avatar.x);
  const wz = toWorldZ(avatar.y);
  root.position.set(wx, 0, wz);

  const initYaw =
    avatar.facing === "up"
      ? Math.PI
      : avatar.facing === "left"
        ? -Math.PI / 2
        : avatar.facing === "right"
          ? Math.PI / 2
          : 0;
  bodyPivot.rotation.y = initYaw;

  return {
    root,
    bodyPivot,
    headPivot,
    mouth,
    leftLeg,
    rightLeg,
    leftKnee,
    rightKnee,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    cigarette,
    emberMat,
    cigLight,
    drinkGroup,
    drinkBodyMat,
    drinkRim,
    pttRing,
    selfRing,
    color: avatar.color,
    wasDrinking: false,
    lastSipSoundAt: 0,
    targetX: wx,
    targetZ: wz,
    lastX: wx,
    lastZ: wz,
    lastShoutAt: 0,
    currentYaw: initYaw,
  };
}

const LOCK_ICON_SVG =
  '<svg class="world-tag-lock" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

function setRoomLabelContent(el: HTMLDivElement, title: string, locked: boolean): void {
  const key = `${locked ? "1" : "0"}:${title}`;
  if (el.dataset.labelKey === key) return;
  el.dataset.labelKey = key;
  el.textContent = "";
  if (locked) {
    const iconWrap = document.createElement("span");
    iconWrap.className = "world-tag-lock-wrap";
    iconWrap.innerHTML = LOCK_ICON_SVG;
    el.appendChild(iconWrap);
  }
  const span = document.createElement("span");
  span.textContent = title;
  el.appendChild(span);
}

function setPlayerLabelContent(
  el: HTMLDivElement,
  name: string,
  color: string,
  isSelf: boolean,
): void {
  el.className = `world-tag world-tag-player ${isSelf ? "is-self" : ""}`;
  const key = `${name}:${color}`;
  if (el.dataset.labelKey === key) return;
  el.dataset.labelKey = key;
  el.textContent = "";
  const dot = document.createElement("span");
  dot.className = "world-tag-dot";
  dot.style.background = color;
  const text = document.createElement("span");
  text.textContent = name;
  el.append(dot, text);
}

function createLabelElement(anchor: WorldLabelAnchor): HTMLDivElement {
  const el = document.createElement("div");
  if (anchor.kind === "room") {
    el.className = "world-tag world-tag-room";
    if (anchor.color) {
      el.style.setProperty("--owner-accent", anchor.color);
    }
    setRoomLabelContent(el, anchor.text, Boolean(anchor.locked));
  } else if (anchor.kind === "subagent") {
    el.className = `world-tag world-tag-subagent ${anchor.statusClass ?? "is-idle"}`;
    el.textContent = anchor.text;
    el.style.setProperty("--status-accent", anchor.color ?? "#71717a");
  } else {
    el.className = "world-tag world-tag-portal";
    el.textContent = anchor.text;
  }
  return el;
}

export const OfficeScene3D = memo(function OfficeScene3D(props: OfficeScene3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelLayerRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sunRef = useRef<THREE.DirectionalLight | null>(null);
  const rimRef = useRef<THREE.DirectionalLight | null>(null);
  const shadowTexRef = useRef<THREE.CanvasTexture | null>(null);
  const worldRef = useRef<BuiltOfficeWorld | null>(null);
  const exteriorRef = useRef<BuiltExteriorWorld | null>(null);
  const exteriorKeyRef = useRef<string | null>(null);
  const roomLightPoolRef = useRef<THREE.PointLight[]>([]);
  const hallLightRef = useRef<THREE.PointLight | null>(null);
  const prevLayoutRef = useRef<OfficeLayout | null>(null);
  const frozenLayoutRef = useRef<OfficeLayout | null>(null);
  const prevRoomOnlineRef = useRef<Map<string, boolean>>(new Map());
  const departingAgentsRef = useRef<DepartingAgent[]>([]);
  const dissolvingRoomsRef = useRef<DissolvingRoomEntry[]>([]);
  const dissolvingCubiclesRef = useRef<DissolvingCubicleEntry[]>([]);
  const materializingZonesRef = useRef<Map<string, MaterializingZoneEntry>>(new Map());
  const arrivingAgentsRef = useRef<ArrivingAgent[]>([]);
  const arrivingZoneIdsRef = useRef<Set<string>>(new Set());
  const playerRigsRef = useRef<Map<string, PlayerMeshRig>>(new Map());
  const furnitureMeshesRef = useRef<Map<string, THREE.Group>>(new Map());
  const worldLabelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const playerLabelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const labelStateMapRef = useRef<WeakMap<HTMLDivElement, LabelRenderState>>(new WeakMap());
  const ghostRef = useRef<THREE.Group | null>(null);
  const ghostCompassRef = useRef<THREE.Object3D | null>(null);
  const ghostAnchorRef = useRef<{ x: number; z: number } | null>(null);
  const ghostRotationRef = useRef(0);
  const activeFxRef = useRef<ActiveFurnitureFx[]>([]);
  const handledInteractionsRef = useRef(new Set<number>());
  const smoothSunRef = useRef({ az: -0.82, el: 24 });
  const synthStepRef = useRef(0);
  const chessMoveStepRef = useRef(0);
  const smoothAtmoRef = useRef({ day: 1, dusk: 0, rain: 0, cloud: 0.32 });
  const hoveredDeleteIdRef = useRef<string | null>(null);
  const savedEmissivesRef = useRef<SavedEmissive[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const beamsRef = useRef<TeleportBeam[]>([]);
  const collidersRef = useRef(buildOfficeColliders(props.layout, props.furniture));

  const localPosRef = useRef<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: Facing;
    angle: number;
    sittingOnId: string | null;
    seatRotation: number | null;
  } | null>(null);
  const keysRef = useRef(new Set<string>());
  const cameraTargetRef = useRef(new THREE.Vector3(16, 0, 18));
  const cameraFollowSelfRef = useRef(true);
  const zoomRef = useRef(1.0);
  const zoomMultRef = useRef(1.0);
  const lastBroadcastRef = useRef(0);
  const lastAudioUpdateRef = useRef(0);
  const lastStepSignRef = useRef(1);
  const nextAgentClickAtRef = useRef(0);
  const agentBurstLeftRef = useRef(0);
  const lastErrorSoundRef = useRef(performance.now() + 1800);
  const doorTriggeredRef = useRef(false);

  const smokingLocalRef = useRef<{ active: boolean; startedAt: number }>({
    active: false,
    startedAt: 0,
  });
  const drinkingLocalRef = useRef<{
    active: boolean;
    level: number;
    drinkKey: string;
    lastSyncAt: number;
  }>({
    active: false,
    level: 0,
    drinkKey: "",
    lastSyncAt: 0,
  });
  const handledPuffsRef = useRef(new Set<number>());

  const clearDeleteHighlight = () => {
    for (const saved of savedEmissivesRef.current) {
      saved.mat.emissive.copy(saved.color);
      saved.mat.emissiveIntensity = saved.intensity;
    }
    savedEmissivesRef.current = [];
    hoveredDeleteIdRef.current = null;
  };

  const setDeleteHighlight = (furnitureId: string | null) => {
    if (hoveredDeleteIdRef.current === furnitureId) return;
    clearDeleteHighlight();
    if (!furnitureId) return;
    const mesh = furnitureMeshesRef.current.get(furnitureId);
    if (!mesh) return;
    const saved: SavedEmissive[] = [];
    const seen = new Set<THREE.Material>();
    mesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of list) {
          if (mat instanceof THREE.MeshStandardMaterial && !seen.has(mat)) {
            seen.add(mat);
            saved.push({
              mat,
              color: mat.emissive.clone(),
              intensity: mat.emissiveIntensity,
            });
            mat.emissive.setHex(0xdc2626);
            mat.emissiveIntensity = 0.78;
          }
        }
      }
    });
    savedEmissivesRef.current = saved;
    hoveredDeleteIdRef.current = furnitureId;
  };

  const rebuildWorldLabels = (world: BuiltOfficeWorld) => {
    const layer = labelLayerRef.current;
    if (!layer) return;
    for (const el of worldLabelElsRef.current.values()) {
      el.remove();
    }
    worldLabelElsRef.current.clear();
    for (const anchor of world.labels) {
      const el = createLabelElement(anchor);
      layer.appendChild(el);
      worldLabelElsRef.current.set(anchor.id, el);
    }
  };

  const updateLightsToBounds = (built: BuiltOfficeWorld) => {
    const sun = sunRef.current;
    const rim = rimRef.current;
    const { centerX, centerZ } = built.bounds;
    if (sun) {
      sun.shadow.camera.left = -SHADOW_BOUND;
      sun.shadow.camera.right = SHADOW_BOUND;
      sun.shadow.camera.top = SHADOW_BOUND;
      sun.shadow.camera.bottom = -SHADOW_BOUND;
      sun.shadow.camera.updateProjectionMatrix();
      sun.position.set(centerX - 18, 24, centerZ + 22);
      sun.target.position.set(centerX, 0, centerZ);
      sun.target.updateMatrixWorld();
    }
    if (rim) {
      rim.position.set(centerX - 24, 18, centerZ - 24);
    }
  };

  const launchSettledRoomDeparture = (
    prevLayout: OfficeLayout,
    nextLayout: OfficeLayout,
    maxAniso: number,
  ) => {
    const scene = sceneRef.current;
    if (!scene || prevLayout.rooms.length === 0) return;
    const nextRoomIds = new Set(nextLayout.rooms.map((r) => r.id));
    const nextZoneIds = new Set(nextLayout.zones.map((z) => z.id));
    const hallCX = toWorldX(prevLayout.hallwayRect.x + prevLayout.hallwayRect.w / 2);
    const hallCZ = toWorldZ(prevLayout.hallwayRect.y + prevLayout.hallwayRect.h / 2);
    const hallLeftX = toWorldX(prevLayout.hallwayRect.x);
    let addedDissolving = false;

    for (const room of prevLayout.rooms) {
      const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
      const doorCenterX = toWorldX(room.doorRect.x + room.doorRect.w / 2);
      const doorWorldZ = toWorldZ(doorOnBottom ? room.rect.y + room.rect.h : room.rect.y);
      const roomMinZ = toWorldZ(room.rect.y) + 0.75;
      const roomMaxZ = toWorldZ(room.rect.y + room.rect.h) - 0.75;
      const insideDoorZ = doorOnBottom ? doorWorldZ - 0.9 : doorWorldZ + 0.9;
      const outsideDoorZ = doorOnBottom ? doorWorldZ + 1.25 : doorWorldZ - 1.25;
      const parkExitX = hallLeftX - 24;
      const parkThresholdX = hallLeftX - 3.6;

      if (!nextRoomIds.has(room.id)) {
        const pos = localPosRef.current;
        if (pos) {
          const pad = 24;
          const selfInsideRemoved =
            pos.x >= room.rect.x - pad &&
            pos.x <= room.rect.x + room.rect.w + pad &&
            pos.y >= room.rect.y - pad &&
            pos.y <= room.rect.y + room.rect.h + pad;
          if (selfInsideRemoved) {
            const oldWX = toWorldX(pos.x);
            const oldWZ = toWorldZ(pos.y);
            const targetX = room.doorRect.x + room.doorRect.w / 2;
            const targetY = doorOnBottom
              ? nextLayout.hallwayRect.y + 42
              : nextLayout.hallwayRect.y + nextLayout.hallwayRect.h - 42;
            const nextColliders = buildOfficeColliders(nextLayout, propsRef.current.furniture);
            const resolved = resolveCircleCollisions(
              targetX,
              targetY,
              PLAYER_COLLISION_RADIUS,
              nextColliders,
            );
            const exitFacing: Facing = doorOnBottom ? "down" : "up";
            spawnTeleportFx(oldWX, oldWZ, 0xa78bfa);
            pos.x = Math.max(24, Math.min(nextLayout.width - 24, resolved.x));
            pos.y = Math.max(24, Math.min(nextLayout.height - 24, resolved.y));
            pos.vx = 0;
            pos.vy = 0;
            pos.facing = exitFacing;
            pos.angle = doorOnBottom ? 0 : Math.PI;
            pos.sittingOnId = null;
            pos.seatRotation = null;
            spawnTeleportFx(toWorldX(pos.x), toWorldZ(pos.y), 0x38bdf8);
            propsRef.current.soundEngine.unlock();
            propsRef.current.soundEngine.playTeleportSound();
            cameraFollowSelfRef.current = true;
            propsRef.current.onMoveSelf(Math.round(pos.x), Math.round(pos.y), exitFacing);
          }
        }

        const roomZones = prevLayout.zones.filter((z) => z.roomId === room.id);
        const snapshot = buildDissolvingRoomSnapshot(room, roomZones, maxAniso);
        scene.add(snapshot.root);

        const sortedAgents = [...snapshot.agents].sort((a, b) => {
          const da = Math.hypot(a.worldX - doorCenterX, a.worldZ - doorWorldZ);
          const db = Math.hypot(b.worldX - doorCenterX, b.worldZ - doorWorldZ);
          return da - db;
        });

        for (let i = 0; i < sortedAgents.length; i += 1) {
          const ag = sortedAgents[i]!;
          scene.add(ag.mesh);
          const rawAisleZ = doorOnBottom ? ag.worldZ + 0.85 : ag.worldZ - 0.85;
          const aisleZ = Math.max(roomMinZ, Math.min(roomMaxZ, rawAisleZ));
          const laneJitter = ((i % 3) - 1) * 0.55;
          const waypoints = [
            { x: ag.worldX, z: aisleZ },
            { x: doorCenterX, z: aisleZ },
            { x: doorCenterX, z: insideDoorZ },
            { x: doorCenterX, z: outsideDoorZ },
            { x: doorCenterX, z: hallCZ + laneJitter },
            { x: Math.min(doorCenterX, hallCX), z: hallCZ + laneJitter },
            { x: parkThresholdX, z: hallCZ + laneJitter },
            { x: parkExitX, z: hallCZ + laneJitter * 2.2 },
          ];
          departingAgentsRef.current.push({
            roomId: room.id,
            mesh: ag.mesh,
            leftArm: ag.mesh.getObjectByName("LeftArmPivot") ?? null,
            rightArm: ag.mesh.getObjectByName("RightArmPivot") ?? null,
            waypoints,
            doorWaypointIndex: 3,
            waypointIdx: 0,
            exitedRoom: false,
            delay: i * 0.42,
            baseY: ag.baseY,
            yaw: ag.mesh.rotation.y,
            speed: 3.6 + (i % 3) * 0.25,
            stuckTime: 0,
            age: 0,
            bypassSide: i % 2 === 0 ? 1 : -1,
          });
        }

        const immediateDissolve = sortedAgents.length === 0;
        if (immediateDissolve) {
          snapshot.beginDissolve();
        }
        dissolvingRoomsRef.current.push({
          roomId: room.id,
          rect: room.rect,
          snapshot,
          cx: toWorldX(room.rect.x + room.rect.w / 2),
          cz: toWorldZ(room.rect.y + room.rect.h / 2),
          halfW: (room.rect.w * WORLD_SCALE) / 2,
          halfD: (room.rect.h * WORLD_SCALE) / 2,
          dissolving: immediateDissolve,
          dissolveAge: 0,
          dissolveDuration: 1.4,
          lastSparkAt: 0,
        });
        addedDissolving = true;
        continue;
      }

      const removedCubicles = prevLayout.zones.filter(
        (z) => z.roomId === room.id && z.kind === "cubicle" && !nextZoneIds.has(z.id),
      );
      const facingSouth = !doorOnBottom;
      const seatDir: 1 | -1 = facingSouth ? -1 : 1;
      for (let i = 0; i < removedCubicles.length; i += 1) {
        const zone = removedCubicles[i]!;
        const brand = detectAgentBrand(zone.provider, zone.subtitle);
        const agentMesh = createDepartingAgentMesh(brand, false);
        const startX = toWorldX(zone.rect.x + zone.rect.w / 2);
        const zoneCenterZ = toWorldZ(zone.rect.y + zone.rect.h / 2);
        const zoneD = zone.rect.h * WORLD_SCALE;
        const startZ = zoneCenterZ + seatDir * (-zoneD / 2 + 0.84 + 0.92);
        const startYaw = doorOnBottom ? Math.PI : 0;
        agentMesh.position.set(startX, 0.04, startZ);
        agentMesh.rotation.y = startYaw;
        scene.add(agentMesh);
        const rawAisleZ = doorOnBottom ? startZ + 0.85 : startZ - 0.85;
        const aisleZ = Math.max(roomMinZ, Math.min(roomMaxZ, rawAisleZ));
        const laneJitter = ((i % 3) - 1) * 0.45;
        departingAgentsRef.current.push({
          roomId: `subagent:${zone.id}`,
          mesh: agentMesh,
          leftArm: agentMesh.getObjectByName("LeftArmPivot") ?? null,
          rightArm: agentMesh.getObjectByName("RightArmPivot") ?? null,
          waypoints: [
            { x: startX, z: aisleZ },
            { x: doorCenterX, z: aisleZ },
            { x: doorCenterX, z: insideDoorZ },
            { x: doorCenterX, z: outsideDoorZ },
            { x: doorCenterX, z: hallCZ + laneJitter },
            { x: Math.min(doorCenterX, hallCX), z: hallCZ + laneJitter },
            { x: parkThresholdX, z: hallCZ + laneJitter },
            { x: parkExitX, z: hallCZ + laneJitter * 2.0 },
          ],
          doorWaypointIndex: 3,
          waypointIdx: 0,
          exitedRoom: false,
          delay: i * 0.3,
          baseY: 0.04,
          yaw: startYaw,
          speed: 3.7,
          stuckTime: 0,
          age: 0,
          bypassSide: i % 2 === 0 ? 1 : -1,
        });

        const cubicleSnapshot = buildDissolvingCubicleSnapshot(zone, facingSouth, maxAniso);
        scene.add(cubicleSnapshot.root);
        dissolvingCubiclesRef.current.push({
          zoneId: zone.id,
          snapshot: cubicleSnapshot,
          delay: 0.55 + i * 0.3,
          dissolving: false,
          age: 0,
          duration: 1.35,
          lastParticleAt: 0,
        });
        addedDissolving = true;
      }
    }

    if (addedDissolving) {
      const base = frozenLayoutRef.current ?? prevLayout;
      const dissolvingRoomIds = new Set(dissolvingRoomsRef.current.map((d) => d.roomId));
      const dissolvingZoneIds = new Set(dissolvingCubiclesRef.current.map((d) => d.zoneId));
      frozenLayoutRef.current = {
        ...base,
        rooms: base.rooms.filter((r) => !dissolvingRoomIds.has(r.id)),
        zones: base.zones.filter(
          (z) =>
            !dissolvingZoneIds.has(z.id) &&
            (!z.roomId || !dissolvingRoomIds.has(z.roomId)),
        ),
      };
    }
  };

  const launchNewZoneArrivals = (prevLayout: OfficeLayout, nextLayout: OfficeLayout) => {
    const scene = sceneRef.current;
    if (!scene || prevLayout.rooms.length === 0) return;

    const nextZoneIds = new Set(nextLayout.zones.map((z) => z.id));
    if (arrivingAgentsRef.current.length > 0) {
      const keptArriving: ArrivingAgent[] = [];
      for (const ag of arrivingAgentsRef.current) {
        if (!nextZoneIds.has(ag.zoneId)) {
          scene.remove(ag.mesh);
          disposeObjectSafe(ag.mesh);
          arrivingZoneIdsRef.current.delete(ag.zoneId);
        } else {
          keptArriving.push(ag);
        }
      }
      arrivingAgentsRef.current = keptArriving;
    }
    for (const zid of Array.from(materializingZonesRef.current.keys())) {
      if (!nextZoneIds.has(zid)) {
        materializingZonesRef.current.delete(zid);
      }
    }

    const prevZoneIds = new Set(prevLayout.zones.map((z) => z.id));
    const addedZones = nextLayout.zones.filter(
      (z) => (z.kind === "main_desk" || z.kind === "cubicle") && !prevZoneIds.has(z.id),
    );
    if (addedZones.length === 0) return;

    const roomById = new Map(nextLayout.rooms.map((r) => [r.id, r]));
    const hallCX = toWorldX(nextLayout.hallwayRect.x + nextLayout.hallwayRect.w / 2);
    const hallCZ = toWorldZ(nextLayout.hallwayRect.y + nextLayout.hallwayRect.h / 2);
    const hallLeftX = toWorldX(nextLayout.hallwayRect.x);
    const parkStartX = hallLeftX - 9.5;
    const parkThresholdX = hallLeftX - 1.2;

    for (let i = 0; i < addedZones.length; i += 1) {
      const zone = addedZones[i]!;
      materializingZonesRef.current.set(zone.id, {
        age: 0,
        duration: 0.78,
        lastSparkAt: 0,
      });

      const room = zone.roomId ? roomById.get(zone.roomId) ?? null : null;
      if (
        !room ||
        !room.hostEnabled ||
        arrivingAgentsRef.current.length >= 12 ||
        arrivingZoneIdsRef.current.has(zone.id)
      ) {
        continue;
      }

      const isMain = zone.kind === "main_desk";
      const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
      const facingSouth = !doorOnBottom;
      const seatDir: 1 | -1 = facingSouth ? -1 : 1;
      const zoneD = zone.rect.h * WORLD_SCALE;
      const deskZ = seatDir * (-zoneD / 2 + (isMain ? 1.02 : 0.84));
      const seatZ = deskZ + seatDir * (isMain ? 1.12 : 0.92);
      const seatX = toWorldX(zone.rect.x + zone.rect.w / 2);
      const seatWorldZ = toWorldZ(zone.rect.y + zone.rect.h / 2) + seatZ;

      const doorCenterX = toWorldX(room.doorRect.x + room.doorRect.w / 2);
      const doorWorldZ = toWorldZ(doorOnBottom ? room.rect.y + room.rect.h : room.rect.y);
      const roomMinZ = toWorldZ(room.rect.y) + 0.75;
      const roomMaxZ = toWorldZ(room.rect.y + room.rect.h) - 0.75;
      const outsideDoorZ = doorOnBottom ? doorWorldZ + 1.25 : doorWorldZ - 1.25;
      const insideDoorZ = doorOnBottom ? doorWorldZ - 0.9 : doorWorldZ + 0.9;
      const rawAisleZ = doorOnBottom ? seatWorldZ + 0.85 : seatWorldZ - 0.85;
      const aisleZ = Math.max(roomMinZ, Math.min(roomMaxZ, rawAisleZ));
      const laneJitter = ((i % 3) - 1) * 0.5;
      const startZ = hallCZ + laneJitter;

      const brand = detectAgentBrand(zone.provider, zone.subtitle);
      const agentMesh = createDepartingAgentMesh(brand, isMain);
      agentMesh.position.set(parkStartX, 0.04, startZ);
      agentMesh.rotation.y = Math.PI / 2;
      scene.add(agentMesh);

      arrivingZoneIdsRef.current.add(zone.id);
      arrivingAgentsRef.current.push({
        zoneId: zone.id,
        mesh: agentMesh,
        leftArm: agentMesh.getObjectByName("LeftArmPivot") ?? null,
        rightArm: agentMesh.getObjectByName("RightArmPivot") ?? null,
        waypoints: [
          { x: parkThresholdX, z: startZ },
          { x: Math.min(doorCenterX, hallCX), z: startZ },
          { x: doorCenterX, z: startZ },
          { x: doorCenterX, z: outsideDoorZ },
          { x: doorCenterX, z: insideDoorZ },
          { x: doorCenterX, z: aisleZ },
          { x: seatX, z: aisleZ },
          { x: seatX, z: seatWorldZ },
        ],
        doorWaypointIndex: 4,
        waypointIdx: 0,
        enteredRoom: false,
        delay: i * 0.22,
        baseY: 0.04,
        yaw: Math.PI / 2,
        speed: 5.8 + (i % 4) * 0.32,
        stuckTime: 0,
        age: 0,
        bypassSide: i % 2 === 0 ? 1 : -1,
        accentHex: getTaskStatusColor(zone.status).hex,
      });
    }
  };

  const rebuildWorldWithReservedBounds = (
    layout: OfficeLayout,
    maxAniso: number,
    forceExteriorRebuild = false,
  ) => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (worldRef.current) {
      scene.remove(worldRef.current.root);
      worldRef.current.dispose();
    }
    const activeLayout =
      (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
        ? frozenLayoutRef.current
        : layout;
    const reservedRects = dissolvingRoomsRef.current.map((d) => d.rect);
    const unbatchedIds =
      materializingZonesRef.current.size > 0
        ? new Set(materializingZonesRef.current.keys())
        : undefined;
    const built = buildOfficeWorld3D(activeLayout, maxAniso, reservedRects, unbatchedIds);
    for (const rig of built.agentRigs) {
      if (arrivingZoneIdsRef.current.has(rig.zoneId)) {
        rig.root.visible = false;
      }
      const matEntry = materializingZonesRef.current.get(rig.zoneId);
      if (matEntry) {
        const p = Math.min(1, matEntry.age / matEntry.duration);
        const c1 = 1.70158;
        const c3 = c1 + 1;
        const inv = p - 1;
        const eased = 1 + c3 * inv * inv * inv + c1 * inv * inv;
        const sxz = 0.85 + 0.15 * eased;
        const sy = Math.max(0.02, 0.02 + 0.98 * eased);
        rig.stationGroup.scale.set(sxz, sy, sxz);
        rig.stationGroup.position.y = -0.14 * (1 - Math.min(1, eased));
      }
    }
    const fp = built.exteriorFootprint;
    if (forceExteriorRebuild || !exteriorRef.current || exteriorKeyRef.current !== fp.key) {
      if (exteriorRef.current) {
        scene.remove(exteriorRef.current.root);
        exteriorRef.current.dispose();
      }
      const nextExterior = buildExteriorWorld(fp.width, fp.depth, maxAniso, fp.centerX, fp.centerZ);
      scene.add(nextExterior.root);
      exteriorRef.current = nextExterior;
      exteriorKeyRef.current = fp.key;
    }
    if (hallLightRef.current) {
      hallLightRef.current.position.set(
        built.hallLightPos.x,
        built.hallLightPos.y,
        built.hallLightPos.z,
      );
    }
    const pool = roomLightPoolRef.current;
    for (let i = 0; i < pool.length; i += 1) {
      const light = pool[i]!;
      const spec = built.roomLightSpecs[i];
      if (spec) {
        light.position.set(spec.x, spec.y, spec.z);
        if (spec.offline) {
          light.intensity = 0;
        }
      } else {
        light.intensity = 0;
      }
    }
    collidersRef.current = buildOfficeColliders(activeLayout, propsRef.current.furniture);
    worldRef.current = built;
    scene.add(built.root);
    updateLightsToBounds(built);
    rebuildWorldLabels(built);
    if (rendererRef.current) {
      rendererRef.current.shadowMap.needsUpdate = true;
    }
    const pos = localPosRef.current;
    if (pos && !isPointWalkable(pos.x, pos.y, activeLayout, 8)) {
      const safe = clampToWalkableOffice(pos.x, pos.y, activeLayout, 8);
      const resolved = resolveCircleCollisions(
        safe.x,
        safe.y,
        PLAYER_COLLISION_RADIUS,
        collidersRef.current,
      );
      pos.x = resolved.x;
      pos.y = resolved.y;
      pos.vx = 0;
      pos.vy = 0;
      pos.sittingOnId = null;
      pos.seatRotation = null;
      cameraFollowSelfRef.current = true;
      propsRef.current.onMoveSelf(Math.round(pos.x), Math.round(pos.y), pos.facing);
    }
  };

  const rebuildAllWorldAndAssets = (forceExteriorRebuild = false) => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const shadowTex = shadowTexRef.current;
    if (!scene || !renderer || !shadowTex) return;

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    rebuildWorldWithReservedBounds(propsRef.current.layout, maxAniso, forceExteriorRebuild);
    prevLayoutRef.current = propsRef.current.layout;

    clearDeleteHighlight();
    for (const mesh of furnitureMeshesRef.current.values()) {
      scene.remove(mesh);
      disposeObjectSafe(mesh);
    }
    furnitureMeshesRef.current.clear();
    for (const item of propsRef.current.furniture) {
      const mesh = createFurnitureMesh(item.kind);
      mesh.position.set(toWorldX(item.x), 0, toWorldZ(item.y));
      mesh.rotation.y = item.rotation;
      scene.add(mesh);
      furnitureMeshesRef.current.set(item.id, mesh);
    }

    for (const rig of playerRigsRef.current.values()) {
      scene.remove(rig.root);
      disposeObjectSafe(rig.root);
    }
    playerRigsRef.current.clear();
    const layer = labelLayerRef.current;
    if (layer) {
      for (const el of playerLabelElsRef.current.values()) {
        el.remove();
      }
      playerLabelElsRef.current.clear();
    }
    for (const avatar of propsRef.current.avatarStore.values()) {
      const isSelf = avatar.id === propsRef.current.selfId;
      const rig = createPlayerRig(avatar, isSelf, shadowTex);
      scene.add(rig.root);
      playerRigsRef.current.set(avatar.id, rig);
      if (layer) {
        const el = document.createElement("div");
        setPlayerLabelContent(el, avatar.name, avatar.color, isSelf);
        layer.appendChild(el);
        playerLabelElsRef.current.set(avatar.id, el);
      }
    }
  };

  const spawnShoutWave = (
    worldX: number,
    worldY: number,
    worldZ: number,
    yaw: number,
    colorStr: string,
  ) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorStr),
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const arc = new THREE.Mesh(SHARED_SHOUT_GEO, mat);
    arc.position.set(worldX + dirX * 0.36, worldY, worldZ + dirZ * 0.36);
    arc.rotation.y = yaw;
    scene.add(arc);
    particlesRef.current.push({
      mesh: arc,
      mat,
      vx: dirX * 2.1,
      vy: 0.42,
      vz: dirZ * 2.1,
      grow: 2.3,
      spin: 0,
      age: 0,
      maxAge: 0.46,
      initialOpacity: 0.78,
    });
  };

  const spawnWorkSpark = (worldX: number, worldZ: number, brand: string) => {
    const scene = sceneRef.current;
    if (!scene || particlesRef.current.length > 105) return;
    const colorHex =
      brand === "claude"
        ? 0xeb8866
        : brand === "codex"
          ? 0x34d399
          : brand === "gemini"
            ? 0x818cf8
            : 0x38bdf8;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const spark = new THREE.Mesh(SHARED_SPARK_GEO, mat);
    spark.scale.setScalar(0.75);
    spark.position.set(
      worldX + (Math.random() - 0.5) * 0.85,
      1.12 + Math.random() * 0.25,
      worldZ + 0.35 + (Math.random() - 0.5) * 0.25,
    );
    scene.add(spark);
    particlesRef.current.push({
      mesh: spark,
      mat,
      vx: (Math.random() - 0.5) * 1.1,
      vy: 1.25 + Math.random() * 0.7,
      vz: (Math.random() - 0.5) * 0.9,
      grow: -0.5,
      spin: 5,
      baseScale: 0.75,
      age: 0,
      maxAge: 0.44,
      initialOpacity: 0.9,
    });
  };

  const spawnErrorSmoke = (worldX: number, worldZ: number) => {
    const scene = sceneRef.current;
    if (!scene || particlesRef.current.length > 110) return;

    const smokeMat = new THREE.MeshBasicMaterial({
      color: Math.random() < 0.5 ? 0x3f3f46 : 0x52525b,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    const smoke = new THREE.Mesh(SHARED_SMOKE_GEO, smokeMat);
    const smokeScale = 0.75 + Math.random() * 0.45;
    smoke.scale.setScalar(smokeScale);
    smoke.position.set(
      worldX + (Math.random() - 0.5) * 0.9,
      1.35 + Math.random() * 0.15,
      worldZ + (Math.random() - 0.5) * 0.25,
    );
    scene.add(smoke);
    particlesRef.current.push({
      mesh: smoke,
      mat: smokeMat,
      vx: (Math.random() - 0.5) * 0.35,
      vy: 0.95 + Math.random() * 0.45,
      vz: (Math.random() - 0.5) * 0.35,
      grow: 1.8,
      spin: (Math.random() - 0.5) * 1.4,
      baseScale: smokeScale,
      age: 0,
      maxAge: 1.45,
      initialOpacity: 0.56,
    });

    if (Math.random() < 0.42) {
      const sparkMat = new THREE.MeshBasicMaterial({
        color: Math.random() < 0.5 ? 0xf97316 : 0xfacc15,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const spark = new THREE.Mesh(SHARED_SPARK_GEO, sparkMat);
      spark.position.set(
        worldX + (Math.random() - 0.5) * 0.7,
        1.28,
        worldZ + (Math.random() - 0.5) * 0.2,
      );
      scene.add(spark);
      particlesRef.current.push({
        mesh: spark,
        mat: sparkMat,
        vx: (Math.random() - 0.5) * 1.6,
        vy: 1.4 + Math.random() * 0.8,
        vz: (Math.random() - 0.5) * 1.6,
        grow: -0.6,
        spin: 4,
        age: 0,
        maxAge: 0.42,
        initialOpacity: 0.92,
      });
    }
  };

  const spawnSmokeCloud = (worldX: number, worldZ: number, intensity: number) => {
    const scene = sceneRef.current;
    if (!scene) return;

    let yaw = 0;
    let emitterX = worldX;
    let emitterZ = worldZ;
    let seatOffset = 0;
    let bestDist = 1.6;
    for (const [id, rig] of playerRigsRef.current) {
      const d = Math.hypot(rig.root.position.x - worldX, rig.root.position.z - worldZ);
      if (d < bestDist) {
        bestDist = d;
        yaw = rig.currentYaw;
        emitterX = rig.root.position.x;
        emitterZ = rig.root.position.z;
        const isSelf = id === propsRef.current.selfId;
        const sittingId =
          isSelf && localPosRef.current
            ? localPosRef.current.sittingOnId
            : propsRef.current.avatarStore.get(id)?.sittingOnId ?? null;
        if (sittingId) {
          const seatItem = propsRef.current.furniture.find((f) => f.id === sittingId);
          if (seatItem) {
            seatOffset = getSeatHeight(seatItem.kind) - 0.76;
          }
        }
      }
    }

    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const mouthY = 1.45 + seatOffset;

    const count = Math.round(9 + intensity * 12);
    for (let i = 0; i < count; i += 1) {
      const opacity = 0.2 + Math.random() * 0.06;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xf1f5f9 : 0xe2e8f0,
        transparent: true,
        opacity,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(SHARED_SMOKE_GEO, mat);
      const baseScale = 0.16 + Math.random() * 0.12;
      mesh.scale.setScalar(baseScale);
      const fwdDist = 0.24 + Math.random() * 0.14;
      const sideOffset = (Math.random() - 0.5) * 0.12;
      mesh.position.set(
        emitterX + fwdX * fwdDist + rightX * sideOffset,
        mouthY + (Math.random() - 0.5) * 0.08,
        emitterZ + fwdZ * fwdDist + rightZ * sideOffset,
      );
      scene.add(mesh);
      const forwardSpeed = 0.45 + intensity * 0.55 + Math.random() * 0.25;
      const lateralDrift = (Math.random() - 0.5) * 0.24;
      particlesRef.current.push({
        mesh,
        mat,
        vx: fwdX * forwardSpeed + rightX * lateralDrift,
        vy: 0.48 + Math.random() * (0.42 + intensity * 0.35),
        vz: fwdZ * forwardSpeed + rightZ * lateralDrift,
        grow: 1.45 + Math.random() * 0.7,
        spin: (Math.random() - 0.5) * 1.1,
        baseScale,
        windCurl: Math.random() * Math.PI * 2,
        age: 0,
        maxAge: 1.45 + Math.random() * 0.65,
        initialOpacity: opacity,
      });
    }

    const ringCount = intensity > 0.55 ? 3 : intensity > 0.25 ? 2 : 1;
    for (let r = 0; r < ringCount; r += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf1f5f9,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(SHARED_RING_GEO, mat);
      const baseScale = 0.22 + r * 0.08;
      ring.scale.setScalar(baseScale);
      ring.rotation.set(-0.35, yaw, 0);
      const fwdDist = 0.3 + r * 0.08;
      ring.position.set(
        emitterX + fwdX * fwdDist,
        mouthY + 0.04 + r * 0.07,
        emitterZ + fwdZ * fwdDist,
      );
      scene.add(ring);
      const ringSpeed = 0.52 + r * 0.12;
      particlesRef.current.push({
        mesh: ring,
        mat,
        vx: fwdX * ringSpeed,
        vy: 0.62 + r * 0.14,
        vz: fwdZ * ringSpeed,
        grow: 1.5,
        spin: 0.35,
        baseScale,
        windCurl: Math.random() * Math.PI * 2,
        age: 0,
        maxAge: 1.65 + r * 0.2,
        initialOpacity: 0.22,
      });
    }
  };

  const spawnTeleportFx = (worldX: number, worldZ: number, colorHex: number) => {
    const scene = sceneRef.current;
    if (!scene) return;

    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.5, 22), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(worldX, 0.08, worldZ);
    scene.add(ring);

    const pillarMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.54, 4.0, 14, 1, true),
      pillarMat,
    );
    pillar.position.set(worldX, 2.0, worldZ);
    scene.add(pillar);

    beamsRef.current.push({
      ring,
      ringMat,
      pillar,
      pillarMat,
      age: 0,
      maxAge: 0.5,
    });
  };

  useEffect(() => {
    const activeLayout =
      (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
        ? frozenLayoutRef.current
        : props.layout;
    const nextColliders = buildOfficeColliders(activeLayout, props.furniture);
    collidersRef.current = nextColliders;
    const pos = localPosRef.current;
    if (pos && !pos.sittingOnId) {
      const resolved = resolveCircleCollisions(pos.x, pos.y, PLAYER_COLLISION_RADIUS, nextColliders);
      const safe = clampToWalkableOffice(resolved.x, resolved.y, activeLayout, 8);
      if (Math.hypot(safe.x - pos.x, safe.y - pos.y) > 1.5) {
        pos.x = safe.x;
        pos.y = safe.y;
        propsRef.current.onMoveSelf(Math.round(pos.x), Math.round(pos.y), pos.facing);
      }
    }
  }, [props.layoutKey, props.furniture]);

  const spawnInteractionBurst = (
    worldX: number,
    worldY: number,
    worldZ: number,
    count: number,
    colors: readonly number[],
    smokeLike = false,
  ) => {
    const scene = sceneRef.current;
    if (!scene) return;
    for (let i = 0; i < count; i += 1) {
      if (particlesRef.current.length > 140) break;
      const colorHex = colors[i % colors.length] ?? 0xfef08a;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: smokeLike ? 0.45 : 0.92,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(smokeLike ? SHARED_SMOKE_GEO : SHARED_SPARK_GEO, mat);
      const baseScale = smokeLike ? 0.42 + Math.random() * 0.25 : 0.72 + Math.random() * 0.45;
      mesh.scale.setScalar(baseScale);
      mesh.position.set(
        worldX + (Math.random() - 0.5) * 0.55,
        worldY + Math.random() * 0.25,
        worldZ + (Math.random() - 0.5) * 0.55,
      );
      scene.add(mesh);
      particlesRef.current.push({
        mesh,
        mat,
        vx: (Math.random() - 0.5) * (smokeLike ? 0.36 : 1.7),
        vy: smokeLike ? 0.85 + Math.random() * 0.55 : 1.3 + Math.random() * 1.2,
        vz: (Math.random() - 0.5) * (smokeLike ? 0.36 : 1.7),
        grow: smokeLike ? 1.55 : -0.42,
        spin: smokeLike ? 0.5 : 5.2,
        baseScale,
        age: 0,
        maxAge: smokeLike ? 1.15 + Math.random() * 0.35 : 0.6 + Math.random() * 0.35,
        initialOpacity: mat.opacity,
      });
    }
  };

  const spawnWindDissolveBurst = (
    cx: number,
    cz: number,
    halfW: number,
    halfD: number,
    minY: number,
    maxY: number,
    count: number,
    palette: readonly number[],
  ) => {
    const scene = sceneRef.current;
    if (!scene) return;
    for (let i = 0; i < count; i += 1) {
      if (particlesRef.current.length >= 240) break;
      const colorHex = palette[Math.floor(Math.random() * palette.length)] ?? 0xe2e8f0;
      const isMist = colorHex === 0xe2e8f0;
      const opacity = isMist ? 0.32 + Math.random() * 0.16 : 0.72 + Math.random() * 0.22;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(isMist ? SHARED_SMOKE_GEO : SHARED_SPARK_GEO, mat);
      const baseScale = isMist ? 0.18 + Math.random() * 0.16 : 0.55 + Math.random() * 0.55;
      mesh.scale.setScalar(baseScale);
      mesh.position.set(
        cx + (Math.random() * 2 - 1) * halfW,
        minY + Math.random() * (maxY - minY),
        cz + (Math.random() * 2 - 1) * halfD,
      );
      scene.add(mesh);
      particlesRef.current.push({
        mesh,
        mat,
        vx: 1.5 + Math.random() * 1.4,
        vy: 0.35 + Math.random() * 0.8,
        vz: -(0.9 + Math.random() * 0.9),
        grow: 0,
        shrink: 0.78 + Math.random() * 0.18,
        windCurl: Math.random() * Math.PI * 2,
        baseScale,
        spin: (Math.random() - 0.5) * 6.5,
        age: 0,
        maxAge: 0.75 + Math.random() * 0.55,
        initialOpacity: opacity,
      });
    }
  };

  useEffect(() => {
    for (const puff of props.smokePuffs) {
      if (handledPuffsRef.current.has(puff.id)) continue;
      handledPuffsRef.current.add(puff.id);
      spawnSmokeCloud(toWorldX(puff.x), toWorldZ(puff.y), puff.intensity);
    }
  }, [props.smokePuffs]);

  useEffect(() => {
    const layer = labelLayerRef.current;
    if (!layer) return;
    const { furniture, soundEngine } = propsRef.current;
    for (const ev of props.furnitureInteractions) {
      if (handledInteractionsRef.current.has(ev.id)) continue;
      handledInteractionsRef.current.add(ev.id);
      const item = furniture.find((f) => f.id === ev.furnitureId);
      if (!item) continue;

      activeFxRef.current = activeFxRef.current.filter((existing) => {
        if (existing.furnitureId === ev.furnitureId) {
          existing.el.remove();
          return false;
        }
        return true;
      });

      const wx = toWorldX(item.x);
      const wz = toWorldZ(item.y);
      soundEngine.unlock();

      if (ev.kind === "slot_machine") {
        soundEngine.playSlotSpinStart();
        const card = document.createElement("div");
        card.className = "world-casino-card";
        const reelsRow = document.createElement("div");
        reelsRow.className = "world-casino-reels";
        const reelEls: HTMLSpanElement[] = [];
        for (let r = 0; r < 3; r += 1) {
          const span = document.createElement("span");
          span.className = "world-casino-reel";
          span.textContent = SLOT_SYMBOLS[(ev.id + r * 2) % SLOT_SYMBOLS.length]!;
          reelsRow.appendChild(span);
          reelEls.push(span);
        }
        const labelEl = document.createElement("div");
        labelEl.className = "world-casino-label";
        labelEl.textContent = "SPINNING...";
        card.append(reelsRow, labelEl);
        layer.appendChild(card);

        activeFxRef.current.push({
          id: ev.id,
          furnitureId: ev.furnitureId,
          kind: ev.kind,
          outcome: ev.outcome,
          reels: ev.reels && ev.reels.length === 3 ? ev.reels : ["🍒", "🍋", "🔔"],
          label: ev.label,
          el: card,
          reelEls,
          labelEl,
          age: 0,
          duration: 3.45,
          nextTickAt: 0.08,
          tickStep: 0,
          revealedReels: 0,
          resultTriggered: false,
          lastSteamAt: 0,
        });
      } else {
        if (ev.kind === "espresso_bar") {
          soundEngine.playEspressoSteam();
          spawnInteractionBurst(wx, 1.12, wz, 8, [0xf8fafc, 0xe2e8f0], true);
        } else if (ev.kind === "coffee_table" || ev.kind === "meeting_table") {
          soundEngine.playPaperRustle();
          spawnInteractionBurst(wx, 0.72, wz, 7, [0xf8fafc, 0xfef3c7]);
        } else if (ev.kind === "bookshelf") {
          soundEngine.playBookFlip();
          spawnInteractionBurst(wx, 1.35, wz, 6, [0xfef3c7, 0xfde68a]);
        } else if (ev.kind === "plant") {
          soundEngine.playPlantRustle();
          spawnInteractionBurst(wx, 1.15, wz, 8, [0x4ade80, 0x22c55e, 0x86efac]);
        } else if (ev.kind === "floor_lamp" || ev.kind === "table_lamp" || ev.kind === "neon_sign") {
          soundEngine.playLampSwitch(ev.lit ?? true);
          if (ev.lit ?? true) {
            spawnInteractionBurst(wx, 1.45, wz, 6, [0xfef08a, 0x38bdf8]);
          }
        } else if (ev.kind === "whiteboard") {
          soundEngine.playWhiteboardDraw();
          spawnInteractionBurst(wx, 1.35, wz, 8, [0x38bdf8, 0xf472b6, 0xa78bfa]);
        } else if (ev.kind === "arcade") {
          soundEngine.playArcadeCoin();
          spawnInteractionBurst(wx, 1.45, wz, 11, [0x38bdf8, 0xc084fc, 0xfacc15]);
        } else if (ev.kind === "jukebox") {
          soundEngine.playVinylToggle(ev.lit ?? true);
          if (ev.lit ?? true) {
            spawnInteractionBurst(wx, 1.1, wz, 9, [0xf59e0b, 0xfde047, 0x38bdf8]);
          }
        } else if (ev.kind === "ping_pong") {
          soundEngine.playPingPongRally();
          spawnInteractionBurst(wx, 1.05, wz, 7, [0xf8fafc, 0xfb923c]);
        } else if (ev.kind === "aquarium") {
          soundEngine.playAquariumFeed();
          spawnInteractionBurst(wx, 1.32, wz, 12, [0x38bdf8, 0x67e8f9, 0xe0f2fe]);
        } else if (ev.kind === "fireplace") {
          soundEngine.playFireplaceToggle(ev.lit ?? true);
          if (ev.lit ?? true) {
            spawnInteractionBurst(wx, 0.92, wz, 14, [0xf97316, 0xfacc15, 0xfb923c]);
          } else {
            spawnInteractionBurst(wx, 0.92, wz, 6, [0x71717a, 0xa1a1aa], true);
          }
        } else if (ev.kind === "chess_table") {
          soundEngine.playChessMove();
          chessMoveStepRef.current += 1;
          spawnInteractionBurst(wx, 0.92, wz, 5, [0xfef3c7, 0xd4d4d8]);
        } else if (ev.kind === "vending_machine") {
          soundEngine.playVendingDispense();
          spawnInteractionBurst(wx, 1.1, wz, 10, [0x38bdf8, 0x34d399, 0xfde047]);
        } else if (ev.kind === "synth_station") {
          soundEngine.playSynthChord(synthStepRef.current++);
          spawnInteractionBurst(wx, 1.12, wz, 12, [0xc084fc, 0x38bdf8, 0xf472b6]);
        }

        const toast = document.createElement("div");
        toast.className = "world-fx-toast";
        toast.textContent = ev.label;
        layer.appendChild(toast);
        activeFxRef.current.push({
          id: ev.id,
          furnitureId: ev.furnitureId,
          kind: ev.kind,
          outcome: ev.outcome,
          reels: [],
          label: ev.label,
          el: toast,
          reelEls: [],
          labelEl: null,
          age: 0,
          duration: 1.85,
          nextTickAt: 99,
          tickStep: 0,
          revealedReels: 3,
          resultTriggered: true,
          lastSteamAt: 0,
        });
      }
    }
  }, [props.furnitureInteractions]);

  useEffect(() => {
    if (!props.walkTarget || !localPosRef.current) return;
    const walkLayout =
      (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
        ? frozenLayoutRef.current
        : props.layout;
    const prevX = toWorldX(localPosRef.current.x);
    const prevZ = toWorldZ(localPosRef.current.y);
    const safeTarget = clampToWalkableOffice(props.walkTarget.x, props.walkTarget.y, walkLayout, 8);
    const resolved = resolveCircleCollisions(
      safeTarget.x,
      safeTarget.y,
      PLAYER_COLLISION_RADIUS,
      collidersRef.current,
    );

    spawnTeleportFx(prevX, prevZ, 0xa78bfa);
    localPosRef.current.x = resolved.x;
    localPosRef.current.y = resolved.y;
    localPosRef.current.vx = 0;
    localPosRef.current.vy = 0;
    localPosRef.current.sittingOnId = null;
    localPosRef.current.seatRotation = null;
    spawnTeleportFx(toWorldX(resolved.x), toWorldZ(resolved.y), 0x38bdf8);
    propsRef.current.soundEngine.unlock();
    propsRef.current.soundEngine.playTeleportSound();

    cameraFollowSelfRef.current = true;
    props.onMoveSelf(Math.round(resolved.x), Math.round(resolved.y), localPosRef.current.facing);
    props.onClearWalkTarget();
  }, [
    props.walkTarget,
    props.layout.width,
    props.layout.height,
    props.onMoveSelf,
    props.onClearWalkTarget,
  ]);

  useEffect(() => {
    const world = worldRef.current;
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    if (!world || !renderer || !scene) return;
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const statusByZoneId = new Map(props.layout.zones.map((z) => [z.id, z.status]));
    const roomById = new Map(props.layout.rooms.map((r) => [r.id, r]));
    const hallCX = toWorldX(props.layout.hallwayRect.x + props.layout.hallwayRect.w / 2);
    const hallCZ = toWorldZ(props.layout.hallwayRect.y + props.layout.hallwayRect.h / 2);
    const hallLeftX = toWorldX(props.layout.hallwayRect.x);
    const parkExitX = hallLeftX - 24;
    const parkThresholdX = hallLeftX - 3.6;

    const justWentOffline = new Set<string>();
    const justCameOnline = new Set<string>();
    for (const room of props.layout.rooms) {
      const wasOnline = prevRoomOnlineRef.current.get(room.id);
      if (wasOnline === true && !room.hostEnabled) {
        justWentOffline.add(room.id);
      } else if (wasOnline === false && room.hostEnabled) {
        justCameOnline.add(room.id);
      }
      prevRoomOnlineRef.current.set(room.id, room.hostEnabled);
      for (let i = 0; i < world.roomLightSpecs.length; i += 1) {
        const spec = world.roomLightSpecs[i]!;
        if (spec.roomId === room.id) {
          spec.offline = !room.hostEnabled;
          const poolLight = roomLightPoolRef.current[i];
          if (!room.hostEnabled && poolLight) {
            poolLight.intensity = 0;
          }
          break;
        }
      }
    }

    if (justCameOnline.size > 0) {
      const keptDeparting: DepartingAgent[] = [];
      for (const ag of departingAgentsRef.current) {
        let matched = false;
        for (const roomId of justCameOnline) {
          if (ag.roomId.startsWith(`offline:${roomId}:`)) {
            matched = true;
            break;
          }
        }
        if (matched) {
          scene.remove(ag.mesh);
          disposeObjectSafe(ag.mesh);
        } else {
          keptDeparting.push(ag);
        }
      }
      departingAgentsRef.current = keptDeparting;
    }

    const departIdxByRoom = new Map<string, number>();
    let playedReturnTeleport = false;
    for (const rig of world.agentRigs) {
      const room = rig.roomId ? roomById.get(rig.roomId) ?? null : null;
      const nextOffline = room ? !room.hostEnabled : false;
      const nextStatus = statusByZoneId.get(rig.zoneId) ?? null;
      const offlineChanged = rig.offline !== nextOffline;
      const statusChanged = rig.status !== nextStatus;

      if (offlineChanged) {
        rig.offline = nextOffline;
        rig.root.visible = !nextOffline && !arrivingZoneIdsRef.current.has(rig.zoneId);
        if (!nextOffline && room && justCameOnline.has(room.id)) {
          spawnTeleportFx(rig.worldX, rig.worldZ, 0x38bdf8);
          if (!playedReturnTeleport) {
            playedReturnTeleport = true;
            propsRef.current.soundEngine.unlock();
            propsRef.current.soundEngine.playTeleportSound();
          }
        } else if (nextOffline && room && justWentOffline.has(room.id)) {
          const idx = departIdxByRoom.get(room.id) ?? 0;
          departIdxByRoom.set(room.id, idx + 1);
          const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
          const doorCenterX = toWorldX(room.doorRect.x + room.doorRect.w / 2);
          const doorWorldZ = toWorldZ(doorOnBottom ? room.rect.y + room.rect.h : room.rect.y);
          const roomMinZ = toWorldZ(room.rect.y) + 0.75;
          const roomMaxZ = toWorldZ(room.rect.y + room.rect.h) - 0.75;
          const insideDoorZ = doorOnBottom ? doorWorldZ - 0.9 : doorWorldZ + 0.9;
          const outsideDoorZ = doorOnBottom ? doorWorldZ + 1.25 : doorWorldZ - 1.25;
          const rawAisleZ = doorOnBottom ? rig.worldZ + 0.85 : rig.worldZ - 0.85;
          const aisleZ = Math.max(roomMinZ, Math.min(roomMaxZ, rawAisleZ));
          const laneJitter = ((idx % 3) - 1) * 0.55;
          const agentMesh = createDepartingAgentMesh(rig.brand, rig.isMain);
          agentMesh.position.set(rig.worldX, rig.baseY, rig.worldZ);
          agentMesh.rotation.y = rig.baseRotY;
          scene.add(agentMesh);
          departingAgentsRef.current.push({
            roomId: `offline:${room.id}:${rig.zoneId}`,
            mesh: agentMesh,
            leftArm: agentMesh.getObjectByName("LeftArmPivot") ?? null,
            rightArm: agentMesh.getObjectByName("RightArmPivot") ?? null,
            waypoints: [
              { x: rig.worldX, z: aisleZ },
              { x: doorCenterX, z: aisleZ },
              { x: doorCenterX, z: insideDoorZ },
              { x: doorCenterX, z: outsideDoorZ },
              { x: doorCenterX, z: hallCZ + laneJitter },
              { x: Math.min(doorCenterX, hallCX), z: hallCZ + laneJitter },
              { x: parkThresholdX, z: hallCZ + laneJitter },
              { x: parkExitX, z: hallCZ + laneJitter * 2.2 },
            ],
            doorWaypointIndex: 3,
            waypointIdx: 0,
            exitedRoom: false,
            delay: idx * 0.35,
            baseY: rig.baseY,
            yaw: rig.baseRotY,
            speed: 3.6 + (idx % 3) * 0.25,
            stuckTime: 0,
            age: 0,
            bypassSide: idx % 2 === 0 ? 1 : -1,
          });
        }
      }

      if (offlineChanged || statusChanged) {
        rig.status = nextStatus;
        const statusColor = getTaskStatusColor(nextStatus);
        rig.floorGlowMat.color.setHex(statusColor.hex);
        rig.borderGlowMat.color.setHex(statusColor.hex);
        if (rig.trimGlowMat) {
          rig.trimGlowMat.color.setHex(statusColor.hex);
          rig.trimGlowMat.emissive.setHex(statusColor.hex);
        }
        rig.deskAccentMat.color.setHex(statusColor.hex);
        rig.deskAccentMat.emissive.setHex(statusColor.hex);

        const nextScreenMat = getMonitorScreenMaterial(nextStatus, rig.brand, nextOffline, maxAniso);
        for (const target of rig.monitorScreenMeshes) {
          if (target.materialIndex !== null && Array.isArray(target.mesh.material)) {
            const nextList = [...target.mesh.material];
            nextList[target.materialIndex] = nextScreenMat;
            target.mesh.material = nextList;
          } else {
            target.mesh.material = nextScreenMat;
          }
        }
        rig.monitorMaterials = [nextScreenMat];

        if (!rig.isMain) {
          const subEl = worldLabelElsRef.current.get(`sub:${rig.zoneId}`);
          if (subEl) {
            subEl.className = `world-tag world-tag-subagent ${statusColor.statusClass}`;
            subEl.style.setProperty("--status-accent", statusColor.css);
          }
        }
      }
    }
    for (const room of props.layout.rooms) {
      const el = worldLabelElsRef.current.get(`room:${room.id}`);
      if (!el) continue;
      const doorTitle = room.title.length > 34 ? `${room.title.slice(0, 33)}…` : room.title;
      setRoomLabelContent(el, doorTitle, !room.unlocked);
    }
  }, [props.layout]);

  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!scene || !renderer) return;
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (prevLayoutRef.current) {
      launchSettledRoomDeparture(prevLayoutRef.current, props.layout, maxAniso);
      launchNewZoneArrivals(prevLayoutRef.current, props.layout);
    }
    rebuildWorldWithReservedBounds(props.layout, maxAniso);
    prevLayoutRef.current = props.layout;
  }, [props.layoutKey]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const map = furnitureMeshesRef.current;
    const liveIds = new Set(props.furniture.map((f) => f.id));

    for (const [id, mesh] of map) {
      if (!liveIds.has(id)) {
        if (hoveredDeleteIdRef.current === id) {
          clearDeleteHighlight();
        }
        scene.remove(mesh);
        disposeObjectSafe(mesh);
        map.delete(id);
      }
    }

    for (const item of props.furniture) {
      if (!map.has(item.id)) {
        const mesh = createFurnitureMesh(item.kind);
        mesh.position.set(toWorldX(item.x), 0, toWorldZ(item.y));
        mesh.rotation.y = item.rotation;
        scene.add(mesh);
        map.set(item.id, mesh);
      }
    }
    if (rendererRef.current) {
      rendererRef.current.shadowMap.needsUpdate = true;
    }
  }, [props.furniture]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    clearDeleteHighlight();
    if (ghostRef.current) {
      scene.remove(ghostRef.current);
      disposeObjectSafe(ghostRef.current);
      ghostRef.current = null;
      ghostCompassRef.current = null;
    }
    ghostAnchorRef.current = null;
    if (props.buildMode && props.buildTool !== "delete") {
      const ghost = createFurnitureMesh(props.buildTool, false);
      ghost.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false;
          obj.receiveShadow = false;
          if (!obj.userData.sharedMaterial) {
            const oldMats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of oldMats) {
              mat.dispose();
            }
          }
          obj.userData.sharedMaterial = false;
          obj.material = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.42,
            depthWrite: false,
          });
        }
      });
      const compassGroup = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.68, 0.78, 32),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      ring.userData.isGhostCompass = true;
      const pointerTick = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.34, 8),
        new THREE.MeshBasicMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        }),
      );
      pointerTick.rotation.x = Math.PI / 2;
      pointerTick.position.set(0, 0.05, 0.96);
      pointerTick.userData.isGhostCompass = true;
      compassGroup.add(ring, pointerTick);
      compassGroup.visible = false;
      ghost.add(compassGroup);
      ghostCompassRef.current = compassGroup;

      ghost.rotation.y = ghostRotationRef.current;
      ghost.visible = false;
      scene.add(ghost);
      ghostRef.current = ghost;
    }
  }, [props.buildMode, props.buildTool]);

  useEffect(() => {
    const syncAvatarsFromStore = () => {
      const scene = sceneRef.current;
      const shadowTex = shadowTexRef.current;
      const layer = labelLayerRef.current;
      if (!scene || !shadowTex) return;
      const store = propsRef.current.avatarStore;
      const selfId = propsRef.current.selfId;
      const rigs = playerRigsRef.current;

      const activeIds = new Set<string>();
      for (const avatar of store.values()) {
        activeIds.add(avatar.id);
        const isSelf = avatar.id === selfId;
        const existing = rigs.get(avatar.id);
        if (!existing) {
          const created = createPlayerRig(avatar, isSelf, shadowTex);
          scene.add(created.root);
          rigs.set(avatar.id, created);
          if (layer) {
            const el = document.createElement("div");
            setPlayerLabelContent(el, avatar.name, avatar.color, isSelf);
            layer.appendChild(el);
            playerLabelElsRef.current.set(avatar.id, el);
          }
        } else {
          existing.targetX = toWorldX(avatar.x);
          existing.targetZ = toWorldZ(avatar.y);
          existing.pttRing.visible = avatar.holdingPtt;
          const ringMat = existing.selfRing.material as THREE.MeshBasicMaterial;
          ringMat.opacity = isSelf ? 0.65 : 0.2;
          const labelEl = playerLabelElsRef.current.get(avatar.id);
          if (labelEl) {
            setPlayerLabelContent(labelEl, avatar.name, avatar.color, isSelf);
          }
        }
        if (isSelf && !localPosRef.current) {
          localPosRef.current = {
            x: avatar.x,
            y: avatar.y,
            vx: 0,
            vy: 0,
            facing: avatar.facing,
            angle: 0,
            sittingOnId: avatar.sittingOnId,
            seatRotation: avatar.seatRotation,
          };
          cameraTargetRef.current.set(toWorldX(avatar.x), 0, toWorldZ(avatar.y));
        } else if (isSelf && localPosRef.current) {
          const localSitting = localPosRef.current.sittingOnId;
          if (
            localSitting &&
            !propsRef.current.furniture.some((f) => f.id === localSitting)
          ) {
            localPosRef.current.sittingOnId = null;
            localPosRef.current.seatRotation = null;
          }
        }
      }

      for (const [id, rig] of rigs) {
        if (!activeIds.has(id)) {
          scene.remove(rig.root);
          disposeObjectSafe(rig.root);
          rigs.delete(id);
          const labelEl = playerLabelElsRef.current.get(id);
          if (labelEl) {
            labelEl.remove();
            playerLabelElsRef.current.delete(id);
          }
        }
      }
    };

    syncAvatarsFromStore();
    return props.avatarStore.subscribe(syncAvatarsFromStore);
  }, [props.avatarStore, props.selfId]);

  useEffect(() => {
    const isInputFocused = (target: EventTarget | null): boolean =>
      target instanceof HTMLElement &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable);

    const MOVE_CODES = new Set([
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
    ]);

    const onKeyDown = (e: KeyboardEvent) => {
      if (isInputFocused(e.target)) return;
      propsRef.current.soundEngine.unlock();
      if (
        (e.code === "ShiftLeft" || e.code === "ShiftRight") &&
        propsRef.current.buildMode &&
        ghostCompassRef.current &&
        ghostAnchorRef.current
      ) {
        ghostCompassRef.current.visible = true;
        return;
      }
      if (e.code === "KeyE" && !e.repeat && !propsRef.current.buildMode && localPosRef.current) {
        const pos = localPosRef.current;
        if (pos.sittingOnId) {
          const sat = propsRef.current.furniture.find((f) => f.id === pos.sittingOnId);
          if (sat && (sat.kind === "meeting_table" || sat.kind === "chess_table")) {
            e.preventDefault();
            propsRef.current.onInteractFurniture(sat.id);
            return;
          }
        }
        let nearest: PlacedFurniture | null = null;
        let nearestDist = 96;
        for (const item of propsRef.current.furniture) {
          if (
            SITTABLE_FURNITURE.has(item.kind) &&
            item.kind !== "meeting_table" &&
            item.kind !== "chess_table"
          ) {
            continue;
          }
          const d = Math.hypot(item.x - pos.x, item.y - pos.y);
          if (d < nearestDist) {
            nearestDist = d;
            nearest = item;
          }
        }
        if (nearest) {
          e.preventDefault();
          propsRef.current.onInteractFurniture(nearest.id);
          return;
        }
      }
      if (e.code === "KeyF" && !e.repeat && !propsRef.current.buildMode) {
        const selfId = propsRef.current.selfId;
        const selfAv = selfId ? propsRef.current.avatarStore.get(selfId) : null;
        if (selfAv?.heldDrink && selfAv.heldDrink.sipsLeft > 0) {
          e.preventDefault();
          const key = `${selfAv.heldDrink.kind}:${selfAv.heldDrink.name}`;
          if (drinkingLocalRef.current.drinkKey !== key || drinkingLocalRef.current.level <= 0) {
            drinkingLocalRef.current.drinkKey = key;
            drinkingLocalRef.current.level = selfAv.heldDrink.sipsLeft;
          }
          if (!drinkingLocalRef.current.active) {
            drinkingLocalRef.current.active = true;
            drinkingLocalRef.current.lastSyncAt = performance.now();
            propsRef.current.onDrinkState?.(true, Math.round(drinkingLocalRef.current.level));
          }
          return;
        }
      }
      if (MOVE_CODES.has(e.code)) {
        e.preventDefault();
        keysRef.current.add(e.code);
        cameraFollowSelfRef.current = true;
        propsRef.current.onCancelMiniGame?.();
        if (localPosRef.current?.sittingOnId) {
          const activeLayout =
            (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) &&
            frozenLayoutRef.current
              ? frozenLayoutRef.current
              : propsRef.current.layout;
          localPosRef.current.sittingOnId = null;
          localPosRef.current.seatRotation = null;
          const resolved = resolveCircleCollisions(
            localPosRef.current.x,
            localPosRef.current.y,
            PLAYER_COLLISION_RADIUS,
            collidersRef.current,
          );
          const safe = clampToWalkableOffice(resolved.x, resolved.y, activeLayout, 8);
          localPosRef.current.x = safe.x;
          localPosRef.current.y = safe.y;
          propsRef.current.soundEngine.playStandSound();
          propsRef.current.onSitSelf(null, localPosRef.current.x, localPosRef.current.y, null, null);
        }
        return;
      }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        if (!smokingLocalRef.current.active) {
          smokingLocalRef.current = { active: true, startedAt: performance.now() };
          propsRef.current.onSmokeState(true);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.code === "ShiftLeft" || e.code === "ShiftRight") && ghostCompassRef.current) {
        ghostCompassRef.current.visible = false;
      }
      if (keysRef.current.delete(e.code) && localPosRef.current && !localPosRef.current.sittingOnId) {
        propsRef.current.onMoveSelf(
          Math.round(localPosRef.current.x),
          Math.round(localPosRef.current.y),
          localPosRef.current.facing,
        );
        return;
      }
      if (e.code === "KeyF" && drinkingLocalRef.current.active) {
        e.preventDefault();
        drinkingLocalRef.current.active = false;
        propsRef.current.onDrinkState?.(false, Math.max(0, Math.round(drinkingLocalRef.current.level)));
        return;
      }
      if (e.code === "Space" && smokingLocalRef.current.active) {
        e.preventDefault();
        const heldMs = performance.now() - smokingLocalRef.current.startedAt;
        const intensity = Math.max(0.2, Math.min(1, heldMs / 2000));
        smokingLocalRef.current.active = false;
        propsRef.current.onSmokeState(false, intensity);
      }
    };

    const onBlur = () => {
      if (drinkingLocalRef.current.active) {
        drinkingLocalRef.current.active = false;
        propsRef.current.onDrinkState?.(false, Math.max(0, Math.round(drinkingLocalRef.current.level)));
      }
      keysRef.current.clear();
      if (smokingLocalRef.current.active) {
        smokingLocalRef.current.active = false;
        propsRef.current.onSmokeState(false, 0.35);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x3b5870);
    const fog = new THREE.Fog(0x3b5870, 72, 185);
    scene.fog = fog;
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      300,
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const atmosphere = createProductionAtmospherePipeline(
      renderer,
      scene,
      camera,
      container.clientWidth,
      container.clientHeight,
    );
    scene.environmentIntensity = 0.6;

    const hemi = new THREE.HemisphereLight(0xeef5ff, 0x334031, 0.5);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7e8, 2.95);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 140;
    sun.shadow.camera.left = -SHADOW_BOUND;
    sun.shadow.camera.right = SHADOW_BOUND;
    sun.shadow.camera.top = SHADOW_BOUND;
    sun.shadow.camera.bottom = -SHADOW_BOUND;
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.025;
    const totalCX = (propsRef.current.layout.width * WORLD_SCALE) / 2;
    const totalCZ = (propsRef.current.layout.height * WORLD_SCALE) / 2;
    sun.position.set(totalCX - 22, 24, totalCZ + 22);
    sun.target.position.set(totalCX, 0, totalCZ);
    scene.add(sun);
    scene.add(sun.target);
    sunRef.current = sun;

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.42);
    rim.position.set(totalCX + 22, 16, totalCZ - 24);
    scene.add(rim);
    rimRef.current = rim;

    const hallLight = new THREE.PointLight(0xffe7c2, 0, 22, 1.5);
    hallLight.position.set(totalCX, 3.3, totalCZ);
    scene.add(hallLight);
    hallLightRef.current = hallLight;

    const roomPool: THREE.PointLight[] = [];
    for (let i = 0; i < 6; i += 1) {
      const rLight = new THREE.PointLight(0xffd296, 0, 19, 1.15);
      rLight.position.set(totalCX, 3.1, totalCZ);
      scene.add(rLight);
      roomPool.push(rLight);
    }
    roomLightPoolRef.current = roomPool;

    const rainCount = 260;
    const rainOffsets = new Float32Array(rainCount * 3);
    const rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i += 1) {
      rainOffsets[i * 3] = (Math.random() - 0.5) * 44;
      rainOffsets[i * 3 + 1] = Math.random() * 16;
      rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const rainGeo = new THREE.BufferGeometry();
    const rainPosAttr = new THREE.BufferAttribute(rainPositions, 3);
    rainGeo.setAttribute("position", rainPosAttr);
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xd8e6f5,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const rainLines = new THREE.LineSegments(rainGeo, rainMat);
    rainLines.frustumCulled = false;
    rainLines.visible = false;
    scene.add(rainLines);

    const shadowTex = createSoftShadowTexture();
    shadowTexRef.current = shadowTex;

    let sceneReadyReported = false;
    let modelsRebuilt = false;
    let rebuiltDuringMount = false;
    void preloadOfficeModels();
    const unsubModels = onModelsReady(() => {
      rebuildAllWorldAndAssets(true);
      modelsRebuilt = true;
      rebuiltDuringMount = true;
    });
    if (!rebuiltDuringMount) {
      rebuildAllWorldAndAssets();
    }

    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const screenToGround = (clientX: number, clientY: number): THREE.Vector3 | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hit = new THREE.Vector3();
      return raycaster.ray.intersectPlane(groundPlane, hit) ? hit : null;
    };

    const pickFurnitureAtPointer = (
      clientX: number,
      clientY: number,
    ): PlacedFurniture | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const entries = Array.from(furnitureMeshesRef.current.entries());
      let bestId: string | null = null;
      let bestDist = Infinity;
      for (const [id, group] of entries) {
        const hits = raycaster.intersectObject(group, true);
        if (hits.length > 0 && hits[0]!.distance < bestDist) {
          bestDist = hits[0]!.distance;
          bestId = id;
        }
      }
      if (bestId) {
        return propsRef.current.furniture.find((f) => f.id === bestId) ?? null;
      }

      const hit = screenToGround(clientX, clientY);
      if (!hit) return null;
      const lx = toLayoutX(hit.x);
      const ly = toLayoutY(hit.z);
      let nearest: PlacedFurniture | null = null;
      let nearestDist = 42;
      for (const item of propsRef.current.furniture) {
        const d = Math.hypot(item.x - lx, item.y - ly);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = item;
        }
      }
      return nearest;
    };

    let dragging = false;
    let dragStartWorld: THREE.Vector3 | null = null;
    let dragMoved = false;

    const canBuildAt = (lx: number, ly: number, activeLayout: OfficeLayout): boolean => {
      const selfId = propsRef.current.selfId;
      const selfAvatar = selfId ? propsRef.current.avatarStore.get(selfId) : null;
      const selfName = (selfAvatar?.name ?? "").trim().toLowerCase();
      for (const room of activeLayout.rooms) {
        const r = room.rect;
        if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) {
          if (!room.hostEnabled) return false;
          if (room.unlocked) return true;
          if (room.ownerUserId) return room.ownerUserId === selfId;
          return selfName.length > 0 && room.ownerName.trim().toLowerCase() === selfName;
        }
      }
      return true;
    };

    const onPointerDown = (e: PointerEvent) => {
      propsRef.current.soundEngine.unlock();
      if (e.button === 2) {
        if (propsRef.current.buildMode) {
          const target = pickFurnitureAtPointer(e.clientX, e.clientY);
          const activeLayout =
            (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
              ? frozenLayoutRef.current
              : propsRef.current.layout;
          if (target && canBuildAt(target.x, target.y, activeLayout)) {
            propsRef.current.onRemoveFurniture(target.id);
          }
          return;
        }
        const target = pickFurnitureAtPointer(e.clientX, e.clientY);
        if (!target) return;
        if (SITTABLE_FURNITURE.has(target.kind) && localPosRef.current) {
          if (
            (target.kind === "meeting_table" || target.kind === "chess_table") &&
            localPosRef.current.sittingOnId === target.id
          ) {
            propsRef.current.onInteractFurniture(target.id);
            return;
          }
          const hit = screenToGround(e.clientX, e.clientY);
          const clickLX = hit ? toLayoutX(hit.x) : target.x;
          const clickLY = hit ? toLayoutY(hit.z) : target.y;
          const occupied = new Set<number>();
          for (const av of propsRef.current.avatarStore.values()) {
            if (
              av.id !== propsRef.current.selfId &&
              av.sittingOnId === target.id &&
              av.seatSlot !== null &&
              av.seatSlot !== undefined
            ) {
              occupied.add(av.seatSlot);
            }
          }
          const placement = pickAvailableSeatSlot(target, clickLX, clickLY, occupied);
          if (placement) {
            localPosRef.current.x = placement.x;
            localPosRef.current.y = placement.y;
            localPosRef.current.vx = 0;
            localPosRef.current.vy = 0;
            localPosRef.current.sittingOnId = target.id;
            localPosRef.current.seatRotation = placement.rotation;
            localPosRef.current.angle = placement.rotation;
            cameraFollowSelfRef.current = true;
            propsRef.current.soundEngine.playSitSound();
            propsRef.current.onSitSelf(
              target.id,
              Math.round(placement.x),
              Math.round(placement.y),
              placement.rotation,
              placement.slot,
            );
          }
          return;
        }
        propsRef.current.onInteractFurniture(target.id);
        return;
      }
      if (e.button !== 0) return;

      if (propsRef.current.buildMode) {
        const activeLayout =
          (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
            ? frozenLayoutRef.current
            : propsRef.current.layout;
        if (propsRef.current.buildTool === "delete") {
          const target = pickFurnitureAtPointer(e.clientX, e.clientY);
          if (target && canBuildAt(target.x, target.y, activeLayout)) {
            propsRef.current.onRemoveFurniture(target.id);
          }
        } else {
          const anchor = ghostAnchorRef.current;
          const hit = anchor ? null : screenToGround(e.clientX, e.clientY);
          const worldX = anchor ? anchor.x : hit ? hit.x : null;
          const worldZ = anchor ? anchor.z : hit ? hit.z : null;
          if (worldX === null || worldZ === null) return;
          const lx = toLayoutX(worldX);
          const ly = toLayoutY(worldZ);
          if (
            !isPointWalkable(lx, ly, activeLayout, 8) ||
            !canBuildAt(lx, ly, activeLayout) ||
            isFurnitureInDoorway(
              lx,
              ly,
              propsRef.current.buildTool,
              ghostRotationRef.current,
              activeLayout,
            )
          ) {
            return;
          }
          propsRef.current.onPlaceFurniture(
            propsRef.current.buildTool,
            lx,
            ly,
            ghostRotationRef.current,
          );
        }
        return;
      }

      dragging = true;
      dragMoved = false;
      dragStartWorld = screenToGround(e.clientX, e.clientY);
      renderer.domElement.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (propsRef.current.buildMode) {
        const activeLayout =
          (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
            ? frozenLayoutRef.current
            : propsRef.current.layout;
        if (propsRef.current.buildTool === "delete") {
          const hovered = pickFurnitureAtPointer(e.clientX, e.clientY);
          const allowed = hovered && canBuildAt(hovered.x, hovered.y, activeLayout);
          setDeleteHighlight(allowed ? hovered.id : null);
          return;
        }
        if (ghostRef.current) {
          const hit = screenToGround(e.clientX, e.clientY);
          if (hit) {
            if (e.shiftKey && ghostAnchorRef.current) {
              const anchor = ghostAnchorRef.current;
              const dx = hit.x - anchor.x;
              const dz = hit.z - anchor.z;
              if (Math.hypot(dx, dz) > 0.08) {
                ghostRotationRef.current = Math.atan2(dx, dz);
              }
              const alx = toLayoutX(anchor.x);
              const aly = toLayoutY(anchor.z);
              const shiftValid =
                isPointWalkable(alx, aly, activeLayout, 14) &&
                canBuildAt(alx, aly, activeLayout) &&
                !isFurnitureInDoorway(
                  alx,
                  aly,
                  propsRef.current.buildTool,
                  ghostRotationRef.current,
                  activeLayout,
                );
              ghostRef.current.visible = true;
              ghostRef.current.position.set(anchor.x, 0, anchor.z);
              ghostRef.current.rotation.y = ghostRotationRef.current;
              setGhostTint(ghostRef.current, shiftValid);
              if (ghostCompassRef.current) {
                ghostCompassRef.current.visible = true;
              }
              return;
            }
            const lx = toLayoutX(hit.x);
            const ly = toLayoutY(hit.z);
            const inDoorway = isFurnitureInDoorway(
              lx,
              ly,
              propsRef.current.buildTool,
              ghostRotationRef.current,
              activeLayout,
            );
            const walkable = isPointWalkable(lx, ly, activeLayout, 8);
            const allowed = canBuildAt(lx, ly, activeLayout);
            const valid = walkable && allowed && !inDoorway;
            ghostRef.current.visible = true;
            if (ghostCompassRef.current) {
              ghostCompassRef.current.visible = false;
            }
            ghostAnchorRef.current = valid ? { x: hit.x, z: hit.z } : null;
            ghostRef.current.position.set(hit.x, 0, hit.z);
            ghostRef.current.rotation.y = ghostRotationRef.current;
            setGhostTint(ghostRef.current, valid);
          }
        }
        return;
      }
      if (!dragging || !dragStartWorld) return;
      const curr = screenToGround(e.clientX, e.clientY);
      if (!curr) return;
      const dx = dragStartWorld.x - curr.x;
      const dz = dragStartWorld.z - curr.z;
      if (Math.hypot(dx, dz) > 0.08) {
        dragMoved = true;
        cameraFollowSelfRef.current = false;
        cameraTargetRef.current.x += dx;
        cameraTargetRef.current.z += dz;
        const maxX = propsRef.current.layout.width * WORLD_SCALE + 14;
        const maxZ = propsRef.current.layout.height * WORLD_SCALE + 14;
        cameraTargetRef.current.x = Math.max(-14, Math.min(maxX, cameraTargetRef.current.x));
        cameraTargetRef.current.z = Math.max(-14, Math.min(maxZ, cameraTargetRef.current.z));
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      dragStartWorld = null;
      if (renderer.domElement.hasPointerCapture(e.pointerId)) {
        renderer.domElement.releasePointerCapture(e.pointerId);
      }
    };

    const onDoubleClick = (e: MouseEvent) => {
      if (dragMoved || propsRef.current.buildMode) return;
      const hit = screenToGround(e.clientX, e.clientY);
      if (!hit || !localPosRef.current) return;
      const activeLayout =
        (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
          ? frozenLayoutRef.current
          : propsRef.current.layout;
      const lx = toLayoutX(hit.x);
      const ly = toLayoutY(hit.z);
      if (!isPointWalkable(lx, ly, activeLayout, 10)) return;
      const prevX = toWorldX(localPosRef.current.x);
      const prevZ = toWorldZ(localPosRef.current.y);
      const resolved = resolveCircleCollisions(
        lx,
        ly,
        PLAYER_COLLISION_RADIUS,
        collidersRef.current,
      );
      const finalPos = clampToWalkableOffice(resolved.x, resolved.y, activeLayout, 8);

      const wasSitting = Boolean(localPosRef.current.sittingOnId);
      spawnTeleportFx(prevX, prevZ, 0xa78bfa);
      localPosRef.current.x = finalPos.x;
      localPosRef.current.y = finalPos.y;
      localPosRef.current.vx = 0;
      localPosRef.current.vy = 0;
      localPosRef.current.sittingOnId = null;
      localPosRef.current.seatRotation = null;
      propsRef.current.soundEngine.unlock();
      if (wasSitting) {
        propsRef.current.soundEngine.playStandSound();
      }
      propsRef.current.soundEngine.playTeleportSound();
      spawnTeleportFx(toWorldX(finalPos.x), toWorldZ(finalPos.y), 0x38bdf8);

      cameraFollowSelfRef.current = true;
      propsRef.current.onMoveSelf(
        Math.round(finalPos.x),
        Math.round(finalPos.y),
        localPosRef.current.facing,
      );
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (propsRef.current.buildMode && propsRef.current.buildTool !== "delete" && !e.ctrlKey) {
        const step = Math.PI / 12;
        ghostRotationRef.current += (e.deltaY > 0 ? 1 : -1) * step;
        if (ghostRef.current) {
          ghostRef.current.rotation.y = ghostRotationRef.current;
          const activeLayout =
            (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) &&
            frozenLayoutRef.current
              ? frozenLayoutRef.current
              : propsRef.current.layout;
          const glx = toLayoutX(ghostRef.current.position.x);
          const gly = toLayoutY(ghostRef.current.position.z);
          const valid =
            isPointWalkable(glx, gly, activeLayout, 8) &&
            canBuildAt(glx, gly, activeLayout) &&
            !isFurnitureInDoorway(
              glx,
              gly,
              propsRef.current.buildTool,
              ghostRotationRef.current,
              activeLayout,
            );
          ghostRef.current.traverse((obj) => {
            if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
              obj.material.color.setHex(valid ? 0x38bdf8 : 0xef4444);
            }
          });
        }
        return;
      }
      zoomRef.current = Math.max(0.55, Math.min(2.4, zoomRef.current + e.deltaY * 0.001));
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("dblclick", onDoubleClick);
    renderer.domElement.addEventListener("contextmenu", onContextMenu);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    let viewW = Math.max(1, container.clientWidth);
    let viewH = Math.max(1, container.clientHeight);
    let lastAppliedSidebarW = -1;
    const syncCameraViewport = () => {
      const sbW = Math.max(0, Math.min(viewW * 0.72, propsRef.current.sidebarWidth ?? 0));
      lastAppliedSidebarW = sbW;
      camera.aspect = viewW / viewH;
      if (sbW > 0) {
        camera.setViewOffset(viewW, viewH, Math.round(sbW / 2), 0, viewW, viewH);
      } else {
        camera.clearViewOffset();
      }
      camera.updateProjectionMatrix();
    };
    syncCameraViewport();
    const resizeObserver = new ResizeObserver(() => {
      viewW = Math.max(1, container.clientWidth);
      viewH = Math.max(1, container.clientHeight);
      syncCameraViewport();
      renderer.setSize(viewW, viewH);
      atmosphere.resize(viewW, viewH);
    });
    resizeObserver.observe(container);

    const projVec = new THREE.Vector3();
    const projectLabel = (el: HTMLDivElement, wx: number, wy: number, wz: number) => {
      projVec.set(wx, wy, wz).project(camera);
      let state = labelStateMapRef.current.get(el);
      if (!state) {
        state = { visible: true, x: -9999, y: -9999 };
        labelStateMapRef.current.set(el, state);
      }
      const inView =
        projVec.z <= 1 &&
        projVec.x >= -1.12 &&
        projVec.x <= 1.12 &&
        projVec.y >= -1.12 &&
        projVec.y <= 1.12;
      if (!inView) {
        if (state.visible) {
          state.visible = false;
          el.style.display = "none";
        }
        return;
      }
      if (!state.visible) {
        state.visible = true;
        el.style.display = "";
      }
      const sx = Math.round((projVec.x * 0.5 + 0.5) * viewW);
      const sy = Math.round((-projVec.y * 0.5 + 0.5) * viewH);
      if (Math.abs(sx - state.x) >= 1 || Math.abs(sy - state.y) >= 1) {
        state.x = sx;
        state.y = sy;
        el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
      }
    };

    const listeningAgents = new Map<string, { x: number; z: number }>();
    const listeningPlayers = new Map<string, { x: number; z: number }>();
    const speakerTargets = new Map<string, { x: number; z: number }>();

    const skyDay = new THREE.Color(0x3b5870);
    const skyRain = new THREE.Color(0x202d3a);
    const skyDusk = new THREE.Color(0x1d2842);
    const skyNight = new THREE.Color(0x09101f);
    const sunDay = new THREE.Color(0xfff7e8);
    const sunRain = new THREE.Color(0xc2d2e4);
    const sunDusk = new THREE.Color(0xffd09c);
    const sunMoon = new THREE.Color(0x99bef0);
    const hemiSkyDay = new THREE.Color(0xeef5ff);
    const hemiSkyRain = new THREE.Color(0x8ea3b8);
    const hemiSkyNight = new THREE.Color(0x1a2c4e);
    const hemiGroundDay = new THREE.Color(0x334031);
    const hemiGroundNight = new THREE.Color(0x080f1c);
    const tmpColor = new THREE.Color();

    let frameId = 0;
    let prevTime = performance.now();
    let lastShadowX = Number.NaN;
    let lastShadowZ = Number.NaN;
    let lastShadowAz = Number.NaN;
    let lastShadowEl = Number.NaN;
    let lastShadowUpdateAt = 0;

    const rainSlotHash = (slot: number, seed: number): number => {
      let x = (slot ^ Math.imul(seed | 0, 0x9e3779b1) ^ 0x45d9f3b) >>> 0;
      x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
      x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
      return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
    };
    const isSlotRainy = (slot: number, seed: number): boolean =>
      rainSlotHash(slot, seed) < 0.28 &&
      !(rainSlotHash(slot - 1, seed) < 0.28 && rainSlotHash(slot - 2, seed) < 0.28);

    const animate = (now: number) => {
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;
      const t = now * 0.001;

      const wantedSidebarW = Math.max(0, Math.min(viewW * 0.72, propsRef.current.sidebarWidth ?? 0));
      if (Math.abs(wantedSidebarW - lastAppliedSidebarW) >= 1) {
        syncCameraViewport();
      }

      const epochSec = (Date.now() + (propsRef.current.serverClockOffsetMs ?? 0)) * 0.001;
      const wSeed = propsRef.current.weatherSeed ?? 1;
      const mode = propsRef.current.atmosphereMode ?? "auto";
      const rainMode = propsRef.current.rainMode ?? "auto";
      const cyclePhase = ((epochSec % 240) / 240) * Math.PI * 2;
      let targetDay = 0.5 + 0.5 * Math.cos(cyclePhase);
      const duskNorm = Math.max(0, 1 - Math.abs(targetDay - 0.48) / 0.26);
      let targetDusk = duskNorm * duskNorm * (3 - 2 * duskNorm);
      const cloudWave = Math.sin(epochSec / 55 + (wSeed % 31)) * 0.5 + 0.5;
      let targetCloud = 0.2 + cloudWave * 0.48;

      if (mode === "day") {
        targetDay = 1;
        targetDusk = 0;
        targetCloud = 0.34;
      } else if (mode === "dusk") {
        targetDay = 0.46;
        targetDusk = 1;
        targetCloud = 0.42;
      } else if (mode === "night") {
        targetDay = 0;
        targetDusk = 0;
        targetCloud = 0.15;
      }

      const slotSec = 60;
      const slotIdx = Math.floor(epochSec / slotSec);
      const slotElapsed = epochSec - slotIdx * slotSec;
      const curRain = isSlotRainy(slotIdx, wSeed);
      const prevRain = isSlotRainy(slotIdx - 1, wSeed);
      const nextRain = isSlotRainy(slotIdx + 1, wSeed);
      let autoRain = 0;
      if (curRain) {
        const fadeIn = prevRain ? 1 : Math.min(1, slotElapsed / 6);
        const fadeOut = nextRain ? 1 : Math.min(1, (slotSec - slotElapsed) / 6);
        const intensity = 0.72 + rainSlotHash(slotIdx + 7919, wSeed) * 0.28;
        autoRain = Math.min(fadeIn, fadeOut) * intensity;
      }

      const targetRain =
        rainMode === "on"
          ? 1
          : rainMode === "off"
            ? 0
            : autoRain;
      if (targetRain > 0) {
        targetCloud = Math.max(targetCloud, 0.72 + targetRain * 0.2);
      }

      const blend = Math.min(1, dt * 0.9);
      const atmo = smoothAtmoRef.current;
      atmo.day += (targetDay - atmo.day) * blend;
      atmo.dusk += (targetDusk - atmo.dusk) * blend;
      atmo.rain += (targetRain - atmo.rain) * blend;
      atmo.cloud += (targetCloud - atmo.cloud) * blend;

      const dayFactor = atmo.day;
      const nightFactor = 1 - dayFactor;
      const duskFactor = atmo.dusk;
      const rainFactor = atmo.rain;
      const cloudFactor = atmo.cloud;

      tmpColor
        .copy(skyNight)
        .lerp(skyDay, dayFactor)
        .lerp(skyDusk, duskFactor * 0.65)
        .lerp(skyRain, rainFactor * (0.18 + 0.54 * dayFactor));
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(tmpColor);
      }
      fog.color.copy(tmpColor);
      fog.near = 72 - rainFactor * 26;
      fog.far = 185 - rainFactor * 55;

      sun.color
        .copy(sunMoon)
        .lerp(sunDay, dayFactor)
        .lerp(sunDusk, duskFactor * 0.82)
        .lerp(sunRain, rainFactor * (0.2 + 0.38 * dayFactor));
      const moonStrength = nightFactor * nightFactor * 0.72;
      const sunBase = 2.95 * Math.pow(dayFactor, 0.85) * (1 - rainFactor * 0.62) + duskFactor * 0.55;
      sun.intensity = Math.max(moonStrength, sunBase);

      hemi.color
        .copy(hemiSkyNight)
        .lerp(hemiSkyDay, dayFactor)
        .lerp(hemiSkyRain, rainFactor * (0.15 + 0.37 * dayFactor));
      hemi.groundColor.copy(hemiGroundNight).lerp(hemiGroundDay, dayFactor);
      hemi.intensity = 0.12 + dayFactor * 0.38 * (1 - rainFactor * 0.18);
      rim.intensity = 0.18 + dayFactor * 0.24 + duskFactor * 0.18 + nightFactor * 0.22;
      scene.environmentIntensity = 0.16 + dayFactor * 0.44 * (1 - rainFactor * 0.18) + duskFactor * 0.08;

      const camXForSun = cameraTargetRef.current.x;
      const camZForSun = cameraTargetRef.current.z;
      const targetSunAz =
        mode === "dusk"
          ? 0.55
          : mode === "night"
            ? 2.42
            : mode === "day"
              ? -0.82
              : cyclePhase - 0.82;
      const targetSunEl =
        mode === "dusk"
          ? 12
          : mode === "night"
            ? 20
            : mode === "day"
              ? 24
              : 11 + dayFactor * 14 + nightFactor * 8;
      const sunBlend = Math.min(1, dt * 1.15);
      const sSun = smoothSunRef.current;
      sSun.az = lerpAngle(sSun.az, targetSunAz, sunBlend);
      sSun.el += (targetSunEl - sSun.el) * sunBlend;

      const orbitR = 36;
      const sunOX = Math.cos(sSun.az) * orbitR;
      const sunOZ = Math.sin(sSun.az) * orbitR;
      const texel = (SHADOW_BOUND * 2) / 2048;
      const snappedX = Math.round(camXForSun / texel) * texel;
      const snappedZ = Math.round(camZForSun / texel) * texel;
      sun.position.set(snappedX + sunOX, sSun.el, snappedZ + sunOZ);
      sun.target.position.set(snappedX, 0, snappedZ);
      sun.target.updateMatrixWorld();

      let azDiff = Math.abs(sSun.az - lastShadowAz);
      if (azDiff > Math.PI) azDiff = Math.PI * 2 - azDiff;
      const shadowTargetMoved =
        !Number.isFinite(lastShadowX) ||
        Math.hypot(snappedX - lastShadowX, snappedZ - lastShadowZ) > 0.04;
      const sunAngleChanged =
        !Number.isFinite(lastShadowAz) ||
        azDiff > 0.002 ||
        Math.abs(sSun.el - lastShadowEl) > 0.02;
      if (shadowTargetMoved || sunAngleChanged || now - lastShadowUpdateAt >= 50) {
        renderer.shadowMap.needsUpdate = true;
        lastShadowX = snappedX;
        lastShadowZ = snappedZ;
        lastShadowAz = sSun.az;
        lastShadowEl = sSun.el;
        lastShadowUpdateAt = now;
      }

      atmosphere.apply({
        dayFactor,
        nightFactor,
        duskFactor,
        rainFactor,
      });

      const activeRainLayout =
        (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
          ? frozenLayoutRef.current
          : propsRef.current.layout;

      if (rainFactor > 0.02) {
        rainLines.visible = true;
        rainMat.opacity = Math.min(0.22, rainFactor * 0.22);
        const pad = 0.35;
        const indoorBoxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [
          {
            minX: toWorldX(activeRainLayout.hallwayRect.x) - pad,
            maxX: toWorldX(activeRainLayout.hallwayRect.x + activeRainLayout.hallwayRect.w) + pad,
            minZ: toWorldZ(activeRainLayout.hallwayRect.y) - pad,
            maxZ: toWorldZ(activeRainLayout.hallwayRect.y + activeRainLayout.hallwayRect.h) + pad,
          },
        ];
        for (const room of activeRainLayout.rooms) {
          indoorBoxes.push({
            minX: toWorldX(room.rect.x) - pad,
            maxX: toWorldX(room.rect.x + room.rect.w) + pad,
            minZ: toWorldZ(room.rect.y) - pad,
            maxZ: toWorldZ(room.rect.y + room.rect.h) + pad,
          });
        }
        const fallSpeed = 22 * dt;
        const windX = -3.0 * dt;
        const windZ = 1.2 * dt;
        for (let i = 0; i < rainCount; i += 1) {
          let rx = rainOffsets[i * 3]! + windX;
          let ry = rainOffsets[i * 3 + 1]! - fallSpeed;
          let rz = rainOffsets[i * 3 + 2]! + windZ;
          if (ry < 0) {
            ry += 16;
            rx = (Math.random() - 0.5) * 44;
            rz = (Math.random() - 0.5) * 44;
          }
          rainOffsets[i * 3] = rx;
          rainOffsets[i * 3 + 1] = ry;
          rainOffsets[i * 3 + 2] = rz;
          const wx = camXForSun + rx;
          const wz = camZForSun + rz;
          let insideOffice = false;
          for (let b = 0; b < indoorBoxes.length; b += 1) {
            const box = indoorBoxes[b]!;
            if (wx >= box.minX && wx <= box.maxX && wz >= box.minZ && wz <= box.maxZ) {
              insideOffice = true;
              break;
            }
          }
          const base = i * 6;
          if (insideOffice) {
            rainPositions[base] = 0;
            rainPositions[base + 1] = -100;
            rainPositions[base + 2] = 0;
            rainPositions[base + 3] = 0;
            rainPositions[base + 4] = -100;
            rainPositions[base + 5] = 0;
          } else {
            rainPositions[base] = wx;
            rainPositions[base + 1] = ry;
            rainPositions[base + 2] = wz;
            rainPositions[base + 3] = wx + 0.08;
            rainPositions[base + 4] = ry + 0.68;
            rainPositions[base + 5] = wz - 0.04;
          }
        }
        rainPosAttr.needsUpdate = true;
      } else if (rainLines.visible) {
        rainLines.visible = false;
      }

      const {
        layout,
        avatarStore,
        soundEngine,
        selfId,
        activeZoneId,
        isSelfTyping,
        isSelfTalking,
        onMoveSelf,
        onEnterConnectTile,
        furniture,
      } = propsRef.current;

      const pos = localPosRef.current;
      let selfMoving = false;
      if (pos && selfId && !pos.sittingOnId) {
        let dx = 0;
        let dy = 0;
        const keys = keysRef.current;
        if (keys.has("KeyW") || keys.has("ArrowUp")) dy -= 1;
        if (keys.has("KeyS") || keys.has("ArrowDown")) dy += 1;
        if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
        if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;

        const selfAv = avatarStore.get(selfId);
        const maxSpeed = selfAv?.heldDrink ? 390 : 340;
        let targetVx = 0;
        let targetVy = 0;
        if (dx !== 0 || dy !== 0) {
          const camDirX = dx * 0.8 + dy * 0.6;
          const camDirY = dy * 0.8 - dx * 0.6;
          const len = Math.hypot(camDirX, camDirY);
          targetVx = (camDirX / len) * maxSpeed;
          targetVy = (camDirY / len) * maxSpeed;
        }

        const accel = Math.min(1, dt * 14);
        pos.vx += (targetVx - pos.vx) * accel;
        pos.vy += (targetVy - pos.vy) * accel;

        const currentSpeed = Math.hypot(pos.vx, pos.vy);
        if (currentSpeed > 6) {
          const moveLayout =
            (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
              ? frozenLayoutRef.current
              : layout;
          const inside = clampToWalkableOffice(
            pos.x + pos.vx * dt,
            pos.y + pos.vy * dt,
            moveLayout,
            8,
          );
          const resolved = resolveCircleCollisions(
            inside.x,
            inside.y,
            PLAYER_COLLISION_RADIUS,
            collidersRef.current,
          );
          const finalPos = clampToWalkableOffice(resolved.x, resolved.y, moveLayout, 8);
          pos.x = finalPos.x;
          pos.y = finalPos.y;
          pos.angle = Math.atan2(pos.vx, pos.vy);
          if (Math.abs(pos.vx) >= Math.abs(pos.vy)) {
            pos.facing = pos.vx > 0 ? "right" : "left";
          } else {
            pos.facing = pos.vy > 0 ? "down" : "up";
          }
          selfMoving = true;

          const stepSign = Math.sin(t * 14) >= 0 ? 1 : -1;
          if (stepSign !== lastStepSignRef.current) {
            lastStepSignRef.current = stepSign;
            const inHall =
              pos.x >= layout.hallwayRect.x &&
              pos.x <= layout.hallwayRect.x + layout.hallwayRect.w &&
              pos.y >= layout.hallwayRect.y &&
              pos.y <= layout.hallwayRect.y + layout.hallwayRect.h;
            soundEngine.playFootstep(inHall ? "stone" : "wood");
          }

          if (now - lastBroadcastRef.current >= 55) {
            lastBroadcastRef.current = now;
            onMoveSelf(Math.round(pos.x), Math.round(pos.y), pos.facing);
          }

          const d = moveLayout.newRoomDoor.rect;
          const insideDoor =
            pos.x >= d.x && pos.x <= d.x + d.w && pos.y >= d.y && pos.y <= d.y + d.h;
          if (insideDoor && !doorTriggeredRef.current) {
            doorTriggeredRef.current = true;
            onEnterConnectTile();
          } else if (!insideDoor) {
            doorTriggeredRef.current = false;
          }
        } else {
          pos.vx = 0;
          pos.vy = 0;
        }
      }

      const selfSitting = Boolean(pos?.sittingOnId);
      const selfSmoking = smokingLocalRef.current.active;
      const targetZoomMult =
        selfSitting && selfSmoking
          ? 0.64
          : selfSitting
            ? 0.72
            : selfSmoking
              ? 0.76
              : 1.0;
      zoomMultRef.current += (targetZoomMult - zoomMultRef.current) * Math.min(1, dt * 4.2);

      if (pos && cameraFollowSelfRef.current) {
        const targetWX = toWorldX(pos.x);
        const targetWZ = toWorldZ(pos.y);
        cameraTargetRef.current.x += (targetWX - cameraTargetRef.current.x) * Math.min(1, dt * 8);
        cameraTargetRef.current.z += (targetWZ - cameraTargetRef.current.z) * Math.min(1, dt * 8);
      }

      const zScale = zoomRef.current * zoomMultRef.current;
      camera.position.set(
        cameraTargetRef.current.x + 12.2 * zScale,
        15.8 * zScale,
        cameraTargetRef.current.z + 14.8 * zScale,
      );
      camera.lookAt(cameraTargetRef.current);
      camera.updateMatrixWorld();

      const world = worldRef.current;
      const avatarsList = Array.from(avatarStore.values());
      listeningAgents.clear();
      listeningPlayers.clear();
      speakerTargets.clear();

      const shouldUpdateAudio = now - lastAudioUpdateRef.current >= 100;
      if (shouldUpdateAudio) {
        lastAudioUpdateRef.current = now;
      }

      if (world) {
        world.setWeather(nightFactor, rainFactor, cloudFactor, t);
        exteriorRef.current?.setWeather(nightFactor, rainFactor, cloudFactor, t);
        const clampedNight = Math.max(0, Math.min(1, nightFactor));
        const warmBoost = Math.max(clampedNight, rainFactor * 0.45);
        if (hallLightRef.current) {
          hallLightRef.current.intensity = warmBoost * warmBoost * 2.4;
        }
        const roomInt = warmBoost * warmBoost * 3.2;
        const pool = roomLightPoolRef.current;
        for (let i = 0; i < pool.length; i += 1) {
          const spec = world.roomLightSpecs[i];
          pool[i]!.intensity = spec && !spec.offline ? roomInt : 0;
        }
        const selfWX = pos ? toWorldX(pos.x) : cameraTargetRef.current.x;
        const selfWZ = pos ? toWorldZ(pos.y) : cameraTargetRef.current.z;
        const closestCarDist = exteriorRef.current
          ? exteriorRef.current.updateCars(dt, selfWX, selfWZ)
          : Infinity;
        if (shouldUpdateAudio) {
          let bMinX = toWorldX(layout.hallwayRect.x);
          let bMaxX = toWorldX(layout.hallwayRect.x + layout.hallwayRect.w);
          let bMinZ = toWorldZ(layout.hallwayRect.y);
          let bMaxZ = toWorldZ(layout.hallwayRect.y + layout.hallwayRect.h);
          for (const room of layout.rooms) {
            const rx0 = toWorldX(room.rect.x);
            const rx1 = toWorldX(room.rect.x + room.rect.w);
            const rz0 = toWorldZ(room.rect.y);
            const rz1 = toWorldZ(room.rect.y + room.rect.h);
            if (rx0 < bMinX) bMinX = rx0;
            if (rx1 > bMaxX) bMaxX = rx1;
            if (rz0 < bMinZ) bMinZ = rz0;
            if (rz1 > bMaxZ) bMaxZ = rz1;
          }
          const distToOuterEdge = Math.min(
            Math.max(0, selfWX - bMinX),
            Math.max(0, bMaxX - selfWX),
            Math.max(0, selfWZ - bMinZ),
            Math.max(0, bMaxZ - selfWZ),
          );
          soundEngine.updateRain(rainFactor);
          soundEngine.updateTraffic(closestCarDist, distToOuterEdge);
          soundEngine.updateNature(dayFactor, rainFactor, distToOuterEdge);
        }

        for (const speaker of avatarsList) {
          const isSelf = speaker.id === selfId;
          const speakingNow = isSelf ? isSelfTyping || isSelfTalking : Boolean(speaker.typing);
          if (!speakingNow) continue;
          const sx = isSelf && pos ? toWorldX(pos.x) : toWorldX(speaker.x);
          const sz = isSelf && pos ? toWorldZ(pos.y) : toWorldZ(speaker.y);
          const spZone = isSelf ? activeZoneId : speaker.activeZoneId;

          const agentTarget = spZone
            ? world.agentRigs.find((r) => r.zoneId === spZone) ?? null
            : null;
          let nearestOther: { id: string; x: number; z: number; dist: number } | null = null;
          for (const other of avatarsList) {
            if (other.id === speaker.id) continue;
            const ox = other.id === selfId && pos ? toWorldX(pos.x) : toWorldX(other.x);
            const oz = other.id === selfId && pos ? toWorldZ(pos.y) : toWorldZ(other.y);
            const d = Math.hypot(ox - sx, oz - sz);
            if (d < 5.5 && (!nearestOther || d < nearestOther.dist)) {
              nearestOther = { id: other.id, x: ox, z: oz, dist: d };
            }
          }

          if (agentTarget && (!nearestOther || nearestOther.dist > 2.2)) {
            speakerTargets.set(speaker.id, { x: agentTarget.worldX, z: agentTarget.worldZ });
            listeningAgents.set(agentTarget.zoneId, { x: sx, z: sz });
          } else if (nearestOther) {
            speakerTargets.set(speaker.id, { x: nearestOther.x, z: nearestOther.z });
            listeningPlayers.set(nearestOther.id, { x: sx, z: sz });
          }
        }

        world.newRoomSpinner.rotation.y = t * 1.5;
        world.newRoomSpinner.position.y = 1.45 + Math.sin(t * 2.8) * 0.14;

        for (const [zid, hl] of world.zoneHighlights) {
          const isActive = zid === activeZoneId;
          if (isActive) {
            hl.floor.opacity = 0.22 + Math.sin(t * 4.2) * 0.05;
            hl.border.opacity = 0.86 + Math.sin(t * 5.2) * 0.14;
            if (hl.trim) hl.trim.emissiveIntensity = 1.65 + Math.sin(t * 5.2) * 0.35;
            hl.deskAccent.emissiveIntensity = 1.45 + Math.sin(t * 5.2) * 0.3;
          } else {
            hl.floor.opacity = 0.065;
            hl.border.opacity = 0.28;
            if (hl.trim) hl.trim.emissiveIntensity = 0.55;
            hl.deskAccent.emissiveIntensity = 0.62;
          }
        }

        let closestWorkingAgentDist = Infinity;
        let workingAgentsNearby = 0;
        const camX = cameraTargetRef.current.x;
        const camZ = cameraTargetRef.current.z;
        for (const rig of world.agentRigs) {
          if (rig.offline) {
            continue;
          }
          const isWorking =
            rig.status === "running" || rig.status === "starting" || rig.status === "preparing";
          const isFailed = rig.status === "failed";
          const isWaiting = rig.status === "waiting" || rig.status === "queued";
          const isChill = !isWorking && !isFailed && !isWaiting;
          const speakerPos = listeningAgents.get(rig.zoneId) ?? null;

          if (isWorking && !speakerPos) {
            const dist = Math.hypot(rig.worldX - selfWX, rig.worldZ - selfWZ);
            if (dist < closestWorkingAgentDist) closestWorkingAgentDist = dist;
            if (dist < 15.5) workingAgentsNearby += 1;
          }

          if (!speakerPos && (Math.abs(rig.worldX - camX) > 34 || Math.abs(rig.worldZ - camZ) > 34)) {
            continue;
          }

          const phase = rig.worldX * 0.7 + rig.worldZ * 0.5;
          const targetScoot = isChill && !speakerPos ? 0.34 * rig.scootDir : 0;
          rig.currentScootZ += (targetScoot - rig.currentScootZ) * Math.min(1, dt * 4.5);

          const targetLift = speakerPos ? 0.34 : 0;
          rig.currentLiftY += (targetLift - rig.currentLiftY) * Math.min(1, dt * 6);

          let targetYaw = rig.baseRotY;
          if (speakerPos) {
            targetYaw = Math.atan2(speakerPos.x - rig.worldX, speakerPos.z - rig.worldZ);
          } else if (isChill) {
            targetYaw = rig.baseRotY + Math.sin(t * 1.35 + phase) * 0.54;
          } else if (isFailed) {
            targetYaw = rig.baseRotY + Math.sin(t * 28) * 0.24;
          }
          rig.currentRotY = lerpAngle(rig.currentRotY, targetYaw, Math.min(1, dt * 7.5));
          rig.root.rotation.y = rig.currentRotY;

          const baseZ = rig.baseSeatZ + rig.currentScootZ;
          rig.root.position.z = baseZ;
          if (rig.chair) {
            rig.chair.position.z = rig.baseChairZ + rig.currentScootZ;
            rig.chair.rotation.y =
              isChill && !speakerPos
                ? rig.baseRotY + Math.sin(t * 1.35 + phase) * 0.54
                : rig.baseRotY;
          }

          if (rig.brandEmblem) {
            rig.brandEmblem.rotation.y = t * (isWorking ? 5.4 : isFailed ? 7.5 : 0.9);
          }

          if (speakerPos) {
            rig.root.position.y = rig.baseY + rig.currentLiftY + Math.sin(t * 5.2) * 0.035;
            rig.root.rotation.x = 0;
            if (rig.head) {
              rig.head.rotation.x = Math.sin(t * 6.5) * 0.1;
              rig.head.rotation.z = Math.sin(t * 3.2) * 0.07;
            }
            if (rig.leftArm) {
              rig.leftArm.rotation.x = -0.35 + Math.sin(t * 4) * 0.1;
              rig.leftArm.rotation.z = 0;
            }
            if (rig.rightArm) {
              rig.rightArm.rotation.x = -0.35 - Math.sin(t * 4) * 0.1;
              rig.rightArm.rotation.z = 0;
            }
          } else if (isFailed) {
            rig.root.position.y = rig.baseY + 0.14 + Math.abs(Math.sin(t * 22)) * 0.09;
            rig.root.rotation.x = -0.14;
            if (rig.head) {
              rig.head.rotation.z = Math.sin(t * 24) * 0.22;
              rig.head.rotation.x = -0.18 + Math.sin(t * 18) * 0.12;
            }
            if (rig.leftArm) rig.leftArm.rotation.x = -2.35 + Math.sin(t * 26) * 0.55;
            if (rig.rightArm) rig.rightArm.rotation.x = -2.35 - Math.sin(t * 26) * 0.55;
            for (const mat of rig.monitorMaterials) {
              mat.emissive.setHex(0xff4444);
              mat.emissiveIntensity = 0.65 + Math.abs(Math.sin(t * 16)) * 0.75;
            }
            if (now - rig.lastErrorSmokeAt > 240) {
              rig.lastErrorSmokeAt = now;
              spawnErrorSmoke(rig.deskWorldX, rig.deskWorldZ);
              const dist = Math.hypot(rig.deskWorldX - selfWX, rig.deskWorldZ - selfWZ);
              if (dist < 14.5 && now - lastErrorSoundRef.current > 550 + Math.random() * 400) {
                lastErrorSoundRef.current = now;
                const vol = Math.min(0.95, 0.2 + Math.pow(1 - dist / 14.5, 1.3) * 0.75);
                soundEngine.playErrorSparkSound(vol);
              }
            }
          } else if (isWorking) {
            const phase = rig.worldX * 0.7 + rig.worldZ * 0.5;
            const wt = t + phase;
            rig.root.position.y = rig.baseY + 0.06 + Math.abs(Math.sin(wt * 16)) * 0.095;
            rig.root.rotation.x = 0.16 + Math.sin(wt * 12) * 0.07;
            if (rig.leftArm) {
              rig.leftArm.rotation.x = -1.25 + Math.sin(wt * 34) * 0.62;
              rig.leftArm.rotation.z = Math.sin(wt * 17) * 0.24;
            }
            if (rig.rightArm) {
              rig.rightArm.rotation.x = -1.25 + Math.sin(wt * 34 + Math.PI) * 0.62;
              rig.rightArm.rotation.z = -Math.sin(wt * 17) * 0.24;
            }
            if (rig.head) {
              rig.head.rotation.y = Math.sin(wt * 8.5) * 0.34;
              rig.head.rotation.x = 0.14 + Math.sin(wt * 16) * 0.09;
              rig.head.rotation.z = Math.sin(wt * 9.2) * 0.11;
            }
            for (const mat of rig.monitorMaterials) {
              mat.emissiveIntensity = 1.05 + nightFactor * 1.55 + Math.sin(t * 18) * 0.24;
            }
            if (now - rig.lastErrorSmokeAt > 360) {
              rig.lastErrorSmokeAt = now;
              spawnWorkSpark(rig.deskWorldX, rig.deskWorldZ, rig.brand);
            }
          } else if (isChill) {
            for (const mat of rig.monitorMaterials) {
              mat.emissiveIntensity = 0.72 + nightFactor * 1.15;
            }
            rig.root.position.y = rig.baseY + Math.sin(t * 2.5 + phase) * 0.03;
            rig.root.rotation.x = -0.06;
            if (rig.leftArm) {
              rig.leftArm.rotation.x = -0.25 + Math.sin(t * 2.4 + phase) * 0.1;
              rig.leftArm.rotation.z = 0;
            }
            if (rig.rightArm) {
              rig.rightArm.rotation.x = -0.25 - Math.sin(t * 2.4 + phase) * 0.1;
              rig.rightArm.rotation.z = 0;
            }
            if (rig.head) {
              rig.head.rotation.y = Math.sin(t * 1.35 + phase) * 0.18;
              rig.head.rotation.x = -0.05;
              rig.head.rotation.z = Math.sin(t * 1.35 + phase) * 0.06;
            }
          } else if (isWaiting) {
            for (const mat of rig.monitorMaterials) {
              mat.emissiveIntensity = 0.8 + nightFactor * 1.2;
            }
            rig.root.position.y = rig.baseY + Math.sin(t * 2.2) * 0.025;
            rig.root.rotation.x = 0;
            if (rig.leftArm) {
              rig.leftArm.rotation.x = -0.45;
              rig.leftArm.rotation.z = 0;
            }
            if (rig.rightArm) {
              rig.rightArm.rotation.x = -0.45;
              rig.rightArm.rotation.z = 0;
            }
            if (rig.head) {
              rig.head.rotation.y = Math.sin(t * 1.8) * 0.25;
              rig.head.rotation.x = 0;
              rig.head.rotation.z = 0;
            }
          }
        }

        if (shouldUpdateAudio) {
          soundEngine.updateOfficeMurmur(workingAgentsNearby, closestWorkingAgentDist);
        }
        if (workingAgentsNearby > 0 && closestWorkingAgentDist < 15.5 && now >= nextAgentClickAtRef.current) {
          const falloff = Math.max(0, 1 - closestWorkingAgentDist / 15.5);
          const vol = Math.min(0.82, 0.16 + Math.pow(falloff, 1.35) * 0.66) * (0.85 + Math.random() * 0.3);
          const isBurstEnd = agentBurstLeftRef.current <= 1;
          if (isBurstEnd) {
            soundEngine.playKeyClick(vol, Math.random() < 0.6 ? "enter" : "space");
            agentBurstLeftRef.current = 3 + Math.floor(Math.random() * 7);
            const pauseScale = workingAgentsNearby > 2 ? 0.55 : workingAgentsNearby === 2 ? 0.75 : 1.0;
            nextAgentClickAtRef.current = now + (210 + Math.random() * 440) * pauseScale;
          } else {
            agentBurstLeftRef.current -= 1;
            soundEngine.playKeyClick(vol);
            const stepScale = workingAgentsNearby > 2 ? 0.72 : 1.0;
            nextAgentClickAtRef.current = now + (48 + Math.random() * 68) * stepScale;
          }
        }

        for (const anchor of world.labels) {
          const el = worldLabelElsRef.current.get(anchor.id);
          if (el) {
            projectLabel(el, anchor.x, anchor.y, anchor.z);
          }
        }
      }

      for (const avatar of avatarsList) {
        const rig = playerRigsRef.current.get(avatar.id);
        if (!rig) continue;
        const isSelf = avatar.id === selfId;
        const sittingId = isSelf && pos ? pos.sittingOnId : avatar.sittingOnId;
        const seatRot = isSelf && pos ? pos.seatRotation : avatar.seatRotation;
        const seatItem = sittingId ? furniture.find((f) => f.id === sittingId) ?? null : null;
        const shouting = isSelf ? isSelfTyping || isSelfTalking : Boolean(avatar.typing);
        const speakTarget = speakerTargets.get(avatar.id) ?? null;
        const listenerTarget = listeningPlayers.get(avatar.id) ?? null;

        if (isSelf && pos) {
          rig.root.position.x = toWorldX(pos.x);
          rig.root.position.z = toWorldZ(pos.y);
        } else {
          rig.root.position.x += (rig.targetX - rig.root.position.x) * Math.min(1, dt * 12);
          rig.root.position.z += (rig.targetZ - rig.root.position.z) * Math.min(1, dt * 12);
        }

        const mvx = rig.root.position.x - rig.lastX;
        const mvz = rig.root.position.z - rig.lastZ;
        const speedDist = Math.hypot(mvx, mvz);
        const moving = !sittingId && (isSelf ? selfMoving : speedDist > 0.012);
        rig.lastX = rig.root.position.x;
        rig.lastZ = rig.root.position.z;

        let desiredYaw = rig.currentYaw;
        if (speakTarget && !moving) {
          desiredYaw = Math.atan2(
            speakTarget.x - rig.root.position.x,
            speakTarget.z - rig.root.position.z,
          );
          if (isSelf && pos) pos.angle = desiredYaw;
        } else if (listenerTarget && !moving) {
          desiredYaw = Math.atan2(
            listenerTarget.x - rig.root.position.x,
            listenerTarget.z - rig.root.position.z,
          );
        } else if (sittingId && seatRot !== null) {
          desiredYaw = seatRot;
        } else if (isSelf && pos) {
          desiredYaw = pos.angle;
        } else if (speedDist > 0.01) {
          desiredYaw = Math.atan2(mvx, mvz);
        }

        rig.currentYaw = lerpAngle(rig.currentYaw, desiredYaw, Math.min(1, dt * 12));
        rig.bodyPivot.rotation.y = rig.currentYaw;

        const inhaling = isSelf ? smokingLocalRef.current.active : avatar.smoking;
        rig.cigarette.visible = inhaling;
        if (rig.mouth) {
          rig.mouth.visible = shouting && !inhaling;
        }

        const attentiveStand = Boolean(listenerTarget && seatItem && !moving);
        const seatOffset =
          seatItem && !attentiveStand ? getSeatHeight(seatItem.kind) - 0.76 : 0;

        if (shouting && !inhaling) {
          const pulse = Math.abs(Math.sin(t * 18));
          if (rig.mouth) {
            rig.mouth.scale.set(1.2 + pulse * 0.35, 0.55 + pulse * 1.15, 0.5);
          }
          rig.headPivot.rotation.x = -0.14 - pulse * 0.12;
          rig.headPivot.rotation.y = Math.sin(t * 9) * 0.14;
          if (now - rig.lastShoutAt > 250) {
            rig.lastShoutAt = now;
            spawnShoutWave(
              rig.root.position.x,
              1.38 + seatOffset,
              rig.root.position.z,
              rig.currentYaw,
              rig.color,
            );
          }
        } else if (listenerTarget && !moving) {
          rig.headPivot.rotation.x = Math.sin(t * 6.2) * 0.12;
          rig.headPivot.rotation.y = 0;
        } else {
          rig.headPivot.rotation.x *= 0.84;
          rig.headPivot.rotation.y *= 0.84;
        }

        const jointLerp = Math.min(1, dt * 14);
        const lerpJoint = (obj: THREE.Object3D | null, tx: number, ty: number, tz: number) => {
          if (!obj) return;
          obj.rotation.x += (tx - obj.rotation.x) * jointLerp;
          obj.rotation.y += (ty - obj.rotation.y) * jointLerp;
          obj.rotation.z += (tz - obj.rotation.z) * jointLerp;
        };

        const heldDrink = avatar.heldDrink ?? null;
        let isDrinking = false;
        if (isSelf) {
          const drinkKey = heldDrink ? `${heldDrink.kind}:${heldDrink.name}` : "";
          if (!heldDrink) {
            drinkingLocalRef.current.active = false;
            drinkingLocalRef.current.level = 0;
            drinkingLocalRef.current.drinkKey = "";
          } else {
            if (
              drinkingLocalRef.current.drinkKey !== drinkKey ||
              heldDrink.sipsLeft > drinkingLocalRef.current.level + 2
            ) {
              drinkingLocalRef.current.drinkKey = drinkKey;
              drinkingLocalRef.current.level = heldDrink.sipsLeft;
            }
            const wantsDrink =
              drinkingLocalRef.current.active || Boolean(propsRef.current.externalDrinking);
            if (wantsDrink && drinkingLocalRef.current.level > 0) {
              isDrinking = true;
              drinkingLocalRef.current.level = Math.max(
                0,
                drinkingLocalRef.current.level - dt * 34,
              );
              const rounded = Math.ceil(drinkingLocalRef.current.level);
              if (drinkingLocalRef.current.level <= 0) {
                drinkingLocalRef.current.active = false;
                isDrinking = false;
                propsRef.current.onDrinkState?.(false, 0);
              } else if (now - drinkingLocalRef.current.lastSyncAt >= 90) {
                drinkingLocalRef.current.lastSyncAt = now;
                propsRef.current.onDrinkState?.(true, rounded);
              }
            }
          }
        } else {
          isDrinking = Boolean(heldDrink && avatar.drinking);
        }

        let targetLeftArmX = 0;
        let targetLeftArmY = 0;
        let targetLeftArmZ = 0;
        let targetLeftElbowX = 0;
        let targetLeftElbowZ = 0;
        let targetRightArmX = 0;
        let targetRightArmY = 0;
        let targetRightArmZ = 0;
        let targetRightElbowX = 0;
        let targetRightElbowZ = 0;
        let targetLeftLegX = 0;
        let targetRightLegX = 0;
        let targetLeftKneeX = 0;
        let targetRightKneeX = 0;

        if (seatItem && !attentiveStand) {
          rig.bodyPivot.position.y = seatOffset;
          targetLeftLegX = -1.44;
          targetRightLegX = -1.44;
          targetLeftKneeX = 1.44;
          targetRightKneeX = 1.44;
          if (shouting && !inhaling) {
            targetLeftArmX = -1.25 + Math.sin(t * 16) * 0.35;
            targetRightArmX = -1.25 - Math.sin(t * 16) * 0.35;
            targetLeftElbowX = -0.55;
            targetRightElbowX = -0.55;
          } else {
            targetLeftArmX = -0.22;
            targetRightArmX = -0.22;
            targetLeftElbowX = -0.68;
            targetRightElbowX = -0.68;
          }
        } else if (moving) {
          const stride = Math.sin(t * 14) * 0.62;
          targetLeftLegX = stride;
          targetRightLegX = -stride;
          targetLeftKneeX = Math.max(0, stride * 0.72);
          targetRightKneeX = Math.max(0, -stride * 0.72);
          targetLeftArmX = -stride * 0.68;
          targetRightArmX = stride * 0.68;
          targetLeftElbowX = -0.24 - Math.max(0, -stride * 0.35);
          targetRightElbowX = -0.24 - Math.max(0, stride * 0.35);
          rig.bodyPivot.position.y = Math.abs(Math.sin(t * 14)) * 0.065;
        } else if (shouting && !inhaling) {
          targetLeftArmX = -1.35 + Math.sin(t * 17) * 0.38;
          targetRightArmX = -1.35 - Math.sin(t * 17) * 0.38;
          targetLeftElbowX = -0.62;
          targetRightElbowX = -0.62;
          rig.bodyPivot.position.y = Math.abs(Math.sin(t * 12)) * 0.05;
        } else {
          targetLeftElbowX = -0.14;
          targetRightElbowX = -0.14;
          rig.bodyPivot.position.y = (attentiveStand ? 0.14 : 0) + Math.sin(t * 2.2) * 0.016;
        }

        if (inhaling) {
          const charge = isSelf
            ? Math.min(1, (now - smokingLocalRef.current.startedAt) / 2000)
            : 0.7;
          targetRightArmX = -1.1;
          targetRightArmY = 0.1;
          targetRightArmZ = -0.2;
          targetRightElbowX = -2.05;
          targetRightElbowZ = -0.6;
          rig.bodyPivot.rotation.x = -0.03 - charge * 0.035;
          rig.headPivot.rotation.x = -0.06 - charge * 0.08;
          rig.emberMat.emissiveIntensity = 1.2 + charge * 1.6 + Math.sin(t * 22) * 0.2;
          rig.cigLight.intensity = 0.14 + charge * 0.28 + Math.sin(t * 22) * 0.04;
          if (Math.random() < 0.24 && particlesRef.current.length < 180) {
            const fwdX = Math.sin(rig.currentYaw);
            const fwdZ = Math.cos(rig.currentYaw);
            const rightX = Math.cos(rig.currentYaw);
            const rightZ = -Math.sin(rig.currentYaw);
            const baseScale = 0.13 + Math.random() * 0.06;
            const wispMat = new THREE.MeshBasicMaterial({
              color: 0xe2e8f0,
              transparent: true,
              opacity: 0.16,
              depthWrite: false,
            });
            const wisp = new THREE.Mesh(SHARED_SMOKE_GEO, wispMat);
            wisp.scale.setScalar(baseScale);
            wisp.position.set(
              rig.root.position.x + fwdX * 0.2 + rightX * 0.05 + (Math.random() - 0.5) * 0.02,
              1.44 + seatOffset + (Math.random() - 0.5) * 0.02,
              rig.root.position.z + fwdZ * 0.2 + rightZ * 0.05 + (Math.random() - 0.5) * 0.02,
            );
            scene.add(wisp);
            particlesRef.current.push({
              mesh: wisp,
              mat: wispMat,
              vx: fwdX * 0.08 + (Math.random() - 0.5) * 0.08,
              vy: 0.42 + Math.random() * 0.2,
              vz: fwdZ * 0.08 + (Math.random() - 0.5) * 0.08,
              grow: 1.25,
              spin: (Math.random() - 0.5) * 0.8,
              baseScale,
              windCurl: Math.random() * Math.PI * 2,
              age: 0,
              maxAge: 0.85 + Math.random() * 0.25,
              initialOpacity: 0.16,
            });
          }
        } else {
          rig.cigLight.intensity = 0;
          rig.bodyPivot.rotation.x = moving ? 0.08 : 0;
        }

        if (heldDrink) {
          rig.drinkGroup.visible = true;
          rig.drinkBodyMat.color.set(heldDrink.color);
          rig.drinkBodyMat.metalness = heldDrink.kind === "soda" ? 0.65 : 0.12;
          rig.drinkBodyMat.roughness = heldDrink.kind === "soda" ? 0.22 : 0.48;
          rig.drinkRim.visible = heldDrink.kind === "soda";
        } else {
          rig.drinkGroup.visible = false;
        }
        if (isDrinking && heldDrink && (!rig.wasDrinking || now - rig.lastSipSoundAt > 680)) {
          rig.lastSipSoundAt = now;
          soundEngine.playDrinkSip(heldDrink.kind);
          const fwdX = Math.sin(rig.currentYaw);
          const fwdZ = Math.cos(rig.currentYaw);
          const sipX = rig.root.position.x + fwdX * 0.16;
          const sipZ = rig.root.position.z + fwdZ * 0.16;
          const isCoffee = heldDrink.kind === "coffee";
          const sipColors = isCoffee
            ? [0xf8fafc, 0xd6d3d1]
            : [0xe0f2fe, 0xfef08a, 0x38bdf8];
          const sipCount = isCoffee ? 4 : 6;
          for (let si = 0; si < sipCount; si += 1) {
            if (particlesRef.current.length >= 220) break;
            const opacity = isCoffee ? 0.22 : 0.62;
            const mat = new THREE.MeshBasicMaterial({
              color: sipColors[si % sipColors.length]!,
              transparent: true,
              opacity,
              depthWrite: false,
            });
            const mesh = new THREE.Mesh(isCoffee ? SHARED_SMOKE_GEO : SHARED_SPARK_GEO, mat);
            const baseScale = isCoffee ? 0.08 + Math.random() * 0.04 : 0.07 + Math.random() * 0.03;
            mesh.scale.setScalar(baseScale);
            mesh.position.set(
              sipX + (Math.random() - 0.5) * 0.07,
              1.44 + seatOffset + (Math.random() - 0.5) * 0.04,
              sipZ + (Math.random() - 0.5) * 0.07,
            );
            scene.add(mesh);
            particlesRef.current.push({
              mesh,
              mat,
              vx: fwdX * 0.1 + (Math.random() - 0.5) * 0.22,
              vy: isCoffee ? 0.36 + Math.random() * 0.18 : 0.42 + Math.random() * 0.3,
              vz: fwdZ * 0.1 + (Math.random() - 0.5) * 0.22,
              grow: isCoffee ? 1.05 : -0.35,
              spin: isCoffee ? 0.4 : 4.2,
              baseScale,
              windCurl: isCoffee ? Math.random() * Math.PI * 2 : undefined,
              age: 0,
              maxAge: isCoffee ? 0.8 + Math.random() * 0.24 : 0.4 + Math.random() * 0.16,
              initialOpacity: opacity,
            });
          }
        }
        rig.wasDrinking = isDrinking;
        if (isDrinking) {
          targetLeftArmX = -1.1;
          targetLeftArmY = 0.05;
          targetLeftArmZ = 0.2;
          targetLeftElbowX = -2.0;
          targetLeftElbowZ = 0.55;
          rig.drinkGroup.rotation.set(2.15, 0, -0.25);
          if (!inhaling) {
            rig.headPivot.rotation.x = -0.14;
          }
        } else if (heldDrink && !shouting) {
          targetLeftArmX = -0.25;
          targetLeftArmY = 0;
          targetLeftArmZ = 0.05;
          targetLeftElbowX = -1.15;
          targetLeftElbowZ = 0;
          rig.drinkGroup.rotation.set(Math.PI / 2, 0, 0);
        } else {
          rig.drinkGroup.rotation.set(Math.PI / 2, 0, 0);
        }

        if (rig.leftLeg) rig.leftLeg.scale.y = 1;
        if (rig.rightLeg) rig.rightLeg.scale.y = 1;
        if (rig.leftArm) rig.leftArm.scale.y = 1;
        if (rig.rightArm) rig.rightArm.scale.y = 1;

        lerpJoint(rig.leftArm, targetLeftArmX, targetLeftArmY, targetLeftArmZ);
        lerpJoint(rig.leftElbow, targetLeftElbowX, 0, targetLeftElbowZ);
        lerpJoint(rig.rightArm, targetRightArmX, targetRightArmY, targetRightArmZ);
        lerpJoint(rig.rightElbow, targetRightElbowX, 0, targetRightElbowZ);
        lerpJoint(rig.leftLeg, targetLeftLegX, 0, 0);
        lerpJoint(rig.rightLeg, targetRightLegX, 0, 0);
        lerpJoint(rig.leftKnee, targetLeftKneeX, 0, 0);
        lerpJoint(rig.rightKnee, targetRightKneeX, 0, 0);

        if (rig.pttRing.visible || (isSelf && isSelfTalking)) {
          rig.pttRing.visible = true;
          rig.pttRing.scale.setScalar(1 + Math.sin(t * 10) * 0.16);
        } else {
          rig.pttRing.visible = false;
        }

        const labelEl = playerLabelElsRef.current.get(avatar.id);
        if (labelEl) {
          const labelY = 2.02 + seatOffset;
          projectLabel(labelEl, rig.root.position.x, labelY, rig.root.position.z);
        }
      }

      const aliveFx: ActiveFurnitureFx[] = [];
      const pulseByFurnitureId = new Map<string, number>();
      for (const fx of activeFxRef.current) {
        fx.age += dt;
        const item = furniture.find((f) => f.id === fx.furnitureId);
        const mesh = furnitureMeshesRef.current.get(fx.furnitureId);
        if (!item || !mesh || fx.age >= fx.duration) {
          if (mesh) {
            mesh.position.y = 0;
            mesh.rotation.z = 0;
          }
          fx.el.remove();
          continue;
        }

        const wx = toWorldX(item.x);
        const wz = toWorldZ(item.y);

        if (fx.kind === "slot_machine") {
          const lever = mesh.getObjectByName("LeverPivot");
          if (lever) {
            lever.rotation.x = fx.age < 0.42 ? Math.sin((fx.age / 0.42) * Math.PI) * 0.75 : 0;
          }
          const revealTimes = [0.72, 1.22, 1.72];
          for (let r = 0; r < 3; r += 1) {
            const reelObj = mesh.getObjectByName(`Reel_${r}`);
            if (fx.age < revealTimes[r]!) {
              if (reelObj) reelObj.rotation.x += dt * (18 - r * 2.5);
            } else if (fx.revealedReels <= r) {
              fx.revealedReels = r + 1;
              if (fx.reelEls[r]) {
                fx.reelEls[r]!.textContent = fx.reels[r] ?? "🍒";
              }
              soundEngine.playSlotTick(24 + r * 6);
            }
          }
          if (fx.age < 1.72 && fx.age >= fx.nextTickAt) {
            fx.nextTickAt = fx.age + 0.075;
            fx.tickStep += 1;
            for (let r = fx.revealedReels; r < 3; r += 1) {
              if (fx.reelEls[r]) {
                fx.reelEls[r]!.textContent =
                  SLOT_SYMBOLS[(fx.tickStep + r * 2) % SLOT_SYMBOLS.length]!;
              }
            }
            soundEngine.playSlotTick(fx.tickStep);
          }
          if (fx.age >= 1.72 && !fx.resultTriggered) {
            fx.resultTriggered = true;
            if (fx.labelEl) fx.labelEl.textContent = fx.label;
            if (fx.outcome === "jackpot") {
              fx.el.classList.add("is-jackpot");
              soundEngine.playSlotJackpot();
              spawnInteractionBurst(wx, 1.55, wz, 28, [0xfacc15, 0xfef08a, 0x38bdf8, 0xf472b6]);
            } else if (fx.outcome === "win") {
              fx.el.classList.add("is-win");
              soundEngine.playSlotWin();
              spawnInteractionBurst(wx, 1.5, wz, 14, [0x34d399, 0xfde047]);
            } else {
              soundEngine.playSlotLose();
            }
          }
          if (fx.resultTriggered && (fx.outcome === "jackpot" || fx.outcome === "win")) {
            pulseByFurnitureId.set(
              fx.furnitureId,
              (fx.outcome === "jackpot" ? 3.2 : 1.8) * Math.abs(Math.sin(t * 16)),
            );
          } else {
            pulseByFurnitureId.set(fx.furnitureId, 1.1 * Math.abs(Math.sin(t * 12)));
          }
          projectLabel(fx.el, wx, 2.35, wz);
        } else {
          if (fx.kind === "plant") {
            mesh.rotation.z = Math.sin(fx.age * 16) * 0.08 * (1 - fx.age / fx.duration);
          } else if (fx.kind === "coffee_table" || fx.kind === "meeting_table") {
            mesh.position.y = fx.age < 0.25 ? Math.sin(fx.age * 42) * 0.03 : 0;
          } else if (fx.kind === "espresso_bar" && fx.age < 1.1 && fx.age - fx.lastSteamAt > 0.16) {
            fx.lastSteamAt = fx.age;
            spawnInteractionBurst(wx, 1.15, wz, 2, [0xf8fafc, 0xe2e8f0], true);
          } else if (fx.kind === "arcade") {
            pulseByFurnitureId.set(fx.furnitureId, 1.8 * Math.abs(Math.sin(t * 14)));
          } else if (fx.kind === "ping_pong") {
            const ball = mesh.getObjectByName("PingPongBall");
            if (ball) {
              const rally = fx.age * 4.2;
              ball.position.x = Math.sin(rally) * 0.92;
              ball.position.y = 0.82 + Math.abs(Math.cos(rally * 2)) * 0.28;
              ball.position.z = Math.sin(rally * 0.7) * 0.28;
            }
          } else if (fx.kind === "aquarium") {
            pulseByFurnitureId.set(fx.furnitureId, 1.4 * Math.abs(Math.sin(fx.age * 8)));
            if (fx.age < 1.2 && fx.age - fx.lastSteamAt > 0.14) {
              fx.lastSteamAt = fx.age;
              spawnInteractionBurst(wx, 1.25, wz, 2, [0x67e8f9, 0xe0f2fe]);
            }
          } else if (fx.kind === "chess_table") {
            const piece = mesh.getObjectByName("ChessPiece");
            if (piece) {
              const hop = Math.sin(Math.min(1, fx.age / 0.45) * Math.PI);
              const idx = chessMoveStepRef.current % 4;
              const sq = [
                [-0.14, -0.08],
                [0.12, 0.06],
                [-0.06, 0.14],
                [0.16, -0.1],
              ][idx]!;
              piece.position.x = sq[0]!;
              piece.position.z = sq[1]!;
              piece.position.y = 0.82 + hop * 0.18;
            }
          } else if (fx.kind === "vending_machine" || fx.kind === "synth_station") {
            pulseByFurnitureId.set(fx.furnitureId, 2.2 * Math.abs(Math.sin(t * 15)));
          }
          const rise = Math.min(0.45, fx.age * 0.32);
          projectLabel(fx.el, wx, 1.85 + rise, wz);
        }
        aliveFx.push(fx);
      }
      activeFxRef.current = aliveFx;

      const selfWorldX = pos ? toWorldX(pos.x) : cameraTargetRef.current.x;
      const selfWorldZ = pos ? toWorldZ(pos.y) : cameraTargetRef.current.z;
      let nearestFireplaceProx = 0;

      for (const item of furniture) {
        const mesh = furnitureMeshesRef.current.get(item.id);
        if (!mesh) continue;
        const lit = item.lit ?? true;
        let pulse = pulseByFurnitureId.get(item.id) ?? 0;

        if (item.kind === "fireplace") {
          for (let fi = 0; fi < 3; fi += 1) {
            const flame = mesh.getObjectByName(`Flame_${fi}`);
            if (flame) {
              flame.visible = lit;
              if (lit) {
                const flick = 0.82 + Math.sin(t * (13 + fi * 3.7) + item.x) * 0.24;
                flame.scale.set(0.92 + Math.sin(t * 9 + fi) * 0.1, flick, 0.92 + Math.cos(t * 11 + fi) * 0.1);
              }
            }
          }
          if (lit) {
            pulse += 0.55 + Math.sin(t * 14 + item.x) * 0.35 + Math.sin(t * 23) * 0.2;
            const d = Math.hypot(toWorldX(item.x) - selfWorldX, toWorldZ(item.y) - selfWorldZ);
            if (d < 10) {
              nearestFireplaceProx = Math.max(nearestFireplaceProx, 1 - d / 10);
            }
          }
        } else if (item.kind === "aquarium") {
          for (let fi = 0; fi < 3; fi += 1) {
            const fish = mesh.getObjectByName(`Fish_${fi}`);
            if (fish) {
              const phase = t * (0.75 + fi * 0.22) + fi * 2.1 + item.x * 0.05;
              const fx = Math.sin(phase) * 0.42;
              const fz = Math.sin(phase * 2) * 0.12;
              const fy = 1.02 + (fi - 1) * 0.11 + Math.cos(phase * 1.4) * 0.04;
              const dx = Math.cos(phase) * 0.42;
              const dz = Math.cos(phase * 2) * 0.24;
              fish.position.set(fx, fy, fz);
              fish.rotation.y = Math.atan2(dx, dz);
            }
          }
        } else if (item.kind === "jukebox" && lit) {
          const disc = mesh.getObjectByName("VinylDisc");
          if (disc) {
            disc.rotation.y += dt * 3.8;
          }
        }

        applyFurnitureLightState(
          mesh,
          lit,
          Math.max(nightFactor, rainFactor * 0.38),
          pulse,
        );
      }
      if (shouldUpdateAudio) {
        soundEngine.updateFireplace(nearestFireplaceProx);
      }

      const aliveParticles: Particle[] = [];
      for (const p of particlesRef.current) {
        p.age += dt;
        if (p.age >= p.maxAge) {
          scene.remove(p.mesh);
          p.mat.dispose();
          continue;
        }
        const progress = p.age / p.maxAge;
        const swirl = p.windCurl !== undefined ? Math.sin(p.age * 5.2 + p.windCurl) * 0.45 : 0;
        p.mesh.position.x += (p.vx + swirl * 0.5) * dt;
        p.mesh.position.y += (p.vy + swirl * 0.35) * dt;
        p.mesh.position.z += (p.vz + swirl) * dt;
        p.mesh.rotation.y += p.spin * dt;
        if (p.windCurl !== undefined) {
          p.mesh.rotation.x += p.spin * 0.6 * dt;
        }
        const baseScale = p.baseScale ?? 1;
        const scaleFactor =
          p.shrink !== undefined
            ? Math.max(0.05, 1 - p.shrink * progress)
            : Math.max(0.05, 1 + p.grow * progress);
        p.mesh.scale.setScalar(Math.max(0.02, baseScale * scaleFactor));
        p.mat.opacity = p.initialOpacity * (1 - progress * progress);
        aliveParticles.push(p);
      }
      particlesRef.current = aliveParticles;

      const aliveBeams: TeleportBeam[] = [];
      for (const b of beamsRef.current) {
        b.age += dt;
        if (b.age >= b.maxAge) {
          scene.remove(b.ring, b.pillar);
          b.ring.geometry.dispose();
          b.ringMat.dispose();
          b.pillar.geometry.dispose();
          b.pillarMat.dispose();
          continue;
        }
        const progress = b.age / b.maxAge;
        b.ring.scale.setScalar(1 + progress * 2.8);
        b.ringMat.opacity = 0.9 * (1 - progress);
        b.pillar.scale.set(1 - progress * 0.65, 1, 1 - progress * 0.65);
        b.pillarMat.opacity = 0.36 * (1 - progress);
        aliveBeams.push(b);
      }
      beamsRef.current = aliveBeams;

      const aliveDeparting: DepartingAgent[] = [];
      for (const ag of departingAgentsRef.current) {
        if (ag.delay > 0) {
          ag.delay -= dt;
          ag.mesh.position.y = ag.baseY + 0.14 + Math.sin(t * 6) * 0.03;
          aliveDeparting.push(ag);
          continue;
        }
        ag.age += dt;
        if (ag.age > 16) {
          scene.remove(ag.mesh);
          disposeObjectSafe(ag.mesh);
          continue;
        }
        const wp = ag.waypoints[ag.waypointIdx];
        if (!wp) {
          scene.remove(ag.mesh);
          disposeObjectSafe(ag.mesh);
          continue;
        }
        const prevX = ag.mesh.position.x;
        const prevZ = ag.mesh.position.z;
        const dx = wp.x - prevX;
        const dz = wp.z - prevZ;
        const dist = Math.hypot(dx, dz);
        const step = ag.speed * dt;
        if (dist <= Math.max(0.18, step)) {
          ag.mesh.position.x = wp.x;
          ag.mesh.position.z = wp.z;
          if (ag.waypointIdx >= ag.doorWaypointIndex) {
            ag.exitedRoom = true;
          }
          ag.waypointIdx += 1;
          ag.stuckTime = Math.max(0, ag.stuckTime - dt * 2);
        } else {
          const dirX = dx / dist;
          const dirZ = dz / dist;
          let nextWX = prevX + dirX * step;
          let nextWZ = prevZ + dirZ * step;
          const isHallwayNav = ag.exitedRoom && ag.waypointIdx < ag.waypoints.length - 1;
          const bypassing = ag.stuckTime > 0.85;
          if (isHallwayNav && !bypassing) {
            const resolved = resolveCircleCollisions(
              toLayoutX(nextWX),
              toLayoutY(nextWZ),
              11,
              collidersRef.current,
            );
            nextWX = toWorldX(resolved.x);
            nextWZ = toWorldZ(resolved.y);
          }
          const movedDist = Math.hypot(nextWX - prevX, nextWZ - prevZ);
          if (ag.exitedRoom && movedDist < step * 0.35) {
            ag.stuckTime += dt;
            if (ag.stuckTime > 0.85) {
              nextWX = prevX + dirX * step;
              nextWZ = prevZ + dirZ * step;
            } else {
              const perpX = (-dz / dist) * ag.bypassSide;
              const perpZ = (dx / dist) * ag.bypassSide;
              const steerX = prevX + (dirX * 0.42 + perpX * 0.91) * step;
              const steerZ = prevZ + (dirZ * 0.42 + perpZ * 0.91) * step;
              const resolvedSteer = resolveCircleCollisions(
                toLayoutX(steerX),
                toLayoutY(steerZ),
                11,
                collidersRef.current,
              );
              nextWX = toWorldX(resolvedSteer.x);
              nextWZ = toWorldZ(resolvedSteer.y);
            }
          } else if (movedDist >= step * 0.5) {
            if (bypassing && isHallwayNav) {
              const lx = toLayoutX(nextWX);
              const ly = toLayoutY(nextWZ);
              const check = resolveCircleCollisions(lx, ly, 11, collidersRef.current);
              if (Math.hypot(check.x - lx, check.y - ly) < 0.5) {
                ag.stuckTime = Math.max(0, ag.stuckTime - dt * 2);
              }
            } else {
              ag.stuckTime = Math.max(0, ag.stuckTime - dt * 2);
            }
          }
          const moveDX = nextWX - prevX;
          const moveDZ = nextWZ - prevZ;
          if (Math.hypot(moveDX, moveDZ) > 0.0005) {
            const targetYaw = Math.atan2(moveDX, moveDZ);
            ag.yaw = lerpAngle(ag.yaw, targetYaw, Math.min(1, dt * 10));
            ag.mesh.rotation.y = ag.yaw;
          }
          ag.mesh.position.x = nextWX;
          ag.mesh.position.z = nextWZ;
        }
        ag.mesh.position.y = ag.baseY + 0.2 + Math.abs(Math.sin(t * 10 + ag.speed)) * 0.09;
        if (ag.leftArm) ag.leftArm.rotation.x = Math.sin(t * 10) * 0.45;
        if (ag.rightArm) ag.rightArm.rotation.x = -Math.sin(t * 10) * 0.45;
        aliveDeparting.push(ag);
      }
      departingAgentsRef.current = aliveDeparting;

      const aliveDissolving: DissolvingRoomEntry[] = [];
      let finishedDissolve = false;
      for (const entry of dissolvingRoomsRef.current) {
        if (!entry.dissolving) {
          const stillInside = departingAgentsRef.current.some(
            (a) => a.roomId === entry.roomId && !a.exitedRoom,
          );
          if (!stillInside) {
            entry.dissolving = true;
            entry.snapshot.beginDissolve();
          }
        }
        if (entry.dissolving) {
          entry.dissolveAge += dt;
          const p = Math.min(1, entry.dissolveAge / entry.dissolveDuration);
          const fade = Math.max(0, 1 - p * p);
          for (const item of entry.snapshot.materials) {
            item.mat.opacity = item.baseOpacity * fade;
          }
          entry.snapshot.root.position.y = -p * 0.22;
          if (now - entry.lastSparkAt > 65) {
            entry.lastSparkAt = now;
            spawnWindDissolveBurst(
              entry.cx,
              entry.cz,
              entry.halfW * 0.95,
              entry.halfD * 0.95,
              0.2,
              1.85,
              5 + Math.floor(Math.random() * 3),
              [0x38bdf8, 0xfef08a, 0xc4956a, 0x64748b, 0xe2e8f0],
            );
          }
          if (entry.dissolveAge >= entry.dissolveDuration) {
            scene.remove(entry.snapshot.root);
            entry.snapshot.dispose();
            finishedDissolve = true;
            continue;
          }
        }
        aliveDissolving.push(entry);
      }
      dissolvingRoomsRef.current = aliveDissolving;
      let finishedCubicleDissolve = false;

      const aliveCubicles: DissolvingCubicleEntry[] = [];
      for (const entry of dissolvingCubiclesRef.current) {
        if (!entry.dissolving) {
          entry.delay -= dt;
          if (entry.delay <= 0) {
            entry.dissolving = true;
            entry.snapshot.beginDissolve();
          } else {
            aliveCubicles.push(entry);
            continue;
          }
        }
        entry.age += dt;
        const p = Math.min(1, entry.age / entry.duration);
        const fade = Math.max(0, 1 - p * p);
        for (const item of entry.snapshot.materials) {
          item.mat.opacity = item.baseOpacity * fade;
        }
        entry.snapshot.root.position.y = p * 0.05;
        if (now - entry.lastParticleAt >= 55 && p < 0.95) {
          entry.lastParticleAt = now;
          spawnWindDissolveBurst(
            entry.snapshot.worldX,
            entry.snapshot.worldZ,
            entry.snapshot.halfW,
            entry.snapshot.halfD,
            0.1,
            1.2,
            4 + Math.floor(Math.random() * 3),
            [0xc4956a, 0x64748b, 0xe2e8f0, entry.snapshot.accentHex],
          );
        }
        if (p >= 1) {
          scene.remove(entry.snapshot.root);
          entry.snapshot.dispose();
          finishedCubicleDissolve = true;
          continue;
        }
        aliveCubicles.push(entry);
      }
      dissolvingCubiclesRef.current = aliveCubicles;

      if (finishedDissolve || finishedCubicleDissolve) {
        if (dissolvingRoomsRef.current.length === 0 && dissolvingCubiclesRef.current.length === 0) {
          frozenLayoutRef.current = null;
          collidersRef.current = buildOfficeColliders(
            propsRef.current.layout,
            propsRef.current.furniture,
          );
        }
        const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        rebuildWorldWithReservedBounds(propsRef.current.layout, maxAniso);
      }

      if (world && materializingZonesRef.current.size > 0) {
        for (const [zoneId, entry] of materializingZonesRef.current) {
          const rig = world.agentRigs.find((r) => r.zoneId === zoneId);
          if (!rig) {
            materializingZonesRef.current.delete(zoneId);
            continue;
          }
          entry.age += dt;
          const p = Math.min(1, entry.age / entry.duration);
          const c1 = 1.70158;
          const c3 = c1 + 1;
          const inv = p - 1;
          const eased = 1 + c3 * inv * inv * inv + c1 * inv * inv;
          const sxz = 0.85 + 0.15 * eased;
          const sy = Math.max(0.02, 0.02 + 0.98 * eased);
          rig.stationGroup.scale.set(sxz, sy, sxz);
          rig.stationGroup.position.y = -0.14 * (1 - Math.min(1, eased));
          if (now - entry.lastSparkAt >= 65 && p < 0.9 && particlesRef.current.length < 220) {
            entry.lastSparkAt = now;
            for (let si = 0; si < 3; si += 1) {
              const angle = Math.random() * Math.PI * 2;
              const rad = Math.max(rig.halfW, rig.halfD) * (0.85 + Math.random() * 0.45);
              const startX = rig.stationGroup.position.x + Math.cos(angle) * rad;
              const startZ = rig.stationGroup.position.z + Math.sin(angle) * rad;
              const startY = 0.12 + Math.random() * 1.15;
              const toCenterX = rig.stationGroup.position.x - startX;
              const toCenterZ = rig.stationGroup.position.z - startZ;
              const colorHex = si % 2 === 0 ? rig.accentHex : 0xe2e8f0;
              const opacity = si % 2 === 0 ? 0.82 : 0.54;
              const mat = new THREE.MeshBasicMaterial({
                color: colorHex,
                transparent: true,
                opacity,
                depthWrite: false,
              });
              const spark = new THREE.Mesh(SHARED_SPARK_GEO, mat);
              const baseScale = 0.48 + Math.random() * 0.35;
              spark.scale.setScalar(baseScale);
              spark.position.set(startX, startY, startZ);
              scene.add(spark);
              particlesRef.current.push({
                mesh: spark,
                mat,
                vx: toCenterX * 1.85,
                vy: 0.45 + Math.random() * 0.4,
                vz: toCenterZ * 1.85,
                grow: 0,
                shrink: 0.72,
                baseScale,
                spin: 5.5,
                age: 0,
                maxAge: 0.46 + Math.random() * 0.16,
                initialOpacity: opacity,
              });
            }
          }
          if (p >= 1) {
            rig.stationGroup.scale.set(1, 1, 1);
            rig.stationGroup.position.y = 0;
            materializingZonesRef.current.delete(zoneId);
          }
        }
      }

      const aliveArriving: ArrivingAgent[] = [];
      for (const ag of arrivingAgentsRef.current) {
        if (ag.delay > 0) {
          ag.delay -= dt;
          ag.mesh.position.y = ag.baseY + 0.08;
          aliveArriving.push(ag);
          continue;
        }
        ag.age += dt;
        const wp = ag.waypoints[ag.waypointIdx];
        if (!wp || ag.age >= 14) {
          scene.remove(ag.mesh);
          disposeObjectSafe(ag.mesh);
          arrivingZoneIdsRef.current.delete(ag.zoneId);
          const rig = world?.agentRigs.find((r) => r.zoneId === ag.zoneId) ?? null;
          if (rig) {
            rig.root.visible = !rig.offline;
            for (let si = 0; si < 6; si += 1) {
              if (particlesRef.current.length >= 220) break;
              const colorHex = si % 2 === 0 ? ag.accentHex : 0xe2e8f0;
              const opacity = 0.75;
              const mat = new THREE.MeshBasicMaterial({
                color: colorHex,
                transparent: true,
                opacity,
                depthWrite: false,
              });
              const spark = new THREE.Mesh(SHARED_SPARK_GEO, mat);
              const baseScale = 0.36 + Math.random() * 0.22;
              spark.scale.setScalar(baseScale);
              const angle = (si / 6) * Math.PI * 2 + Math.random() * 0.4;
              spark.position.set(
                rig.worldX + Math.cos(angle) * 0.32,
                0.65 + Math.random() * 0.65,
                rig.worldZ + Math.sin(angle) * 0.32,
              );
              scene.add(spark);
              particlesRef.current.push({
                mesh: spark,
                mat,
                vx: Math.cos(angle) * 0.35,
                vy: 0.75 + Math.random() * 0.4,
                vz: Math.sin(angle) * 0.35,
                grow: 0,
                shrink: 0.82,
                baseScale,
                spin: 4.5,
                age: 0,
                maxAge: 0.48 + Math.random() * 0.16,
                initialOpacity: opacity,
              });
            }
          }
          continue;
        }
        const prevX = ag.mesh.position.x;
        const prevZ = ag.mesh.position.z;
        const dx = wp.x - prevX;
        const dz = wp.z - prevZ;
        const dist = Math.hypot(dx, dz);
        const step = ag.speed * dt;
        if (dist <= Math.max(0.22, step)) {
          ag.mesh.position.x = wp.x;
          ag.mesh.position.z = wp.z;
          if (ag.waypointIdx >= ag.doorWaypointIndex) {
            ag.enteredRoom = true;
          }
          ag.waypointIdx += 1;
          ag.stuckTime = Math.max(0, ag.stuckTime - dt * 2);
        } else {
          const dirX = dx / dist;
          const dirZ = dz / dist;
          let nextWX = prevX + dirX * step;
          let nextWZ = prevZ + dirZ * step;
          const isHallwayNav = !ag.enteredRoom && ag.waypointIdx >= 1;
          const bypassing = ag.stuckTime > 0.75;
          if (isHallwayNav && !bypassing) {
            const resolved = resolveCircleCollisions(
              toLayoutX(nextWX),
              toLayoutY(nextWZ),
              11,
              collidersRef.current,
            );
            nextWX = toWorldX(resolved.x);
            nextWZ = toWorldZ(resolved.y);
          }
          const movedDist = Math.hypot(nextWX - prevX, nextWZ - prevZ);
          if (isHallwayNav && movedDist < step * 0.35) {
            ag.stuckTime += dt;
            if (ag.stuckTime > 0.75) {
              nextWX = prevX + dirX * step;
              nextWZ = prevZ + dirZ * step;
            } else {
              const perpX = (-dz / dist) * ag.bypassSide;
              const perpZ = (dx / dist) * ag.bypassSide;
              const steerX = prevX + (dirX * 0.42 + perpX * 0.91) * step;
              const steerZ = prevZ + (dirZ * 0.42 + perpZ * 0.91) * step;
              const resolvedSteer = resolveCircleCollisions(
                toLayoutX(steerX),
                toLayoutY(steerZ),
                11,
                collidersRef.current,
              );
              nextWX = toWorldX(resolvedSteer.x);
              nextWZ = toWorldZ(resolvedSteer.y);
            }
          } else if (movedDist >= step * 0.5) {
            if (bypassing && isHallwayNav) {
              const lx = toLayoutX(nextWX);
              const ly = toLayoutY(nextWZ);
              const check = resolveCircleCollisions(lx, ly, 11, collidersRef.current);
              if (Math.hypot(check.x - lx, check.y - ly) < 0.5) {
                ag.stuckTime = Math.max(0, ag.stuckTime - dt * 2);
              }
            } else {
              ag.stuckTime = Math.max(0, ag.stuckTime - dt * 2);
            }
          }
          const moveDX = nextWX - prevX;
          const moveDZ = nextWZ - prevZ;
          if (Math.hypot(moveDX, moveDZ) > 0.0005) {
            const targetYaw = Math.atan2(moveDX, moveDZ);
            ag.yaw = lerpAngle(ag.yaw, targetYaw, Math.min(1, dt * 12));
            ag.mesh.rotation.y = ag.yaw;
          }
          ag.mesh.position.x = nextWX;
          ag.mesh.position.z = nextWZ;
        }
        ag.mesh.position.y = ag.baseY + 0.18 + Math.abs(Math.sin(t * 16 + ag.speed)) * 0.14;
        if (ag.leftArm) ag.leftArm.rotation.x = Math.sin(t * 16) * 0.85;
        if (ag.rightArm) ag.rightArm.rotation.x = -Math.sin(t * 16) * 0.85;
        aliveArriving.push(ag);
      }
      arrivingAgentsRef.current = aliveArriving;

      atmosphere.render();
      if (!sceneReadyReported && worldRef.current && modelsRebuilt) {
        sceneReadyReported = true;
        propsRef.current.onSceneReady?.();
      }
      frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frameId);
      unsubModels();
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("dblclick", onDoubleClick);
      renderer.domElement.removeEventListener("contextmenu", onContextMenu);
      renderer.domElement.removeEventListener("wheel", onWheel);
      clearDeleteHighlight();
      for (const el of worldLabelElsRef.current.values()) el.remove();
      worldLabelElsRef.current.clear();
      for (const el of playerLabelElsRef.current.values()) el.remove();
      playerLabelElsRef.current.clear();
      for (const fx of activeFxRef.current) fx.el.remove();
      activeFxRef.current = [];
      worldRef.current?.dispose();
      worldRef.current = null;
      if (exteriorRef.current) {
        scene.remove(exteriorRef.current.root);
        exteriorRef.current.dispose();
        exteriorRef.current = null;
        exteriorKeyRef.current = null;
      }
      roomLightPoolRef.current = [];
      hallLightRef.current = null;
      for (const rig of playerRigsRef.current.values()) {
        disposeObjectSafe(rig.root);
      }
      playerRigsRef.current.clear();
      for (const mesh of furnitureMeshesRef.current.values()) {
        disposeObjectSafe(mesh);
      }
      furnitureMeshesRef.current.clear();
      if (ghostRef.current) {
        disposeObjectSafe(ghostRef.current);
        ghostRef.current = null;
      }
      for (const p of particlesRef.current) p.mat.dispose();
      particlesRef.current = [];
      for (const b of beamsRef.current) {
        b.ring.geometry.dispose();
        b.ringMat.dispose();
        b.pillar.geometry.dispose();
        b.pillarMat.dispose();
      }
      beamsRef.current = [];
      for (const ag of departingAgentsRef.current) {
        scene.remove(ag.mesh);
        disposeObjectSafe(ag.mesh);
      }
      departingAgentsRef.current = [];
      for (const entry of dissolvingRoomsRef.current) {
        scene.remove(entry.snapshot.root);
        entry.snapshot.dispose();
      }
      dissolvingRoomsRef.current = [];
      for (const entry of dissolvingCubiclesRef.current) {
        scene.remove(entry.snapshot.root);
        entry.snapshot.dispose();
      }
      dissolvingCubiclesRef.current = [];
      for (const ag of arrivingAgentsRef.current) {
        scene.remove(ag.mesh);
        disposeObjectSafe(ag.mesh);
      }
      arrivingAgentsRef.current = [];
      arrivingZoneIdsRef.current.clear();
      materializingZonesRef.current.clear();
      frozenLayoutRef.current = null;
      sunRef.current = null;
      rimRef.current = null;
      shadowTex.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      atmosphere.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      sceneRef.current = null;
      rendererRef.current = null;
    };
  }, []);

  return (
    <div className="stage-wrap" ref={containerRef}>
      <div className="world-label-layer" ref={labelLayerRef} />
    </div>
  );
});
