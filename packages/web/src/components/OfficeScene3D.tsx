import { memo, useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type {
  AvatarState,
  Facing,
  FurnitureKind,
  OfficeLayout,
  PlacedFurniture,
} from "@t3-office/protocol";
import type { AvatarStore } from "../lib/avatarStore.ts";
import {
  SITTABLE_FURNITURE,
  buildOfficeColliders,
  getSeatHeight,
  resolveCircleCollisions,
} from "../lib/collisions.ts";
import { createFurnitureMesh } from "../lib/furniture3d.ts";
import {
  cloneModel,
  disposeObjectSafe,
  onModelsReady,
  preloadOfficeModels,
  tintNamedMaterial,
} from "../lib/modelLoader.ts";
import {
  type BuiltOfficeWorld,
  WORLD_SCALE,
  type WorldLabelAnchor,
  buildOfficeWorld3D,
  createSoftShadowTexture,
  getMonitorCodeTexture,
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
  readonly buildMode: boolean;
  readonly buildTool: FurnitureKind | "delete";
  readonly buildRotation: number;
  readonly onRotateBuild: () => void;
  readonly onPlaceFurniture: (kind: FurnitureKind, x: number, y: number, rotation: number) => void;
  readonly onRemoveFurniture: (id: string) => void;
  readonly onClearWalkTarget: () => void;
  readonly onMoveSelf: (x: number, y: number, facing: Facing) => void;
  readonly onSitSelf: (
    furnitureId: string | null,
    x: number,
    y: number,
    rotation: number | null,
  ) => void;
  readonly onSmokeState: (inhaling: boolean, intensity?: number) => void;
  readonly onEnterConnectTile: () => void;
}

interface PlayerMeshRig {
  readonly root: THREE.Group;
  readonly bodyPivot: THREE.Object3D;
  readonly headPivot: THREE.Object3D;
  readonly mouth: THREE.Object3D | null;
  readonly leftLeg: THREE.Object3D | null;
  readonly rightLeg: THREE.Object3D | null;
  readonly leftArm: THREE.Object3D | null;
  readonly rightArm: THREE.Object3D | null;
  readonly cigarette: THREE.Group;
  readonly emberMat: THREE.MeshStandardMaterial;
  readonly pttRing: THREE.Mesh;
  readonly selfRing: THREE.Mesh;
  readonly color: string;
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

interface LabelRenderState {
  visible: boolean;
  x: number;
  y: number;
}

const SHARED_SMOKE_GEO = new THREE.SphereGeometry(0.18, 7, 7);
const SHARED_RING_GEO = new THREE.TorusGeometry(0.22, 0.042, 7, 18);
const SHARED_SHOUT_GEO = new THREE.RingGeometry(0.11, 0.16, 14, 1, -0.8, 1.6);
const SHARED_SPARK_GEO = new THREE.OctahedronGeometry(0.06, 0);

function lerpAngle(current: number, target: number, factor: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

function createCigaretteAttach(): { group: THREE.Group; emberMat: THREE.MeshStandardMaterial } {
  const cig = new THREE.Group();
  const paper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.18, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }),
  );
  paper.rotation.x = Math.PI / 2;
  paper.position.set(0, 0, 0.09);
  const filter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.055, 8),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.75 }),
  );
  filter.rotation.x = Math.PI / 2;
  filter.position.set(0, 0, 0.01);
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff4500,
    emissive: 0xff5500,
    emissiveIntensity: 2.5,
  });
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 6), emberMat);
  ember.position.set(0, 0, 0.185);
  cig.add(paper, filter, ember);
  cig.position.set(0.06, -0.08, 0.25);
  cig.visible = false;
  return { group: cig, emberMat };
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

  const { group: cigarette, emberMat } = createCigaretteAttach();

  const glb = cloneModel("player", { cloneMaterials: true });
  let bodyPivot: THREE.Object3D;
  let headPivot: THREE.Object3D;
  let mouth: THREE.Object3D | null = null;
  let leftLeg: THREE.Object3D | null = null;
  let rightLeg: THREE.Object3D | null = null;
  let leftArm: THREE.Object3D | null = null;
  let rightArm: THREE.Object3D | null = null;

  if (glb) {
    tintNamedMaterial(glb, "HoodieMat", avatar.color);
    root.add(glb);
    bodyPivot = glb.getObjectByName("BodyPivot") ?? glb;
    headPivot = glb.getObjectByName("HeadPivot") ?? bodyPivot;
    mouth = glb.getObjectByName("Mouth") ?? null;
    leftLeg = glb.getObjectByName("LeftLegPivot") ?? null;
    rightLeg = glb.getObjectByName("RightLegPivot") ?? null;
    leftArm = glb.getObjectByName("LeftArmPivot") ?? null;
    rightArm = glb.getObjectByName("RightArmPivot") ?? null;
    if (mouth) {
      mouth.visible = false;
    }
    headPivot.add(cigarette);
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
    bodyPivot.add(headPivot);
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
    leftArm,
    rightArm,
    cigarette,
    emberMat,
    pttRing,
    selfRing,
    color: avatar.color,
    targetX: wx,
    targetZ: wz,
    lastX: wx,
    lastZ: wz,
    lastShoutAt: 0,
    currentYaw: initYaw,
  };
}

