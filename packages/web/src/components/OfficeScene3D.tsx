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
  type BuiltOfficeWorld,
  WORLD_SCALE,
  type WorldLabelAnchor,
  buildOfficeWorld3D,
  createSoftShadowTexture,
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
  readonly bodyPivot: THREE.Group;
  readonly headPivot: THREE.Group;
  readonly mouth: THREE.Mesh;
  readonly leftLeg: THREE.Group;
  readonly rightLeg: THREE.Group;
  readonly leftArm: THREE.Group;
  readonly rightArm: THREE.Group;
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

function createPlayerRig(
  avatar: AvatarState,
  isSelf: boolean,
  shadowTex: THREE.CanvasTexture,
): PlayerMeshRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.22, 1.22),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const color = new THREE.Color(avatar.color);
  const darkerHoodie = color.clone().multiplyScalar(0.84);
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x191a20, roughness: 0.68 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x27272f, roughness: 0.72 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.4 });
  const shoeUpperMat = new THREE.MeshStandardMaterial({ color: 0x2c2e38, roughness: 0.42 });
  const hoodieMat = new THREE.MeshStandardMaterial({ color, roughness: 0.56 });
  const pocketMat = new THREE.MeshStandardMaterial({ color: darkerHoodie, roughness: 0.6 });
  const cordMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.7 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf6cdb0, roughness: 0.52 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x261a14, roughness: 0.62 });

  const makeLeg = (sx: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 0.54, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.38, 12), pantsMat);
    thigh.position.y = -0.2;
    pivot.add(thigh);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.068, 0.07, 10), cuffMat);
    cuff.position.y = -0.4;
    pivot.add(cuff);
    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), shoeUpperMat);
    upper.scale.set(0.95, 0.62, 1.42);
    upper.position.set(0, -0.46, 0.045);
    pivot.add(upper);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.042, 0.31), soleMat);
    sole.position.set(0, -0.5, 0.045);
    pivot.add(sole);
    return pivot;
  };

  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);
  bodyPivot.add(leftLeg, rightLeg);

  const torsoPts = [
    new THREE.Vector2(0.0, 0.5),
    new THREE.Vector2(0.22, 0.51),
    new THREE.Vector2(0.275, 0.62),
    new THREE.Vector2(0.28, 0.94),
    new THREE.Vector2(0.24, 1.12),
    new THREE.Vector2(0.15, 1.18),
    new THREE.Vector2(0.0, 1.19),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 20), hoodieMat);
  bodyPivot.add(torso);

  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.036, 8, 18), pocketMat);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.54;
  bodyPivot.add(hem);

  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), pocketMat);
  pocket.position.set(0, 0.68, 0.24);
  bodyPivot.add(pocket);

  const hood = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.072, 10, 18), hoodieMat);
  hood.rotation.x = Math.PI / 2;
  hood.position.set(0, 1.16, -0.04);
  bodyPivot.add(hood);

  for (const dx of [-0.06, 0.06]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.2, 6), cordMat);
    cord.position.set(dx, 1.04, 0.245);
    bodyPivot.add(cord);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.44, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.16, 12), skinMat);
  neck.position.y = -0.22;
  headPivot.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.275, 22, 18), skinMat);
  head.scale.set(1.03, 0.98, 1.0);
  headPivot.add(head);

  for (const ex of [-0.27, 0.27]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), skinMat);
    ear.scale.set(0.55, 0.9, 0.8);
    ear.position.set(ex, -0.01, 0);
    headPivot.add(ear);
  }

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.292, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hairCap.position.set(0, 0.03, -0.025);
  hairCap.rotation.x = -0.22;
  headPivot.add(hairCap);

  for (let b = 0; b < 5; b += 1) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 8), hairMat);
    const a = -0.62 + b * 0.31;
    tuft.position.set(Math.sin(a) * 0.23, 0.16, Math.cos(a) * 0.22);
    tuft.rotation.set(0.55, a, (b - 2) * 0.12);
    headPivot.add(tuft);
  }

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.1 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const ex of [-0.095, 0.095]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), eyeMat);
    eye.position.set(ex, 0.01, 0.248);
    headPivot.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), glintMat);
    glint.position.set(ex + 0.012, 0.022, 0.278);
    headPivot.add(glint);
  }

  const mouth = new THREE.Mesh(
    new THREE.SphereGeometry(0.058, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.5 }),
  );
  mouth.scale.set(1.25, 0.9, 0.45);
  mouth.position.set(0, -0.095, 0.252);
  mouth.visible = false;
  headPivot.add(mouth);

  const cigarette = new THREE.Group();
  const cigPaper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.25, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }),
  );
  cigPaper.rotation.x = Math.PI / 2;
  cigPaper.position.z = 0.14;
  cigarette.add(cigPaper);

  const cigFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.08, 8),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 }),
  );
  cigFilter.rotation.x = Math.PI / 2;
  cigFilter.position.z = 0.04;
  cigarette.add(cigFilter);

  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff5500,
    emissive: 0xff4500,
    emissiveIntensity: 2.5,
  });
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), emberMat);
  ember.position.z = 0.27;
  cigarette.add(ember);

  cigarette.position.set(0.06, -0.1, 0.24);
  cigarette.visible = false;
  headPivot.add(cigarette);

  bodyPivot.add(headPivot);

  const makeArm = (sx: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 1.09, 0);
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), hoodieMat);
    pivot.add(shoulder);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.064, 0.34, 10), hoodieMat);
    sleeve.position.y = -0.18;
    pivot.add(sleeve);
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.058, 0.05, 8), pocketMat);
    wrist.position.y = -0.35;
    pivot.add(wrist);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), skinMat);
    hand.position.y = -0.41;
    pivot.add(hand);
    return pivot;
  };

  const leftArm = makeArm(-0.33);
  const rightArm = makeArm(0.33);
  bodyPivot.add(leftArm, rightArm);

  const selfRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.54, 28),
    new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isSelf ? 0.72 : 0.22,
    }),
  );
  selfRing.rotation.x = -Math.PI / 2;
  selfRing.position.y = 0.04;
  root.add(selfRing);

  const pttRing = new THREE.Mesh(
    new THREE.RingGeometry(0.58, 0.72, 28),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    }),
  );
  pttRing.rotation.x = -Math.PI / 2;
  pttRing.position.y = 0.055;
  pttRing.visible = false;
  root.add(pttRing);

  const wx = toWorldX(avatar.x);
  const wz = toWorldZ(avatar.y);
  root.position.set(wx, 0, wz);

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
  };
}

