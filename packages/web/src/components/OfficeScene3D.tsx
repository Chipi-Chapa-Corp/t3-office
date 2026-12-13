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
import { buildOfficeColliders, resolveCircleCollisions } from "../lib/collisions.ts";
import { createFurnitureMesh } from "../lib/furniture3d.ts";
import {
  type BuiltOfficeWorld,
  WORLD_SCALE,
  buildOfficeWorld3D,
  createSoftShadowTexture,
  createTextSprite,
  toLayoutX,
  toLayoutY,
  toWorldX,
  toWorldZ,
} from "../lib/office3dBuilder.ts";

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
  readonly selfId: string | null;
  readonly activeZoneId: string | null;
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
  readonly onSmokeState: (inhaling: boolean, intensity?: number) => void;
  readonly onEnterNewRoomDoor: () => void;
}

interface PlayerMeshRig {
  readonly root: THREE.Group;
  readonly bodyPivot: THREE.Group;
  readonly leftLeg: THREE.Group;
  readonly rightLeg: THREE.Group;
  readonly leftArm: THREE.Group;
  readonly rightArm: THREE.Group;
  readonly cigarette: THREE.Group;
  readonly emberMat: THREE.MeshStandardMaterial;
  readonly emberLight: THREE.PointLight;
  readonly pttRing: THREE.Mesh;
  readonly selfRing: THREE.Mesh;
  targetX: number;
  targetZ: number;
  lastX: number;
  lastZ: number;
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

function createPlayerRig(
  avatar: AvatarState,
  isSelf: boolean,
  shadowTex: THREE.CanvasTexture,
): PlayerMeshRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const color = new THREE.Color(avatar.color);
  const pantsMat = new THREE.MeshPhysicalMaterial({ color: 0x1e293b, roughness: 0.55 });
  const shoeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    clearcoat: 0.3,
  });
  const hoodieMat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.38,
    clearcoat: 0.2,
  });
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6cdb0,
    roughness: 0.45,
    clearcoat: 0.15,
  });
  const hairMat = new THREE.MeshPhysicalMaterial({ color: 0x2c1f19, roughness: 0.55 });

  const makeLeg = (sx: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 0.52, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 8, 12), pantsMat);
    leg.position.y = -0.22;
    leg.castShadow = true;
    pivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), shoeMat);
    shoe.scale.set(1, 0.65, 1.35);
    shoe.position.set(0, -0.44, 0.04);
    shoe.castShadow = true;
    pivot.add(shoe);
    return pivot;
  };

  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.34, 10, 18), hoodieMat);
  torso.position.set(0, 0.86, 0);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const hood = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.075, 10, 20), hoodieMat);
  hood.rotation.x = Math.PI / 2;
  hood.position.set(0, 1.15, -0.04);
  bodyPivot.add(hood);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 22, 18), skinMat);
  head.scale.set(1.04, 0.98, 1.0);
  head.position.set(0, 1.44, 0);
  head.castShadow = true;
  bodyPivot.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.285, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hair.position.set(0, 1.47, -0.02);
  hair.rotation.x = -0.2;
  hair.castShadow = true;
  bodyPivot.add(hair);

  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.1, clearcoat: 1 });
  for (const ex of [-0.095, 0.095]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), eyeMat);
    eye.position.set(ex, 1.44, 0.245);
    bodyPivot.add(eye);
  }

  const makeArm = (sx: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 1.08, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.28, 8, 12), hoodieMat);
    arm.position.y = -0.2;
    arm.castShadow = true;
    pivot.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), skinMat);
    hand.position.y = -0.39;
    pivot.add(hand);
    return pivot;
  };

  const leftArm = makeArm(-0.33);
  const rightArm = makeArm(0.33);
  bodyPivot.add(leftArm, rightArm);

  const cigarette = new THREE.Group();
  const cigPaper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.26, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }),
  );
  cigPaper.rotation.x = Math.PI / 2;
  cigPaper.position.z = 0.14;
  cigarette.add(cigPaper);

  const cigFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.085, 8),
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
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), emberMat);
  ember.position.z = 0.28;
  cigarette.add(ember);

  const emberLight = new THREE.PointLight(0xff6b2b, 0, 3.2);
  emberLight.position.set(0, 0.04, 0.32);
  cigarette.add(emberLight);

  cigarette.position.set(0.06, 1.33, 0.24);
  cigarette.visible = false;
  bodyPivot.add(cigarette);

  const selfRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.54, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isSelf ? 0.75 : 0.18,
    }),
  );
  selfRing.rotation.x = -Math.PI / 2;
  selfRing.position.y = 0.04;
  root.add(selfRing);

  const pttRing = new THREE.Mesh(
    new THREE.RingGeometry(0.58, 0.74, 32),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    }),
  );
  pttRing.rotation.x = -Math.PI / 2;
  pttRing.position.y = 0.06;
  pttRing.visible = false;
  root.add(pttRing);

  const nameSprite = createTextSprite(avatar.name, {
    bg: isSelf ? "rgba(2, 132, 199, 0.92)" : "rgba(15, 23, 42, 0.88)",
    border: isSelf ? "#7dd3fc" : "#475569",
    color: "#f8fafc",
    fontSize: 22,
    scaleY: 0.42,
  });
  nameSprite.position.set(0, 2.18, 0);
  root.add(nameSprite);

  const wx = toWorldX(avatar.x);
  const wz = toWorldZ(avatar.y);
  root.position.set(wx, 0, wz);

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    cigarette,
    emberMat,
    emberLight,
    pttRing,
    selfRing,
    targetX: wx,
    targetZ: wz,
    lastX: wx,
    lastZ: wz,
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

function disposeGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if ("map" in mat && mat.map instanceof THREE.Texture) {
          mat.map.dispose();
        }
        mat.dispose();
      }
    }
  });
}

export const OfficeScene3D = memo(function OfficeScene3D(props: OfficeScene3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const worldRef = useRef<BuiltOfficeWorld | null>(null);
  const shadowTexRef = useRef<THREE.CanvasTexture | null>(null);
  const playerRigsRef = useRef(new Map<string, PlayerMeshRig>());
  const furnitureMeshesRef = useRef(new Map<string, THREE.Group>());
  const ghostRef = useRef<THREE.Group | null>(null);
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
  } | null>(null);
  const keysRef = useRef(new Set<string>());
  const cameraTargetRef = useRef(new THREE.Vector3(16, 0, 18));
  const cameraFollowSelfRef = useRef(true);
  const zoomRef = useRef(1.0);
  const lastBroadcastRef = useRef(0);
  const doorTriggeredRef = useRef(false);

  const smokingLocalRef = useRef<{ active: boolean; startedAt: number }>({
    active: false,
    startedAt: 0,
  });
  const handledPuffsRef = useRef(new Set<number>());

  const spawnSmokeCloud = (worldX: number, worldZ: number, intensity: number) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const count = Math.round(16 + intensity * 24);
    for (let i = 0; i < count; i += 1) {
      const radius = 0.13 + Math.random() * 0.16;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xf1f5f9 : 0xcbd5e1,
        transparent: true,
        opacity: 0.42 + Math.random() * 0.22,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 10), mat);
      mesh.position.set(
        worldX + (Math.random() - 0.5) * 0.32,
        1.42 + Math.random() * 0.14,
        worldZ + (Math.random() - 0.5) * 0.32,
      );
      scene.add(mesh);
      particlesRef.current.push({
        mesh,
        mat,
        vx: (Math.random() - 0.5) * (0.85 + intensity * 0.75),
        vy: 0.8 + Math.random() * (1.1 + intensity * 0.75),
        vz: (Math.random() - 0.5) * (0.85 + intensity * 0.75),
        grow: 1.7 + Math.random() * 1.3,
        spin: (Math.random() - 0.5) * 1.6,
        age: 0,
        maxAge: 1.9 + Math.random() * 1.0,
        initialOpacity: mat.opacity,
      });
    }

    const ringCount = intensity > 0.55 ? 3 : intensity > 0.25 ? 2 : 1;
    for (let r = 0; r < ringCount; r += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18 + r * 0.06, 0.042, 10, 24), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(worldX, 1.56 + r * 0.18, worldZ);
      scene.add(ring);
      particlesRef.current.push({
        mesh: ring,
        mat,
        vx: (Math.random() - 0.5) * 0.22,
        vy: 1.2 + r * 0.2,
        vz: (Math.random() - 0.5) * 0.22,
        grow: 2.7,
        spin: 0.5,
        age: 0,
        maxAge: 2.3 + r * 0.25,
        initialOpacity: 0.58,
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
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.52, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(worldX, 0.08, worldZ);
    scene.add(ring);

    const pillarMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.56, 4.2, 20, 1, true),
      pillarMat,
    );
    pillar.position.set(worldX, 2.1, worldZ);
    scene.add(pillar);

    beamsRef.current.push({
      ring,
      ringMat,
      pillar,
      pillarMat,
      age: 0,
      maxAge: 0.55,
    });

    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? colorHex : 0xe0f2fe,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), mat);
      spark.position.set(
        worldX + Math.cos(angle) * 0.35,
        0.2 + Math.random() * 1.2,
        worldZ + Math.sin(angle) * 0.35,
      );
      scene.add(spark);
      particlesRef.current.push({
        mesh: spark,
        mat,
        vx: Math.cos(angle) * (1.7 + Math.random() * 1.3),
        vy: 2.1 + Math.random() * 2.2,
        vz: Math.sin(angle) * (1.7 + Math.random() * 1.3),
        grow: -0.6,
        spin: 4,
        age: 0,
        maxAge: 0.65,
        initialOpacity: 0.95,
      });
    }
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
    const nextX = resolved.x;
    const nextY = resolved.y;

    spawnTeleportFx(prevX, prevZ, 0xa78bfa);
    localPosRef.current.x = nextX;
    localPosRef.current.y = nextY;
    localPosRef.current.vx = 0;
    localPosRef.current.vy = 0;
    spawnTeleportFx(toWorldX(nextX), toWorldZ(nextY), 0x38bdf8);

    cameraFollowSelfRef.current = true;
    props.onMoveSelf(Math.round(nextX), Math.round(nextY), localPosRef.current.facing);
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
    if (!scene) return;
    if (worldRef.current) {
      scene.remove(worldRef.current.root);
      worldRef.current.dispose();
    }
    const built = buildOfficeWorld3D(props.layout);
    worldRef.current = built;
    scene.add(built.root);
  }, [props.layoutKey]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const map = furnitureMeshesRef.current;
    const liveIds = new Set(props.furniture.map((f) => f.id));

    for (const [id, mesh] of map) {
      if (!liveIds.has(id)) {
        scene.remove(mesh);
        disposeGroup(mesh);
        map.delete(id);
      }
    }

    for (const item of props.furniture) {
      const existing = map.get(item.id);
      if (!existing) {
        const mesh = createFurnitureMesh(item.kind);
        mesh.position.set(toWorldX(item.x), 0, toWorldZ(item.y));
        mesh.rotation.y = item.rotation;
        scene.add(mesh);
        map.set(item.id, mesh);
      }
    }
  }, [props.furniture]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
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
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.45,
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
      if (!scene || !shadowTex) return;
      const store = propsRef.current.avatarStore;
      const selfId = propsRef.current.selfId;
      const rigs = playerRigsRef.current;

      const activeIds = new Set<string>();
      for (const avatar of store.values()) {
        activeIds.add(avatar.id);
        const existing = rigs.get(avatar.id);
        if (!existing) {
          const created = createPlayerRig(avatar, avatar.id === selfId, shadowTex);
          scene.add(created.root);
          rigs.set(avatar.id, created);
        } else {
          existing.targetX = toWorldX(avatar.x);
          existing.targetZ = toWorldZ(avatar.y);
          existing.pttRing.visible = avatar.holdingPtt;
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
              spawnTeleportFx(toWorldX(avatar.x), toWorldZ(avatar.y), 0x38bdf8);
              cameraFollowSelfRef.current = true;
            }
          }
        }
      }

      for (const [id, rig] of rigs) {
        if (!activeIds.has(id)) {
          scene.remove(rig.root);
          disposeGroup(rig.root);
          rigs.delete(id);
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

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === "r" && propsRef.current.buildMode && !e.repeat) {
        e.preventDefault();
        propsRef.current.onRotateBuild();
        return;
      }
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        e.preventDefault();
        keysRef.current.add(key);
        cameraFollowSelfRef.current = true;
        return;
      }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        smokingLocalRef.current = { active: true, startedAt: performance.now() };
        propsRef.current.onSmokeState(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (keysRef.current.delete(key) && localPosRef.current) {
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
    scene.background = new THREE.Color(0x161c29);
    scene.fog = new THREE.FogExp2(0x161c29, 0.007);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      36,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      260,
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.65;

    const hemi = new THREE.HemisphereLight(0xf6f9ff, 0x3b312a, 0.55);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1dc, 1.5);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 95;
    const shadowBound = 30;
    sun.shadow.camera.left = -shadowBound;
    sun.shadow.camera.right = shadowBound;
    sun.shadow.camera.top = shadowBound;
    sun.shadow.camera.bottom = -shadowBound;
    sun.shadow.bias = -0.0005;
    sun.shadow.radius = 3;
    scene.add(sun);
    scene.add(sun.target);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.35);
    rim.position.set(-20, 14, -22);
    scene.add(rim);

    const shadowTex = createSoftShadowTexture();
    shadowTexRef.current = shadowTex;

    const built = buildOfficeWorld3D(propsRef.current.layout);
    worldRef.current = built;
    scene.add(built.root);

    for (const item of propsRef.current.furniture) {
      const mesh = createFurnitureMesh(item.kind);
      mesh.position.set(toWorldX(item.x), 0, toWorldZ(item.y));
      mesh.rotation.y = item.rotation;
      scene.add(mesh);
      furnitureMeshesRef.current.set(item.id, mesh);
    }

    for (const avatar of propsRef.current.avatarStore.values()) {
      const rig = createPlayerRig(avatar, avatar.id === propsRef.current.selfId, shadowTex);
      scene.add(rig.root);
      playerRigsRef.current.set(avatar.id, rig);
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

    const findFurnitureNear = (layoutX: number, layoutY: number): PlacedFurniture | null => {
      let best: PlacedFurniture | null = null;
      let bestDist = 48;
      for (const item of propsRef.current.furniture) {
        const d = Math.hypot(item.x - layoutX, item.y - layoutY);
        if (d < bestDist) {
          bestDist = d;
          best = item;
        }
      }
      return best;
    };

    let dragging = false;
    let dragStartWorld: THREE.Vector3 | null = null;
    let dragMoved = false;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 2 && propsRef.current.buildMode) {
        const hit = screenToGround(e.clientX, e.clientY);
        if (hit) {
          const target = findFurnitureNear(toLayoutX(hit.x), toLayoutY(hit.z));
          if (target) {
            propsRef.current.onRemoveFurniture(target.id);
          }
        }
        return;
      }
      if (e.button !== 0) return;

      if (propsRef.current.buildMode) {
        const hit = screenToGround(e.clientX, e.clientY);
        if (!hit) return;
        const lx = Math.max(24, Math.min(propsRef.current.layout.width - 24, toLayoutX(hit.x)));
        const ly = Math.max(24, Math.min(propsRef.current.layout.height - 24, toLayoutY(hit.z)));
        if (propsRef.current.buildTool === "delete") {
          const target = findFurnitureNear(lx, ly);
          if (target) {
            propsRef.current.onRemoveFurniture(target.id);
          }
        } else {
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
      if (propsRef.current.buildMode && ghostRef.current) {
        const hit = screenToGround(e.clientX, e.clientY);
        if (hit) {
          ghostRef.current.visible = true;
          ghostRef.current.position.set(hit.x, 0, hit.z);
          ghostRef.current.rotation.y = propsRef.current.buildRotation;
        }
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
        const maxX = propsRef.current.layout.width * WORLD_SCALE;
        const maxZ = propsRef.current.layout.height * WORLD_SCALE;
        cameraTargetRef.current.x = Math.max(-4, Math.min(maxX + 4, cameraTargetRef.current.x));
        cameraTargetRef.current.z = Math.max(-4, Math.min(maxZ + 4, cameraTargetRef.current.z));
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

      const { layout, onMoveSelf, onEnterNewRoomDoor } = propsRef.current;
      const destLayoutX = Math.max(24, Math.min(layout.width - 24, toLayoutX(hit.x)));
      const destLayoutY = Math.max(24, Math.min(layout.height - 24, toLayoutY(hit.z)));

      const d = layout.newRoomDoor.rect;
      if (
        destLayoutX >= d.x &&
        destLayoutX <= d.x + d.w &&
        destLayoutY >= d.y &&
        destLayoutY <= d.y + d.h
      ) {
        onEnterNewRoomDoor();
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
      cameraFollowSelfRef.current = true;
      onMoveSelf(Math.round(resolved.x), Math.round(resolved.y), localPosRef.current.facing);
    };

    const onContextMenu = (e: MouseEvent) => {
      if (propsRef.current.buildMode) {
        e.preventDefault();
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomRef.current = Math.max(0.55, Math.min(2.1, zoomRef.current + e.deltaY * 0.001));
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("dblclick", onDoubleClick);
    renderer.domElement.addEventListener("contextmenu", onContextMenu);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let prevTime = performance.now();

    const animate = (now: number) => {
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;
      const t = now * 0.001;

      const { layout, avatarStore, selfId, activeZoneId, onMoveSelf, onEnterNewRoomDoor } =
        propsRef.current;

      const pos = localPosRef.current;
      let selfMoving = false;
      if (pos && selfId) {
        let dx = 0;
        let dy = 0;
        const keys = keysRef.current;
        if (keys.has("w") || keys.has("arrowup")) dy -= 1;
        if (keys.has("s") || keys.has("arrowdown")) dy += 1;
        if (keys.has("a") || keys.has("arrowleft")) dx -= 1;
        if (keys.has("d") || keys.has("arrowright")) dx += 1;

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

          if (now - lastBroadcastRef.current >= 55) {
            lastBroadcastRef.current = now;
            onMoveSelf(Math.round(pos.x), Math.round(pos.y), pos.facing);
          }

          const d = layout.newRoomDoor.rect;
          const insideDoor =
            pos.x >= d.x && pos.x <= d.x + d.w && pos.y >= d.y && pos.y <= d.y + d.h;
          if (insideDoor && !doorTriggeredRef.current) {
            doorTriggeredRef.current = true;
            onEnterNewRoomDoor();
          } else if (!insideDoor) {
            doorTriggeredRef.current = false;
          }
        } else {
          pos.vx = 0;
          pos.vy = 0;
        }

        if (cameraFollowSelfRef.current) {
          const targetWX = toWorldX(pos.x);
          const targetWZ = toWorldZ(pos.y);
          cameraTargetRef.current.x += (targetWX - cameraTargetRef.current.x) * Math.min(1, dt * 8);
          cameraTargetRef.current.z += (targetWZ - cameraTargetRef.current.z) * Math.min(1, dt * 8);
        }
      }

      const zScale = zoomRef.current;
      camera.position.set(
        cameraTargetRef.current.x + 12.2 * zScale,
        15.8 * zScale,
        cameraTargetRef.current.z + 14.8 * zScale,
      );
      camera.lookAt(cameraTargetRef.current);

      sun.position.set(cameraTargetRef.current.x - 14, 28, cameraTargetRef.current.z + 18);
      sun.target.position.copy(cameraTargetRef.current);

      const world = worldRef.current;
      if (world) {
        world.newRoomSpinner.rotation.y = t * 1.5;
        world.newRoomSpinner.position.y = 1.45 + Math.sin(t * 2.8) * 0.14;

        for (const [zid, mat] of world.zoneFloorMats) {
          mat.opacity = zid === activeZoneId ? 0.28 + Math.sin(t * 4.5) * 0.05 : 0.06;
        }

        for (const rig of world.agentRigs) {
          const isWorking =
            rig.status === "running" || rig.status === "starting" || rig.status === "preparing";
          const isCompleted = rig.status === "completed";
          const isWaiting = rig.status === "waiting" || rig.status === "queued";

          if (isWorking) {
            rig.leftArm.rotation.x = -1.15 + Math.sin(t * 20) * 0.24;
            rig.rightArm.rotation.x = -1.15 + Math.sin(t * 20 + Math.PI) * 0.24;
            rig.head.rotation.y = Math.sin(t * 4) * 0.22;
            rig.head.rotation.x = 0.12 + Math.sin(t * 8) * 0.05;
            rig.root.position.y = 0.6 + Math.abs(Math.sin(t * 10)) * 0.025;
            for (const mat of rig.monitorMaterials) {
              mat.emissiveIntensity = 0.85 + Math.sin(t * 12) * 0.25;
            }
            if (rig.workHalo) {
              rig.workHalo.rotation.y = t * 2.5;
              rig.workHalo.position.y = 2.38 + Math.sin(t * 4) * 0.08;
            }
            rig.statusBadge.position.y = 2.96 + Math.sin(t * 4.5) * 0.08;
          } else if (isCompleted) {
            rig.leftArm.rotation.x = -0.5 + Math.sin(t * 3.2) * 0.16;
            rig.rightArm.rotation.x = -0.5 - Math.sin(t * 3.2) * 0.16;
            rig.head.rotation.y = Math.sin(t * 1.6) * 0.14;
            rig.head.rotation.x = -0.04;
            rig.root.position.y = 0.6 + Math.sin(t * 3) * 0.035;
            if (rig.doneRing) {
              rig.doneRing.scale.setScalar(1 + Math.sin(t * 3.8) * 0.08);
              rig.doneRing.position.y = 2.36 + Math.sin(t * 3) * 0.07;
            }
            rig.statusBadge.position.y = 2.98 + Math.sin(t * 3.5) * 0.1;
          } else if (isWaiting) {
            rig.leftArm.rotation.x = -0.65;
            rig.rightArm.rotation.x = -0.65;
            rig.head.rotation.y = Math.sin(t * 2) * 0.34;
            rig.head.rotation.x = 0;
            rig.statusBadge.position.y = 2.94 + Math.sin(t * 3.8) * 0.08;
          } else {
            rig.leftArm.rotation.x = -0.35;
            rig.rightArm.rotation.x = -0.35;
            rig.head.rotation.x = 0.04 + Math.sin(t * 1.1) * 0.04;
            rig.head.rotation.y = 0;
            rig.root.position.y = 0.6 + Math.sin(t * 1.1) * 0.015;
          }
        }
      }

      for (const avatar of avatarStore.values()) {
        const rig = playerRigsRef.current.get(avatar.id);
        if (!rig) continue;
        const isSelf = avatar.id === selfId;

        if (isSelf && pos) {
          rig.root.position.x = toWorldX(pos.x);
          rig.root.position.z = toWorldZ(pos.y);
          rig.bodyPivot.rotation.y = pos.angle;
        } else {
          rig.root.position.x += (rig.targetX - rig.root.position.x) * Math.min(1, dt * 12);
          rig.root.position.z += (rig.targetZ - rig.root.position.z) * Math.min(1, dt * 12);
          const mvx = rig.root.position.x - rig.lastX;
          const mvz = rig.root.position.z - rig.lastZ;
          if (Math.hypot(mvx, mvz) > 0.01) {
            rig.bodyPivot.rotation.y = Math.atan2(mvx, mvz);
          }
        }

        const speedDist = Math.hypot(
          rig.root.position.x - rig.lastX,
          rig.root.position.z - rig.lastZ,
        );
        const moving = isSelf ? selfMoving : speedDist > 0.012;
        rig.lastX = rig.root.position.x;
        rig.lastZ = rig.root.position.z;

        const inhaling = isSelf ? smokingLocalRef.current.active : avatar.smoking;
        rig.cigarette.visible = inhaling;

        if (inhaling) {
          const charge = isSelf
            ? Math.min(1, (now - smokingLocalRef.current.startedAt) / 2000)
            : 0.7;
          rig.rightArm.rotation.x = -1.75;
          rig.rightArm.rotation.z = -0.32;
          rig.bodyPivot.rotation.x = -0.1 - charge * 0.1;
          rig.emberMat.emissiveIntensity = 2.5 + charge * 4.5 + Math.sin(t * 25) * 0.8;
          rig.emberLight.intensity = 1.2 + charge * 2.4;
          if (Math.random() < 0.25) {
            const wispMat = new THREE.MeshBasicMaterial({
              color: 0xe2e8f0,
              transparent: true,
              opacity: 0.3,
              depthWrite: false,
            });
            const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), wispMat);
            wisp.position.set(
              rig.root.position.x + (Math.random() - 0.5) * 0.1,
              1.45,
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
              maxAge: 0.9,
              initialOpacity: 0.3,
            });
          }
        } else {
          rig.emberLight.intensity = 0;
          rig.rightArm.rotation.z = 0;
          rig.bodyPivot.rotation.x = moving ? 0.08 : 0;
        }

        if (moving) {
          const stride = Math.sin(t * 14) * 0.65;
          rig.leftLeg.rotation.x = stride;
          rig.rightLeg.rotation.x = -stride;
          rig.leftArm.rotation.x = -stride * 0.75;
          if (!inhaling) {
            rig.rightArm.rotation.x = stride * 0.75;
          }
          rig.bodyPivot.position.y = Math.abs(Math.sin(t * 14)) * 0.07;
        } else {
          rig.leftLeg.rotation.x *= 0.82;
          rig.rightLeg.rotation.x *= 0.82;
          rig.leftArm.rotation.x *= 0.82;
          if (!inhaling) {
            rig.rightArm.rotation.x *= 0.82;
          }
          rig.bodyPivot.position.y = Math.sin(t * 2.2) * 0.018;
        }

        if (rig.pttRing.visible) {
          rig.pttRing.scale.setScalar(1 + Math.sin(t * 10) * 0.16);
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
        b.ring.scale.setScalar(1 + progress * 3.6);
        b.ringMat.opacity = 0.9 * (1 - progress);
        b.pillar.scale.set(1 - progress * 0.7, 1 + progress * 0.4, 1 - progress * 0.7);
        b.pillarMat.opacity = 0.42 * (1 - progress);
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
      envTarget.dispose();
      pmrem.dispose();
      shadowTex.dispose();
      worldRef.current?.dispose();
      for (const mesh of furnitureMeshesRef.current.values()) {
        disposeGroup(mesh);
      }
      furnitureMeshesRef.current.clear();
      renderer.dispose();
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
      style={{ cursor: props.buildMode ? "crosshair" : "grab" }}
    />
  );
});