function createLabelElement(anchor: WorldLabelAnchor): HTMLDivElement {
  const el = document.createElement("div");
  if (anchor.kind === "room") {
    el.className = "world-tag world-tag-room";
    el.textContent = anchor.text;
    if (anchor.color) {
      el.style.borderColor = anchor.color;
      el.style.background = `color-mix(in srgb, ${anchor.color} 28%, rgba(8, 10, 14, 0.94))`;
      el.style.color = "#ffffff";
      el.style.boxShadow = `0 6px 18px rgba(0,0,0,0.6), 0 0 0 1px ${anchor.color}44`;
    }
  } else if (anchor.kind === "subagent") {
    el.className = "world-tag world-tag-subagent";
    el.textContent = anchor.text;
    if (anchor.color) {
      el.style.borderColor = `${anchor.color}88`;
    }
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
  const shadowTexRef = useRef<THREE.CanvasTexture | null>(null);
  const worldRef = useRef<BuiltOfficeWorld | null>(null);
  const playerRigsRef = useRef<Map<string, PlayerMeshRig>>(new Map());
  const furnitureMeshesRef = useRef<Map<string, THREE.Group>>(new Map());
  const worldLabelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const playerLabelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const labelStateMapRef = useRef<WeakMap<HTMLDivElement, LabelRenderState>>(new WeakMap());
  const ghostRef = useRef<THREE.Group | null>(null);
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
  const lastStepSignRef = useRef(1);
  const lastAgentClickRef = useRef(0);
  const doorTriggeredRef = useRef(false);

  const smokingLocalRef = useRef<{ active: boolean; startedAt: number }>({
    active: false,
    startedAt: 0,
  });
  const handledPuffsRef = useRef(new Set<number>());

  const scheduleShadowBake = () => {
    const renderer = rendererRef.current;
    if (renderer) {
      renderer.shadowMap.needsUpdate = true;
    }
  };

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

  const rebuildAllWorldAndAssets = () => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const shadowTex = shadowTexRef.current;
    if (!scene || !renderer || !shadowTex) return;

    if (worldRef.current) {
      scene.remove(worldRef.current.root);
      worldRef.current.dispose();
    }
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const built = buildOfficeWorld3D(propsRef.current.layout, maxAniso);
    worldRef.current = built;
    scene.add(built.root);
    rebuildWorldLabels(built);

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
        el.className = `world-tag world-tag-player ${isSelf ? "is-self" : ""}`;
        el.textContent = avatar.name;
        el.style.color = isSelf ? "" : avatar.color;
        layer.appendChild(el);
        playerLabelElsRef.current.set(avatar.id, el);
      }
    }

    scheduleShadowBake();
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
    smoke.scale.setScalar(0.75 + Math.random() * 0.45);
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
    const count = Math.round(12 + intensity * 16);
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xf1f5f9 : 0xcbd5e1,
        transparent: true,
        opacity: 0.4 + Math.random() * 0.2,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(SHARED_SMOKE_GEO, mat);
      mesh.scale.setScalar(0.75 + Math.random() * 0.75);
      mesh.position.set(
        worldX + (Math.random() - 0.5) * 0.3,
        1.42 + Math.random() * 0.14,
        worldZ + (Math.random() - 0.5) * 0.3,
      );
      scene.add(mesh);
      particlesRef.current.push({
        mesh,
        mat,
        vx: (Math.random() - 0.5) * (0.85 + intensity * 0.75),
        vy: 0.8 + Math.random() * (1.1 + intensity * 0.75),
        vz: (Math.random() - 0.5) * (0.85 + intensity * 0.75),
        grow: 1.7 + Math.random() * 1.1,
        spin: (Math.random() - 0.5) * 1.5,
        age: 0,
        maxAge: 1.8 + Math.random() * 0.8,
        initialOpacity: mat.opacity,
      });
    }

    const ringCount = intensity > 0.55 ? 3 : intensity > 0.25 ? 2 : 1;
    for (let r = 0; r < ringCount; r += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(SHARED_RING_GEO, mat);
      ring.scale.setScalar(0.85 + r * 0.25);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(worldX, 1.56 + r * 0.18, worldZ);
      scene.add(ring);
      particlesRef.current.push({
        mesh: ring,
        mat,
        vx: (Math.random() - 0.5) * 0.2,
        vy: 1.2 + r * 0.2,
        vz: (Math.random() - 0.5) * 0.2,
        grow: 2.5,
        spin: 0.5,
        age: 0,
        maxAge: 2.1 + r * 0.25,
        initialOpacity: 0.55,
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
    collidersRef.current = buildOfficeColliders(props.layout, props.furniture);
  }, [props.layoutKey, props.furniture]);

  useEffect(() => {
    for (const puff of props.smokePuffs) {
      if (handledPuffsRef.current.has(puff.id)) continue;
      handledPuffsRef.current.add(puff.id);
      spawnSmokeCloud(toWorldX(puff.x), toWorldZ(puff.y), puff.intensity);
    }
  }, [props.smokePuffs]);

  useEffect(() => {
    if (!props.walkTarget || !localPosRef.current) return;
    const prevX = toWorldX(localPosRef.current.x);
    const prevZ = toWorldZ(localPosRef.current.y);
    const clampedX = Math.max(24, Math.min(props.layout.width - 24, props.walkTarget.x));
    const clampedY = Math.max(24, Math.min(props.layout.height - 24, props.walkTarget.y));
    const resolved = resolveCircleCollisions(clampedX, clampedY, 15, collidersRef.current);

    spawnTeleportFx(prevX, prevZ, 0xa78bfa);
    localPosRef.current.x = resolved.x;
    localPosRef.current.y = resolved.y;
    localPosRef.current.vx = 0;
    localPosRef.current.vy = 0;
    localPosRef.current.sittingOnId = null;
    localPosRef.current.seatRotation = null;
    spawnTeleportFx(toWorldX(resolved.x), toWorldZ(resolved.y), 0x38bdf8);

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
    if (!world || !renderer) return;
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const statusByZoneId = new Map(props.layout.zones.map((z) => [z.id, z.status]));
    for (const rig of world.agentRigs) {
      const nextStatus = statusByZoneId.get(rig.zoneId) ?? null;
      if (rig.status === nextStatus) continue;
      rig.status = nextStatus;
      const isWorking =
        nextStatus === "running" || nextStatus === "starting" || nextStatus === "preparing";
      if (rig.workHalo) rig.workHalo.visible = isWorking;
      if (rig.doneRing) rig.doneRing.visible = nextStatus === "completed";
      const tex = getMonitorCodeTexture(nextStatus, rig.brand, maxAniso);
      for (const mat of rig.monitorMaterials) {
        mat.map = tex;
        mat.emissiveMap = tex;
        mat.emissive.setHex(nextStatus === "failed" ? 0xff4444 : 0xffffff);
        mat.needsUpdate = true;
      }
    }
  }, [props.layout]);

  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!scene || !renderer) return;
    if (worldRef.current) {
      scene.remove(worldRef.current.root);
      worldRef.current.dispose();
    }
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const built = buildOfficeWorld3D(props.layout, maxAniso);
    worldRef.current = built;
    scene.add(built.root);
    rebuildWorldLabels(built);
    scheduleShadowBake();
  }, [props.layoutKey]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const map = furnitureMeshesRef.current;
    const liveIds = new Set(props.furniture.map((f) => f.id));
    let changed = false;

    for (const [id, mesh] of map) {
      if (!liveIds.has(id)) {
        if (hoveredDeleteIdRef.current === id) {
          clearDeleteHighlight();
        }
        scene.remove(mesh);
        disposeObjectSafe(mesh);
        map.delete(id);
        changed = true;
      }
    }

    for (const item of props.furniture) {
      if (!map.has(item.id)) {
        const mesh = createFurnitureMesh(item.kind);
        mesh.position.set(toWorldX(item.x), 0, toWorldZ(item.y));
        mesh.rotation.y = item.rotation;
        scene.add(mesh);
        map.set(item.id, mesh);
        changed = true;
      }
    }

    if (changed) {
      scheduleShadowBake();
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
    }
    if (props.buildMode && props.buildTool !== "delete") {
      const ghost = createFurnitureMesh(props.buildTool);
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
            opacity: 0.38,
            depthWrite: false,
          });
        }
      });
      ghost.rotation.y = props.buildRotation;
      ghost.visible = false;
      scene.add(ghost);
      ghostRef.current = ghost;
    }
  }, [props.buildMode, props.buildTool, props.buildRotation]);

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
            el.className = `world-tag world-tag-player ${isSelf ? "is-self" : ""}`;
            el.textContent = avatar.name;
            el.style.color = isSelf ? "" : avatar.color;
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
            if (labelEl.textContent !== avatar.name) {
              labelEl.textContent = avatar.name;
            }
            labelEl.className = `world-tag world-tag-player ${isSelf ? "is-self" : ""}`;
            labelEl.style.color = isSelf ? "" : avatar.color;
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
      if (e.code === "KeyR" && propsRef.current.buildMode) {
        e.preventDefault();
        propsRef.current.onRotateBuild();
        return;
      }
      if (MOVE_CODES.has(e.code)) {
        e.preventDefault();
        keysRef.current.add(e.code);
        cameraFollowSelfRef.current = true;
        if (localPosRef.current?.sittingOnId) {
          localPosRef.current.sittingOnId = null;
          localPosRef.current.seatRotation = null;
          propsRef.current.soundEngine.playStandSound();
          propsRef.current.onSitSelf(null, localPosRef.current.x, localPosRef.current.y, null);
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
      if (keysRef.current.delete(e.code) && localPosRef.current && !localPosRef.current.sittingOnId) {
        propsRef.current.onMoveSelf(
          Math.round(localPosRef.current.x),
          Math.round(localPosRef.current.y),
          localPosRef.current.facing,
        );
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
    scene.background = new THREE.Color(0x162922);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      260,
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.65;

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x2c3629, 0.72);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4e0, 1.55);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 160;
    const shadowBound = 62;
    sun.shadow.camera.left = -shadowBound;
    sun.shadow.camera.right = shadowBound;
    sun.shadow.camera.top = shadowBound;
    sun.shadow.camera.bottom = -shadowBound;
    sun.shadow.bias = -0.0006;
    const totalCX = (propsRef.current.layout.width * WORLD_SCALE) / 2;
    const totalCZ = (propsRef.current.layout.height * WORLD_SCALE) / 2;
    sun.position.set(totalCX - 22, 38, totalCZ + 26);
    sun.target.position.set(totalCX, 0, totalCZ);
    scene.add(sun);
    scene.add(sun.target);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.34);
    rim.position.set(totalCX - 28, 18, totalCZ - 28);
    scene.add(rim);

    const shadowTex = createSoftShadowTexture();
    shadowTexRef.current = shadowTex;

    rebuildAllWorldAndAssets();
    void preloadOfficeModels();
    const unsubModels = onModelsReady(() => {
      rebuildAllWorldAndAssets();
    });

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

    const onPointerDown = (e: PointerEvent) => {
      propsRef.current.soundEngine.unlock();
      if (e.button === 2) {
        if (propsRef.current.buildMode) {
          const target = pickFurnitureAtPointer(e.clientX, e.clientY);
          if (target) {
            propsRef.current.onRemoveFurniture(target.id);
          }
          return;
        }
        const target = pickFurnitureAtPointer(e.clientX, e.clientY);
        if (target && SITTABLE_FURNITURE.has(target.kind) && localPosRef.current) {
          localPosRef.current.x = target.x;
          localPosRef.current.y = target.y;
          localPosRef.current.vx = 0;
          localPosRef.current.vy = 0;
          localPosRef.current.sittingOnId = target.id;
          localPosRef.current.seatRotation = target.rotation;
          localPosRef.current.angle = target.rotation;
          cameraFollowSelfRef.current = true;
          propsRef.current.soundEngine.playSitSound();
          propsRef.current.onSitSelf(target.id, target.x, target.y, target.rotation);
        }
        return;
      }
      if (e.button !== 0) return;

      if (propsRef.current.buildMode) {
        if (propsRef.current.buildTool === "delete") {
          const target = pickFurnitureAtPointer(e.clientX, e.clientY);
          if (target) {
            propsRef.current.onRemoveFurniture(target.id);
          }
        } else {
          const hit = screenToGround(e.clientX, e.clientY);
          if (!hit) return;
          const lx = Math.max(24, Math.min(propsRef.current.layout.width - 24, toLayoutX(hit.x)));
          const ly = Math.max(24, Math.min(propsRef.current.layout.height - 24, toLayoutY(hit.z)));
          propsRef.current.onPlaceFurniture(
            propsRef.current.buildTool,
            lx,
            ly,
            propsRef.current.buildRotation,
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
        if (propsRef.current.buildTool === "delete") {
          const hovered = pickFurnitureAtPointer(e.clientX, e.clientY);
          setDeleteHighlight(hovered?.id ?? null);
          return;
        }
        if (ghostRef.current) {
          const hit = screenToGround(e.clientX, e.clientY);
          if (hit) {
            ghostRef.current.visible = true;
            ghostRef.current.position.set(hit.x, 0, hit.z);
            ghostRef.current.rotation.y = propsRef.current.buildRotation;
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
      const prevX = toWorldX(localPosRef.current.x);
      const prevZ = toWorldZ(localPosRef.current.y);
      const lx = Math.max(24, Math.min(propsRef.current.layout.width - 24, toLayoutX(hit.x)));
      const ly = Math.max(24, Math.min(propsRef.current.layout.height - 24, toLayoutY(hit.z)));
      const resolved = resolveCircleCollisions(lx, ly, 14, collidersRef.current);

      const wasSitting = Boolean(localPosRef.current.sittingOnId);
      spawnTeleportFx(prevX, prevZ, 0xa78bfa);
      localPosRef.current.x = resolved.x;
      localPosRef.current.y = resolved.y;
      localPosRef.current.vx = 0;
      localPosRef.current.vy = 0;
      localPosRef.current.sittingOnId = null;
      localPosRef.current.seatRotation = null;
      if (wasSitting) {
        propsRef.current.soundEngine.playStandSound();
      }
      spawnTeleportFx(toWorldX(resolved.x), toWorldZ(resolved.y), 0x38bdf8);

      cameraFollowSelfRef.current = true;
      propsRef.current.onMoveSelf(
        Math.round(resolved.x),
        Math.round(resolved.y),
        localPosRef.current.facing,
      );
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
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
    const resizeObserver = new ResizeObserver(() => {
      viewW = Math.max(1, container.clientWidth);
      viewH = Math.max(1, container.clientHeight);
      camera.aspect = viewW / viewH;
      camera.updateProjectionMatrix();
      renderer.setSize(viewW, viewH);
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

    let frameId = 0;
    let prevTime = performance.now();

    const animate = (now: number) => {
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;
      const t = now * 0.001;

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

        const maxSpeed = 340;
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
          const rawX = Math.max(24, Math.min(layout.width - 24, pos.x + pos.vx * dt));
          const rawY = Math.max(24, Math.min(layout.height - 24, pos.y + pos.vy * dt));
          const resolved = resolveCircleCollisions(rawX, rawY, 14, collidersRef.current);
          pos.x = Math.max(24, Math.min(layout.width - 24, resolved.x));
          pos.y = Math.max(24, Math.min(layout.height - 24, resolved.y));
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

          const d = layout.newRoomDoor.rect;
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

      if (world) {
        const selfWX = pos ? toWorldX(pos.x) : cameraTargetRef.current.x;
        const selfWZ = pos ? toWorldZ(pos.y) : cameraTargetRef.current.z;
        const totalW = layout.width * WORLD_SCALE;
        const totalD = layout.height * WORLD_SCALE;
        const distToOuterEdge = Math.min(
          Math.max(0, selfWX),
          Math.max(0, totalW - selfWX),
          Math.max(0, selfWZ),
          Math.max(0, totalD - selfWZ),
        );
        const closestCarDist = world.exterior.updateCars(dt, selfWX, selfWZ);
        soundEngine.updateTraffic(closestCarDist, distToOuterEdge);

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
          } else {
            hl.floor.opacity = 0.035;
            hl.border.opacity = 0.12;
            if (hl.trim) hl.trim.emissiveIntensity = 0.18;
          }
        }

        let closestWorkingAgentDist = Infinity;
        let workingAgentsNearby = 0;
        for (const rig of world.agentRigs) {
          const isWorking =
            rig.status === "running" || rig.status === "starting" || rig.status === "preparing";
          const isCompleted = rig.status === "completed";
          const isFailed = rig.status === "failed";
          const isWaiting = rig.status === "waiting" || rig.status === "queued";
          const speakerPos = listeningAgents.get(rig.zoneId) ?? null;

          if (isWorking) {
            const dist = Math.hypot(rig.worldX - selfWX, rig.worldZ - selfWZ);
            if (dist < closestWorkingAgentDist) closestWorkingAgentDist = dist;
            if (dist < 15.5) workingAgentsNearby += 1;
          }

          const targetScoot = isCompleted && !speakerPos ? 0.34 : 0;
          rig.currentScootZ += (targetScoot - rig.currentScootZ) * Math.min(1, dt * 4.5);

          const targetLift = speakerPos ? 0.34 : 0;
          rig.currentLiftY += (targetLift - rig.currentLiftY) * Math.min(1, dt * 6);

          let targetYaw = rig.baseRotY;
          if (speakerPos) {
            targetYaw = Math.atan2(speakerPos.x - rig.worldX, speakerPos.z - rig.worldZ);
          } else if (isCompleted) {
            targetYaw = rig.baseRotY + Math.sin(t * 1.4) * 0.56;
          } else if (isFailed) {
            targetYaw = rig.baseRotY + Math.sin(t * 28) * 0.24;
          }
          rig.currentRotY = lerpAngle(rig.currentRotY, targetYaw, Math.min(1, dt * 7.5));
          rig.root.rotation.y = rig.currentRotY;

          const baseZ = rig.baseSeatZ + rig.currentScootZ;
          rig.root.position.z = baseZ;
          if (rig.chair) {
            rig.chair.position.z = rig.baseChairZ + rig.currentScootZ;
            rig.chair.rotation.y = isCompleted && !speakerPos
              ? rig.baseRotY + Math.sin(t * 1.4) * 0.56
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
              mat.emissiveIntensity = 1.0 + Math.sin(wt * 18) * 0.26;
            }
            if (rig.workHalo) {
              rig.workHalo.rotation.y = wt * 4.8;
              rig.workHalo.position.y = 2.08 + Math.sin(wt * 7) * 0.09;
            }
            if (now - rig.lastErrorSmokeAt > 360) {
              rig.lastErrorSmokeAt = now;
              spawnWorkSpark(rig.deskWorldX, rig.deskWorldZ, rig.brand);
            }
          } else if (isCompleted) {
            rig.root.position.y = rig.baseY + Math.sin(t * 2.6) * 0.028;
            rig.root.rotation.x = -0.06;
            if (rig.leftArm) {
              rig.leftArm.rotation.x = -0.25 + Math.sin(t * 2.4) * 0.1;
              rig.leftArm.rotation.z = 0;
            }
            if (rig.rightArm) {
              rig.rightArm.rotation.x = -0.25 - Math.sin(t * 2.4) * 0.1;
              rig.rightArm.rotation.z = 0;
            }
            if (rig.head) {
              rig.head.rotation.y = Math.sin(t * 1.4) * 0.16;
              rig.head.rotation.x = -0.05;
              rig.head.rotation.z = Math.sin(t * 1.4) * 0.06;
            }
            if (rig.doneRing) {
              rig.doneRing.position.z = baseZ;
              rig.doneRing.scale.setScalar(1 + Math.sin(t * 3.4) * 0.07);
            }
          } else if (isWaiting) {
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
          } else {
            rig.root.position.y = rig.baseY + Math.sin(t * 1.3) * 0.018;
            rig.root.rotation.x = 0;
            if (rig.leftArm) {
              rig.leftArm.rotation.x = -0.2;
              rig.leftArm.rotation.z = 0;
            }
            if (rig.rightArm) {
              rig.rightArm.rotation.x = -0.2;
              rig.rightArm.rotation.z = 0;
            }
            if (rig.head) {
              rig.head.rotation.x = Math.sin(t * 1.1) * 0.04;
              rig.head.rotation.y = 0;
              rig.head.rotation.z = 0;
            }
          }
        }

        const clickGap = workingAgentsNearby > 1 ? 58 + Math.random() * 54 : 74 + Math.random() * 72;
        if (closestWorkingAgentDist < 15.5 && now - lastAgentClickRef.current > clickGap) {
          lastAgentClickRef.current = now;
          const falloff = Math.max(0, 1 - closestWorkingAgentDist / 15.5);
          const vol = Math.min(0.85, 0.16 + Math.pow(falloff, 1.35) * 0.68);
          soundEngine.playKeyClick(vol);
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
              1.38 + (seatItem ? getSeatHeight(seatItem.kind) - 0.34 : 0),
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

        if (inhaling) {
          const charge = isSelf
            ? Math.min(1, (now - smokingLocalRef.current.startedAt) / 2000)
            : 0.7;
          if (rig.rightArm) {
            rig.rightArm.rotation.x = -1.75;
            rig.rightArm.rotation.z = -0.32;
          }
          rig.bodyPivot.rotation.x = -0.1 - charge * 0.1;
          rig.emberMat.emissiveIntensity = 2.5 + charge * 4.5 + Math.sin(t * 25) * 0.8;
          if (Math.random() < 0.18 && particlesRef.current.length < 110) {
            const wispMat = new THREE.MeshBasicMaterial({
              color: 0xe2e8f0,
              transparent: true,
              opacity: 0.28,
              depthWrite: false,
            });
            const wisp = new THREE.Mesh(SHARED_SMOKE_GEO, wispMat);
            wisp.scale.setScalar(0.32);
            wisp.position.set(
              rig.root.position.x + (Math.random() - 0.5) * 0.1,
              1.45 + (seatItem ? getSeatHeight(seatItem.kind) - 0.35 : 0),
              rig.root.position.z + (Math.random() - 0.5) * 0.1,
            );
            scene.add(wisp);
            particlesRef.current.push({
              mesh: wisp,
              mat: wispMat,
              vx: (Math.random() - 0.5) * 0.18,
              vy: 0.72,
              vz: (Math.random() - 0.5) * 0.18,
              grow: 1.4,
              spin: 0,
              age: 0,
              maxAge: 0.82,
              initialOpacity: 0.28,
            });
          }
        } else {
          if (rig.rightArm) rig.rightArm.rotation.z = 0;
          rig.bodyPivot.rotation.x = moving ? 0.08 : 0;
        }

        const attentiveStand = Boolean(listenerTarget && seatItem && !moving);
        if (seatItem && !attentiveStand) {
          const seatY = getSeatHeight(seatItem.kind);
          rig.bodyPivot.position.y = seatY - 0.34;
          if (rig.leftLeg) rig.leftLeg.rotation.x = -1.42;
          if (rig.rightLeg) rig.rightLeg.rotation.x = -1.42;
          if (shouting && !inhaling) {
            if (rig.leftArm) rig.leftArm.rotation.x = -1.45 + Math.sin(t * 16) * 0.45;
            if (rig.rightArm) rig.rightArm.rotation.x = -1.45 - Math.sin(t * 16) * 0.45;
          } else {
            if (rig.leftArm) rig.leftArm.rotation.x = -0.35;
            if (rig.rightArm && !inhaling) rig.rightArm.rotation.x = -0.35;
          }
        } else if (moving) {
          const stride = Math.sin(t * 14) * 0.62;
          if (rig.leftLeg) rig.leftLeg.rotation.x = stride;
          if (rig.rightLeg) rig.rightLeg.rotation.x = -stride;
          if (rig.leftArm) rig.leftArm.rotation.x = -stride * 0.72;
          if (rig.rightArm && !inhaling) rig.rightArm.rotation.x = stride * 0.72;
          rig.bodyPivot.position.y = Math.abs(Math.sin(t * 14)) * 0.065;
        } else if (shouting && !inhaling) {
          if (rig.leftLeg) rig.leftLeg.rotation.x *= 0.82;
          if (rig.rightLeg) rig.rightLeg.rotation.x *= 0.82;
          if (rig.leftArm) rig.leftArm.rotation.x = -1.5 + Math.sin(t * 17) * 0.48;
          if (rig.rightArm) rig.rightArm.rotation.x = -1.5 - Math.sin(t * 17) * 0.48;
          rig.bodyPivot.position.y = Math.abs(Math.sin(t * 12)) * 0.05;
        } else {
          if (rig.leftLeg) rig.leftLeg.rotation.x *= 0.82;
          if (rig.rightLeg) rig.rightLeg.rotation.x *= 0.82;
          if (rig.leftArm) rig.leftArm.rotation.x *= 0.82;
          if (rig.rightArm && !inhaling) rig.rightArm.rotation.x *= 0.82;
          rig.bodyPivot.position.y = (attentiveStand ? 0.14 : 0) + Math.sin(t * 2.2) * 0.016;
        }

        if (rig.pttRing.visible || (isSelf && isSelfTalking)) {
          rig.pttRing.visible = true;
          rig.pttRing.scale.setScalar(1 + Math.sin(t * 10) * 0.16);
        } else {
          rig.pttRing.visible = false;
        }

        const labelEl = playerLabelElsRef.current.get(avatar.id);
        if (labelEl) {
          const labelY = 2.02 + (seatItem && !attentiveStand ? getSeatHeight(seatItem.kind) - 0.34 : 0);
          projectLabel(labelEl, rig.root.position.x, labelY, rig.root.position.z);
        }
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
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.y += p.spin * dt;
        const scale = Math.max(0.05, 1 + p.grow * progress);
        p.mesh.scale.setScalar(scale);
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

      renderer.render(scene, camera);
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
      worldRef.current?.dispose();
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
      shadowTex.dispose();
      envTarget.dispose();
      pmrem.dispose();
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