function facingToAngle(facing: Facing): number {
  switch (facing) {
    case "down":
      return 0;
    case "up":
      return Math.PI;
    case "right":
      return Math.PI / 2;
    case "left":
      return -Math.PI / 2;
  }
}

function disposeGroup(group: THREE.Object3D, keepTexture?: THREE.Texture | null): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !geos.has(obj.geometry)) {
        geos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of list) {
        if (mats.has(mat)) continue;
        mats.add(mat);
        if ("map" in mat && mat.map instanceof THREE.Texture && mat.map !== keepTexture) {
          mat.map.dispose();
        }
        if ("emissiveMap" in mat && mat.emissiveMap instanceof THREE.Texture) {
          mat.emissiveMap.dispose();
        }
        mat.dispose();
      }
    }
  });
}

function createLabelElement(anchor: WorldLabelAnchor): HTMLDivElement {
  const el = document.createElement("div");
  el.className = "world-tag";
  if (anchor.kind === "room" || anchor.kind === "subagent") {
    el.classList.add("world-tag-room");
    if (anchor.color) {
      el.style.background = `${anchor.color}2e`;
      el.style.boxShadow = `0 4px 16px rgba(0,0,0,0.5), inset 0 0 0 1px ${anchor.color}88`;
      el.style.color = "#ffffff";
    }
    if (anchor.kind === "subagent") {
      el.style.fontSize = "11.5px";
    }
    el.textContent = anchor.text;
  } else if (anchor.kind === "status") {
    el.classList.add("world-tag-status", anchor.statusClass ?? "is-idle");
    const dot = document.createElement("span");
    dot.className = "dot";
    const span = document.createElement("span");
    span.textContent = anchor.text;
    el.appendChild(dot);
    el.appendChild(span);
  } else {
    el.classList.add("world-tag-portal");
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
  const worldRef = useRef<BuiltOfficeWorld | null>(null);
  const shadowTexRef = useRef<THREE.CanvasTexture | null>(null);
  const playerRigsRef = useRef(new Map<string, PlayerMeshRig>());
  const furnitureMeshesRef = useRef(new Map<string, THREE.Group>());
  const worldLabelElsRef = useRef(new Map<string, HTMLDivElement>());
  const playerLabelElsRef = useRef(new Map<string, HTMLDivElement>());
  const ghostRef = useRef<THREE.Group | null>(null);
  const hoveredDeleteIdRef = useRef<string | null>(null);
  const savedEmissivesRef = useRef<SavedEmissive[]>([]);
  const collidersRef = useRef(buildOfficeColliders(props.layout, props.furniture));
  const particlesRef = useRef<Particle[]>([]);
  const beamsRef = useRef<TeleportBeam[]>([]);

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
            mat.emissiveIntensity = 0.72;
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

  const spawnShoutWave = (worldX: number, worldY: number, worldZ: number, yaw: number, colorStr: string) => {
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
    const arc = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.16, 16, 1, -0.8, 1.6), mat);
    arc.position.set(worldX + dirX * 0.36, worldY, worldZ + dirZ * 0.36);
    arc.rotation.y = yaw;
    scene.add(arc);
    particlesRef.current.push({
      mesh: arc,
      mat,
      vx: dirX * 2.1,
      vy: 0.45,
      vz: dirZ * 2.1,
      grow: 2.4,
      spin: 0,
      age: 0,
      maxAge: 0.48,
      initialOpacity: 0.78,
    });
  };

  const spawnSmokeCloud = (worldX: number, worldZ: number, intensity: number) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const count = Math.round(14 + intensity * 20);
    for (let i = 0; i < count; i += 1) {
      const radius = 0.13 + Math.random() * 0.15;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xf1f5f9 : 0xcbd5e1,
        transparent: true,
        opacity: 0.4 + Math.random() * 0.2,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 8), mat);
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
        grow: 1.7 + Math.random() * 1.2,
        spin: (Math.random() - 0.5) * 1.5,
        age: 0,
        maxAge: 1.8 + Math.random() * 0.9,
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
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18 + r * 0.06, 0.04, 8, 20), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(worldX, 1.56 + r * 0.18, worldZ);
      scene.add(ring);
      particlesRef.current.push({
        mesh: ring,
        mat,
        vx: (Math.random() - 0.5) * 0.2,
        vy: 1.2 + r * 0.2,
        vz: (Math.random() - 0.5) * 0.2,
        grow: 2.6,
        spin: 0.5,
        age: 0,
        maxAge: 2.2 + r * 0.25,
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
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.5, 24), ringMat);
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
      new THREE.CylinderGeometry(0.4, 0.54, 4.0, 16, 1, true),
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
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!scene || !renderer) return;
    if (worldRef.current) {
      scene.remove(worldRef.current.root);
      worldRef.current.dispose();
    }
    const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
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
        disposeGroup(mesh);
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
      disposeGroup(ghostRef.current);
      ghostRef.current = null;
    }
    if (props.buildMode && props.buildTool !== "delete") {
      const ghost = createFurnitureMesh(props.buildTool);
      ghost.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false;
          obj.receiveShadow = false;
          const oldMats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of oldMats) {
            mat.dispose();
          }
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
          ringMat.opacity = isSelf ? 0.72 : 0.22;
          const el = playerLabelElsRef.current.get(avatar.id);
          if (el) {
            el.className = `world-tag world-tag-player ${isSelf ? "is-self" : ""}`;
            el.style.color = isSelf ? "" : avatar.color;
          }
        }

        if (avatar.id === selfId) {
          if (!localPosRef.current) {
            localPosRef.current = {
              x: avatar.x,
              y: avatar.y,
              vx: 0,
              vy: 0,
              facing: avatar.facing,
              angle: facingToAngle(avatar.facing),
              sittingOnId: avatar.sittingOnId ?? null,
              seatRotation: avatar.seatRotation ?? null,
            };
            cameraTargetRef.current.set(toWorldX(avatar.x), 0, toWorldZ(avatar.y));
          } else {
            const dist = Math.hypot(
              avatar.x - localPosRef.current.x,
              avatar.y - localPosRef.current.y,
            );
            if (dist > 140 && keysRef.current.size === 0) {
              spawnTeleportFx(
                toWorldX(localPosRef.current.x),
                toWorldZ(localPosRef.current.y),
                0xa78bfa,
              );
              localPosRef.current.x = avatar.x;
              localPosRef.current.y = avatar.y;
              localPosRef.current.vx = 0;
              localPosRef.current.vy = 0;
              localPosRef.current.sittingOnId = avatar.sittingOnId ?? null;
              localPosRef.current.seatRotation = avatar.seatRotation ?? null;
              spawnTeleportFx(toWorldX(avatar.x), toWorldZ(avatar.y), 0x38bdf8);
              cameraFollowSelfRef.current = true;
            }
          }
        }
      }

      for (const [id, rig] of rigs) {
        if (!activeIds.has(id)) {
          scene.remove(rig.root);
          disposeGroup(rig.root, shadowTex);
          rigs.delete(id);
          const el = playerLabelElsRef.current.get(id);
          if (el) {
            el.remove();
            playerLabelElsRef.current.delete(id);
          }
        }
      }
    };

    syncAvatarsFromStore();
    return props.avatarStore.subscribe(syncAvatarsFromStore);
  }, [props.avatarStore, props.selfId]);

  useEffect(() => {
    const isTyping = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
    };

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
      propsRef.current.soundEngine.unlock();
      if (isTyping(e.target)) return;
      if (e.code === "KeyR" && propsRef.current.buildMode && !e.repeat) {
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
          const resolved = resolveCircleCollisions(
            localPosRef.current.x,
            localPosRef.current.y,
            16,
            collidersRef.current,
          );
          localPosRef.current.x = resolved.x;
          localPosRef.current.y = resolved.y;
          propsRef.current.onMoveSelf(
            Math.round(resolved.x),
            Math.round(resolved.y),
            localPosRef.current.facing,
          );
        }
        return;
      }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        smokingLocalRef.current = { active: true, startedAt: performance.now() };
        propsRef.current.onSmokeState(true);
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
    scene.background = new THREE.Color(0x0d171c);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      280,
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.62;

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x262922, 0.68);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff3df, 1.55);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 160;
    const shadowBound = 58;
    sun.shadow.camera.left = -shadowBound;
    sun.shadow.camera.right = shadowBound;
    sun.shadow.camera.top = shadowBound;
    sun.shadow.camera.bottom = -shadowBound;
    sun.shadow.bias = -0.0004;
    const totalCX = (propsRef.current.layout.width * WORLD_SCALE) / 2;
    const totalCZ = (propsRef.current.layout.height * WORLD_SCALE) / 2;
    sun.position.set(totalCX - 22, 38, totalCZ + 26);
    sun.target.position.set(totalCX, 0, totalCZ);
    scene.add(sun);
    scene.add(sun.target);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.36);
    rim.position.set(totalCX - 28, 18, totalCZ - 28);
    scene.add(rim);

    const shadowTex = createSoftShadowTexture();
    shadowTexRef.current = shadowTex;

    const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    const built = buildOfficeWorld3D(propsRef.current.layout, maxAniso);
    worldRef.current = built;
    scene.add(built.root);
    rebuildWorldLabels(built);

    for (const item of propsRef.current.furniture) {
      const mesh = createFurnitureMesh(item.kind);
      mesh.position.set(toWorldX(item.x), 0, toWorldZ(item.y));
      mesh.rotation.y = item.rotation;
      scene.add(mesh);
      furnitureMeshesRef.current.set(item.id, mesh);
    }

    const layer = labelLayerRef.current;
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

    renderer.shadowMap.needsUpdate = true;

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

      const { layout, onMoveSelf, onEnterConnectTile } = propsRef.current;
      const destLayoutX = Math.max(24, Math.min(layout.width - 24, toLayoutX(hit.x)));
      const destLayoutY = Math.max(24, Math.min(layout.height - 24, toLayoutY(hit.z)));

      const d = layout.newRoomDoor.rect;
      if (
        destLayoutX >= d.x &&
        destLayoutX <= d.x + d.w &&
        destLayoutY >= d.y &&
        destLayoutY <= d.y + d.h
      ) {
        onEnterConnectTile();
        return;
      }

      const resolved = resolveCircleCollisions(destLayoutX, destLayoutY, 14, collidersRef.current);
      const fromWX = toWorldX(localPosRef.current.x);
      const fromWZ = toWorldZ(localPosRef.current.y);
      const toWX = toWorldX(resolved.x);
      const toWZ = toWorldZ(resolved.y);

      spawnTeleportFx(fromWX, fromWZ, 0xa78bfa);
      spawnTeleportFx(toWX, toWZ, 0x38bdf8);

      localPosRef.current.x = resolved.x;
      localPosRef.current.y = resolved.y;
      localPosRef.current.vx = 0;
      localPosRef.current.vy = 0;
      localPosRef.current.sittingOnId = null;
      localPosRef.current.seatRotation = null;
      cameraFollowSelfRef.current = true;
      onMoveSelf(Math.round(resolved.x), Math.round(resolved.y), localPosRef.current.facing);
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
      if (projVec.z > 1) {
        el.style.display = "none";
        return;
      }
      const sx = Math.round((projVec.x * 0.5 + 0.5) * viewW);
      const sy = Math.round((-projVec.y * 0.5 + 0.5) * viewH);
      el.style.display = "";
      el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
    };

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

      if (pos && cameraFollowSelfRef.current) {
        const targetWX = toWorldX(pos.x);
        const targetWZ = toWorldZ(pos.y);
        cameraTargetRef.current.x += (targetWX - cameraTargetRef.current.x) * Math.min(1, dt * 8);
        cameraTargetRef.current.z += (targetWZ - cameraTargetRef.current.z) * Math.min(1, dt * 8);
      }

      const zScale = zoomRef.current;
      camera.position.set(
        cameraTargetRef.current.x + 12.2 * zScale,
        15.8 * zScale,
        cameraTargetRef.current.z + 14.8 * zScale,
      );
      camera.lookAt(cameraTargetRef.current);
      camera.updateMatrixWorld();

      const world = worldRef.current;
      if (world) {
        const closestCarDist = world.exterior.updateCars(
          dt,
          cameraTargetRef.current.x,
          cameraTargetRef.current.z,
        );
        soundEngine.updateTraffic(closestCarDist);

        world.newRoomSpinner.rotation.y = t * 1.5;
        world.newRoomSpinner.position.y = 1.45 + Math.sin(t * 2.8) * 0.14;

        for (const [zid, mat] of world.zoneFloorMats) {
          mat.opacity = zid === activeZoneId ? 0.2 + Math.sin(t * 4.2) * 0.04 : 0.04;
        }

        let activeZoneWorking = false;
        for (const rig of world.agentRigs) {
          const isWorking =
            rig.status === "running" || rig.status === "starting" || rig.status === "preparing";
          const isCompleted = rig.status === "completed";
          const isWaiting = rig.status === "waiting" || rig.status === "queued";

          if (rig.brandEmblem) {
            rig.brandEmblem.rotation.y = t * (isWorking ? 2.4 : 0.8);
            rig.brandEmblem.position.y = 0.58 + Math.sin(t * 2.8) * 0.04;
          }

          if (isWorking) {
            if (rig.zoneId === activeZoneId) activeZoneWorking = true;
            rig.leftArm.rotation.x = -1.15 + Math.sin(t * 20) * 0.24;
            rig.rightArm.rotation.x = -1.15 + Math.sin(t * 20 + Math.PI) * 0.24;
            rig.head.rotation.y = Math.sin(t * 4) * 0.22;
            rig.head.rotation.x = 0.12 + Math.sin(t * 8) * 0.05;
            rig.root.position.y = 0.58 + Math.abs(Math.sin(t * 10)) * 0.02;
            for (const mat of rig.monitorMaterials) {
              mat.emissiveIntensity = 0.88 + Math.sin(t * 12) * 0.18;
            }
            if (rig.workHalo) {
              rig.workHalo.rotation.y = t * 2.4;
              rig.workHalo.position.y = 2.38 + Math.sin(t * 4) * 0.07;
            }
          } else if (isCompleted) {
            rig.leftArm.rotation.x = -0.5 + Math.sin(t * 3.2) * 0.14;
            rig.rightArm.rotation.x = -0.5 - Math.sin(t * 3.2) * 0.14;
            rig.head.rotation.y = Math.sin(t * 1.6) * 0.14;
            rig.head.rotation.x = -0.04;
            rig.root.position.y = 0.58 + Math.sin(t * 3) * 0.025;
            if (rig.doneRing) {
              rig.doneRing.scale.setScalar(1 + Math.sin(t * 3.6) * 0.07);
            }
          } else if (isWaiting) {
            rig.leftArm.rotation.x = -0.65;
            rig.rightArm.rotation.x = -0.65;
            rig.head.rotation.y = Math.sin(t * 2) * 0.3;
            rig.head.rotation.x = 0;
          } else {
            rig.leftArm.rotation.x = -0.35;
            rig.rightArm.rotation.x = -0.35;
            rig.head.rotation.x = 0.04 + Math.sin(t * 1.1) * 0.04;
            rig.head.rotation.y = 0;
            rig.root.position.y = 0.58 + Math.sin(t * 1.1) * 0.014;
          }
        }

        if (activeZoneWorking && now - lastAgentClickRef.current > 130 + Math.random() * 110) {
          lastAgentClickRef.current = now;
          soundEngine.playKeyClick(0.32);
        }

        for (const anchor of world.labels) {
          const el = worldLabelElsRef.current.get(anchor.id);
          if (el) {
            projectLabel(el, anchor.x, anchor.y, anchor.z);
          }
        }
      }

      for (const avatar of avatarStore.values()) {
        const rig = playerRigsRef.current.get(avatar.id);
        if (!rig) continue;
        const isSelf = avatar.id === selfId;
        const sittingId = isSelf && pos ? pos.sittingOnId : avatar.sittingOnId;
        const seatRot = isSelf && pos ? pos.seatRotation : avatar.seatRotation;
        const seatItem = sittingId ? furniture.find((f) => f.id === sittingId) ?? null : null;
        const shouting = isSelf
          ? isSelfTyping || isSelfTalking
          : Boolean(avatar.typing);

        if (isSelf && pos) {
          rig.root.position.x = toWorldX(pos.x);
          rig.root.position.z = toWorldZ(pos.y);
          rig.bodyPivot.rotation.y = sittingId && seatRot !== null ? seatRot : pos.angle;
        } else {
          rig.root.position.x += (rig.targetX - rig.root.position.x) * Math.min(1, dt * 12);
          rig.root.position.z += (rig.targetZ - rig.root.position.z) * Math.min(1, dt * 12);
          if (sittingId && seatRot !== null) {
            rig.bodyPivot.rotation.y = seatRot;
          } else {
            const mvx = rig.root.position.x - rig.lastX;
            const mvz = rig.root.position.z - rig.lastZ;
            if (Math.hypot(mvx, mvz) > 0.01) {
              rig.bodyPivot.rotation.y = Math.atan2(mvx, mvz);
            }
          }
        }

        const speedDist = Math.hypot(
          rig.root.position.x - rig.lastX,
          rig.root.position.z - rig.lastZ,
        );
        const moving = !sittingId && (isSelf ? selfMoving : speedDist > 0.012);
        rig.lastX = rig.root.position.x;
        rig.lastZ = rig.root.position.z;

        const inhaling = isSelf ? smokingLocalRef.current.active : avatar.smoking;
        rig.cigarette.visible = inhaling;
        rig.mouth.visible = shouting && !inhaling;

        if (shouting && !inhaling) {
          const pulse = Math.abs(Math.sin(t * 18));
          rig.mouth.scale.set(1.2 + pulse * 0.35, 0.55 + pulse * 1.15, 0.45);
          rig.headPivot.rotation.x = -0.18 - pulse * 0.14;
          rig.headPivot.rotation.y = Math.sin(t * 9) * 0.16;
          if (now - rig.lastShoutAt > 240) {
            rig.lastShoutAt = now;
            spawnShoutWave(
              rig.root.position.x,
              1.38 + (seatItem ? getSeatHeight(seatItem.kind) - 0.34 : 0),
              rig.root.position.z,
              rig.bodyPivot.rotation.y,
              rig.color,
            );
          }
        } else {
          rig.headPivot.rotation.x *= 0.84;
          rig.headPivot.rotation.y *= 0.84;
        }

        if (inhaling) {
          const charge = isSelf
            ? Math.min(1, (now - smokingLocalRef.current.startedAt) / 2000)
            : 0.7;
          rig.rightArm.rotation.x = -1.75;
          rig.rightArm.rotation.z = -0.32;
          rig.bodyPivot.rotation.x = -0.1 - charge * 0.1;
          rig.emberMat.emissiveIntensity = 2.5 + charge * 4.5 + Math.sin(t * 25) * 0.8;
          if (Math.random() < 0.22) {
            const wispMat = new THREE.MeshBasicMaterial({
              color: 0xe2e8f0,
              transparent: true,
              opacity: 0.28,
              depthWrite: false,
            });
            const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), wispMat);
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
              maxAge: 0.85,
              initialOpacity: 0.28,
            });
          }
        } else {
          rig.rightArm.rotation.z = 0;
          rig.bodyPivot.rotation.x = moving ? 0.08 : 0;
        }

        if (seatItem) {
          const seatY = getSeatHeight(seatItem.kind);
          rig.bodyPivot.position.y = seatY - 0.34;
          rig.leftLeg.rotation.x = -1.42;
          rig.rightLeg.rotation.x = -1.42;
          if (shouting && !inhaling) {
            rig.leftArm.rotation.x = -1.45 + Math.sin(t * 16) * 0.45;
            rig.rightArm.rotation.x = -1.45 - Math.sin(t * 16) * 0.45;
          } else {
            rig.leftArm.rotation.x = -0.35;
            if (!inhaling) rig.rightArm.rotation.x = -0.35;
          }
        } else if (moving) {
          const stride = Math.sin(t * 14) * 0.65;
          rig.leftLeg.rotation.x = stride;
          rig.rightLeg.rotation.x = -stride;
          rig.leftArm.rotation.x = -stride * 0.75;
          if (!inhaling) {
            rig.rightArm.rotation.x = stride * 0.75;
          }
          rig.bodyPivot.position.y = Math.abs(Math.sin(t * 14)) * 0.07;
        } else if (shouting && !inhaling) {
          rig.leftLeg.rotation.x *= 0.82;
          rig.rightLeg.rotation.x *= 0.82;
          rig.leftArm.rotation.x = -1.6 + Math.sin(t * 17) * 0.5;
          rig.rightArm.rotation.x = -1.6 - Math.sin(t * 17) * 0.5;
          rig.bodyPivot.position.y = Math.abs(Math.sin(t * 12)) * 0.055;
        } else {
          rig.leftLeg.rotation.x *= 0.82;
          rig.rightLeg.rotation.x *= 0.82;
          rig.leftArm.rotation.x *= 0.82;
          if (!inhaling) {
            rig.rightArm.rotation.x *= 0.82;
          }
          rig.bodyPivot.position.y = Math.sin(t * 2.2) * 0.016;
        }

        if (rig.pttRing.visible || (isSelf && isSelfTalking)) {
          rig.pttRing.visible = true;
          rig.pttRing.scale.setScalar(1 + Math.sin(t * 10) * 0.16);
        } else {
          rig.pttRing.visible = false;
        }

        const labelEl = playerLabelElsRef.current.get(avatar.id);
        if (labelEl) {
          const labelY = 2.08 + (seatItem ? getSeatHeight(seatItem.kind) - 0.34 : 0);
          projectLabel(labelEl, rig.root.position.x, labelY, rig.root.position.z);
        }
      }

      const aliveParticles: Particle[] = [];
      for (const p of particlesRef.current) {
        p.age += dt;
        if (p.age >= p.maxAge) {
          scene.remove(p.mesh);
          p.mesh.geometry.dispose();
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
          scene.remove(b.ring);
          scene.remove(b.pillar);
          b.ring.geometry.dispose();
          b.ringMat.dispose();
          b.pillar.geometry.dispose();
          b.pillarMat.dispose();
          continue;
        }
        const progress = b.age / b.maxAge;
        b.ring.scale.setScalar(1 + progress * 3.4);
        b.ringMat.opacity = 0.9 * (1 - progress);
        b.pillar.scale.set(1 - progress * 0.7, 1 + progress * 0.4, 1 - progress * 0.7);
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
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("dblclick", onDoubleClick);
      renderer.domElement.removeEventListener("contextmenu", onContextMenu);
      renderer.domElement.removeEventListener("wheel", onWheel);
      clearDeleteHighlight();
      envTarget.dispose();
      pmrem.dispose();
      shadowTex.dispose();
      worldRef.current?.dispose();
      for (const mesh of furnitureMeshesRef.current.values()) {
        disposeGroup(mesh);
      }
      furnitureMeshesRef.current.clear();
      for (const el of worldLabelElsRef.current.values()) el.remove();
      worldLabelElsRef.current.clear();
      for (const el of playerLabelElsRef.current.values()) el.remove();
      playerLabelElsRef.current.clear();
      renderer.dispose();
      rendererRef.current = null;
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      playerRigsRef.current.clear();
      particlesRef.current = [];
      beamsRef.current = [];
    };
  }, []);

  return (
    <div
      className="stage-wrap"
      ref={containerRef}
      style={{
        cursor: props.buildMode
          ? props.buildTool === "delete"
            ? "pointer"
            : "crosshair"
          : "grab",
      }}
    >
      <div className="world-labels" ref={labelLayerRef} />
    </div>
  );
});
