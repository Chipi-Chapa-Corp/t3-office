import * as THREE from "three";
import {
  getVakhterBoothRect,
  type Rect,
  type VakhterPhase,
  type VakhterStatus,
} from "@t3-office/protocol";
import { WORLD_SCALE, toWorldX, toWorldZ } from "./office3dBuilder.ts";
import { cloneModel, disposeObjectSafe, tintNamedMaterial } from "./modelLoader.ts";

export interface VakhterBoothRig {
  readonly root: THREE.Group;
  readonly hitMeshes: readonly THREE.Object3D[];
  readonly worldX: number;
  readonly worldZ: number;
  readonly labelY: number;
  readonly beaconWorldY: number;
  update(status: VakhterStatus, timeSec: number, dt: number): void;
  getLightSpec(
    status: VakhterStatus,
    timeSec: number,
  ): {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly color: number;
    readonly intensity: number;
    readonly distance: number;
  };
  dispose(): void;
}

const PHASE_COLORS: Record<VakhterPhase, number> = {
  offline: 0x8b7d6b,
  idle: 0x6ee7b7,
  listening: 0x38bdf8,
  thinking: 0xfbbf24,
  speaking: 0x34d399,
  error: 0xf87171,
};

export function buildVakhterBooth3D(hallwayRect: Rect): VakhterBoothRig {
  const boothRect = getVakhterBoothRect(hallwayRect);
  const bw = boothRect.w * WORLD_SCALE;
  const bd = boothRect.h * WORLD_SCALE;
  const worldX = toWorldX(boothRect.x + boothRect.w / 2);
  const worldZ = toWorldZ(boothRect.y + boothRect.h / 2);

  const root = new THREE.Group();
  root.position.set(worldX, 0, worldZ);

  const hitMeshes: THREE.Object3D[] = [];
  const lanternMats: THREE.MeshStandardMaterial[] = [];
  const lantern = new THREE.Vector3(0.2, 2.05, bd * 0.45);

  const glbBooth = cloneModel("vakhter_booth", { cloneMaterials: true });
  if (glbBooth) {
    const glow = glbBooth.getObjectByName("LanternGlow");
    if (glow) new THREE.Box3().setFromObject(glow).getCenter(lantern);
    glbBooth.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        hitMeshes.push(child);
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (
            m instanceof THREE.MeshStandardMaterial &&
            (m.name.includes("LanternGlow") || m.name.includes("FireflyGlow"))
          ) {
            lanternMats.push(m);
          }
        }
      }
    });
    root.add(glbBooth);
  } else {
    const oakMat = new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.65 });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x4b7444, roughness: 0.9 });
    const counter = new THREE.Mesh(new THREE.BoxGeometry(bw, 1.02, bd), oakMat);
    counter.position.set(0, 0.51, 0);
    counter.castShadow = true;
    counter.receiveShadow = true;
    root.add(counter);
    hitMeshes.push(counter);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.24, 0.18, bd + 0.24), mossMat);
    roof.position.set(0, 2.26, 0);
    roof.castShadow = true;
    root.add(roof);
  }

  const character = new THREE.Group();
  character.position.set(0, 0.08, -0.14);
  root.add(character);

  let bodyPivot: THREE.Object3D = character;
  let headPivot: THREE.Object3D | null = null;
  let mouth: THREE.Object3D | null = null;
  let leftArmPivot: THREE.Object3D | null = null;
  let rightArmPivot: THREE.Object3D | null = null;

  const glbGnome = cloneModel("player", { cloneMaterials: true });
  if (glbGnome) {
    tintNamedMaterial(glbGnome, "HoodieMat", 0x2f6b4e);
    glbGnome.traverse((child) => {
      if (child instanceof THREE.Mesh) hitMeshes.push(child);
    });
    character.add(glbGnome);
    bodyPivot = glbGnome.getObjectByName("BodyPivot") ?? glbGnome;
    headPivot = glbGnome.getObjectByName("HeadPivot") ?? null;
    mouth = glbGnome.getObjectByName("Mouth") ?? null;
    leftArmPivot = glbGnome.getObjectByName("LeftArmPivot") ?? null;
    rightArmPivot = glbGnome.getObjectByName("RightArmPivot") ?? null;
  }

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const signalRings: THREE.Mesh[] = [];
  const ringGeo = new THREE.RingGeometry(0.14, 0.2, 24);
  for (let i = 0; i < 3; i += 1) {
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.visible = false;
    root.add(ring);
    signalRings.push(ring);
  }

  let leanBlend = 0;

  return {
    root,
    hitMeshes,
    worldX,
    worldZ,
    labelY: 2.55,
    beaconWorldY: 2.25,
    update(status: VakhterStatus, timeSec: number, dt: number): void {
      const phase = status.phase;
      const color = PHASE_COLORS[phase];
      ringMat.color.setHex(color);

      const targetLean = phase === "listening" || phase === "speaking" ? 1 : 0;
      leanBlend += (targetLean - leanBlend) * Math.min(1, dt * 6);

      const glowIntensity =
        phase === "offline"
          ? 0.45
          : phase === "idle"
            ? 1.15
            : phase === "listening"
              ? 2.1 + Math.sin(timeSec * 6) * 0.45
              : phase === "thinking"
                ? 2.2 + Math.sin(timeSec * 9) * 0.55
                : phase === "speaking"
                  ? 2.4 + Math.sin(timeSec * 12) * 0.5
                  : 2.0 * (0.5 + 0.5 * Math.sin(timeSec * 16));

      for (const lm of lanternMats) {
        if (lm.name.includes("FireflyGlow")) {
          lm.emissive.setHex(phase === "offline" || phase === "idle" ? 0x4de5be : color);
          lm.emissiveIntensity = glowIntensity;
        } else {
          lm.emissive.setHex(0xffb44c);
          lm.emissiveIntensity = 1.8 + 0.12 * Math.sin(timeSec * 4);
        }
      }

      bodyPivot.rotation.x = leanBlend * 0.14 + Math.sin(timeSec * 1.5) * 0.014;
      bodyPivot.position.y = Math.sin(timeSec * 1.5) * 0.01;

      if (headPivot) {
        if (phase === "offline") {
          headPivot.rotation.set(0.1 + Math.sin(timeSec * 0.9) * 0.04, Math.sin(timeSec * 0.5) * 0.12, 0.03);
        } else if (phase === "idle") {
          headPivot.rotation.set(0.02, Math.sin(timeSec * 0.85) * 0.34, 0);
        } else if (phase === "listening") {
          headPivot.rotation.set(-0.05, Math.sin(timeSec * 2.4) * 0.12, 0.14);
        } else if (phase === "thinking") {
          headPivot.rotation.set(0.04 + Math.sin(timeSec * 4.2) * 0.08, -0.14 + Math.sin(timeSec * 1.9) * 0.1, -0.08);
        } else if (phase === "speaking") {
          headPivot.rotation.set(-0.02 + Math.sin(timeSec * 5.2) * 0.06, Math.sin(timeSec * 2.8) * 0.18, Math.sin(timeSec * 3.1) * 0.05);
        } else {
          headPivot.rotation.set(0.05, Math.sin(timeSec * 18) * 0.24, 0);
        }
      }

      if (mouth) {
        mouth.scale.y =
          phase === "speaking"
            ? 0.65 + Math.abs(Math.sin(timeSec * 15)) * 1.5
            : phase === "thinking"
              ? 0.55 + Math.abs(Math.sin(timeSec * 6.5)) * 0.5
              : 0.5;
      }

      if (leftArmPivot) {
        if (phase === "listening") {
          leftArmPivot.rotation.set(-1.35, 0, 0.35);
        } else if (phase === "thinking") {
          leftArmPivot.rotation.set(-0.75 + Math.sin(timeSec * 10) * 0.12, 0, 0.12);
        } else if (phase === "speaking") {
          leftArmPivot.rotation.set(-0.9 + Math.cos(timeSec * 6.4) * 0.26, 0, 0.22);
        } else {
          leftArmPivot.rotation.set(-0.35, 0, 0.06);
        }
      }

      if (rightArmPivot) {
        if (phase === "speaking") {
          rightArmPivot.rotation.set(-0.85 + Math.sin(timeSec * 7.5) * 0.24, 0, -0.18);
        } else if (phase === "listening") {
          rightArmPivot.rotation.set(-1.1, 0, -0.2);
        } else {
          rightArmPivot.rotation.set(-0.35, 0, -0.06);
        }
      }

      const showRings = phase === "listening" || phase === "thinking" || phase === "speaking";
      if (!showRings) {
        for (const ring of signalRings) ring.visible = false;
      } else {
        ringMat.opacity = 0.55;
        const speed = phase === "speaking" ? 1.5 : phase === "thinking" ? 1.15 : 0.95;
        for (let i = 0; i < signalRings.length; i += 1) {
          const ring = signalRings[i]!;
          ring.visible = true;
          const cycle = (timeSec * speed + i / signalRings.length) % 1;
          ring.rotation.set(0, 0, 0);
          ring.position.set(0, 1.48, bd / 2 + 0.18 + (phase === "listening" ? (1 - cycle) * 0.65 : cycle * 0.85));
          const sc = 0.42 + (phase === "listening" ? (1 - cycle) * 1.6 : cycle * 1.85);
          ring.scale.set(sc, sc, 1);
          ring.updateMatrixWorld(true);
        }
      }

      character.updateMatrixWorld(true);
    },
    getLightSpec(status: VakhterStatus, timeSec: number) {
      const phase = status.phase;
      const baseIntensity =
        phase === "offline"
          ? 1.1
          : phase === "idle"
            ? 1.65
            : 2.15 + Math.sin(timeSec * 8) * 0.35;
      return {
        x: worldX + lantern.x,
        y: lantern.y,
        z: worldZ + lantern.z,
        color: 0xffb44c,
        intensity: 1.7 + baseIntensity,
        distance: 7.2,
      };
    },
    dispose(): void {
      ringGeo.dispose();
      ringMat.dispose();
      disposeObjectSafe(root);
    },
  };
}
