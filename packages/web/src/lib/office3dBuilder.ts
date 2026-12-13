import * as THREE from "three";
import type { OfficeLayout, OfficeZone, T3ThreadStatus } from "@t3-office/protocol";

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
  readonly monitorMaterials: THREE.MeshStandardMaterial[];
  readonly workHalo: THREE.Group | null;
  readonly doneRing: THREE.Mesh | null;
  readonly floorGlowMat: THREE.MeshBasicMaterial;
}

export interface BuiltOfficeWorld {
  readonly root: THREE.Group;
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
    bevelThickness: Math.min(0.03, height * 0.3),
    bevelSize: Math.min(0.03, radius * 0.35),
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createParquetTextures(anisotropy: number): {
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

  ctx.fillStyle = "#b88d62";
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#888888";
  bctx.fillRect(0, 0, size, size);

  const plankH = 64;
  const tones = ["#b88d62", "#c3986d", "#ae8257", "#bf9368", "#b2865b", "#c69c72", "#a87c51", "#bc9065"];
  for (let row = 0; row < size / plankH; row += 1) {
    const y = row * plankH;
    const split1 = ((row * 274 + 106) % 480) + 80;
    const split2 = split1 + 440;
    const segments = [
      [0, split1],
      [split1, Math.min(size, split2)],
      [Math.min(size, split2), size],
    ];
    for (let s = 0; s < segments.length; s += 1) {
      const [x0, x1] = segments[s]!;
      if (x1! <= x0!) continue;
      ctx.fillStyle = tones[(row * 3 + s) % tones.length]!;
      ctx.fillRect(x0!, y, x1! - x0!, plankH);

      for (let g = 0; g < 8; g += 1) {
        ctx.fillStyle = g % 2 === 0 ? "rgba(72,42,16,0.06)" : "rgba(255,244,226,0.05)";
        ctx.fillRect(x0! + 4, y + 6 + g * 7, x1! - x0! - 8, 2);
      }

      bctx.fillStyle = s % 2 === 0 ? "#949494" : "#808080";
      bctx.fillRect(x0! + 2, y + 2, x1! - x0! - 4, plankH - 4);
    }

    ctx.fillStyle = "rgba(50, 28, 12, 0.3)";
    ctx.fillRect(0, y + plankH - 2, size, 2);
    bctx.fillStyle = "#303030";
    bctx.fillRect(0, y + plankH - 2, size, 2);

    ctx.fillRect(split1, y, 2, plankH);
    bctx.fillRect(split1, y, 2, plankH);
    if (split2 < size) {
      ctx.fillRect(split2, y, 2, plankH);
      bctx.fillRect(split2, y, 2, plankH);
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

function createHallwayStoneTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#18181d";
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = "#1c1c22";
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillRect(512, 512, 512, 512);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 508, 508);
  ctx.strokeRect(514, 514, 508, 508);

  const chips = ["#27272f", "#2f2f38", "#3f3f49", "#131317", "#363640"];
  for (let i = 0; i < 360; i += 1) {
    ctx.fillStyle = chips[i % chips.length]!;
    const cx = (i * 193 + 47) % (size - 16);
    const cy = (i * 347 + 83) % (size - 16);
    const w = 4 + (i % 7);
    const h = 3 + ((i * 3) % 5);
    ctx.fillRect(cx, cy, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createMonitorCodeTexture(status: T3ThreadStatus | null, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#08090d";
  ctx.fillRect(0, 0, 512, 288);

  ctx.fillStyle = "#12141c";
  ctx.fillRect(0, 0, 512, 32);
  ctx.fillStyle = "#ef4444";
  ctx.beginPath();
  ctx.arc(20, 16, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f59e0b";
  ctx.beginPath();
  ctx.arc(38, 16, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#22c55e";
  ctx.beginPath();
  ctx.arc(56, 16, 5.5, 0, Math.PI * 2);
  ctx.fill();

  const accent =
    status === "running" || status === "starting" || status === "preparing"
      ? "#38bdf8"
      : status === "completed"
        ? "#34d399"
        : status === "waiting" || status === "queued"
          ? "#fbbf24"
          : status === "failed"
            ? "#f87171"
            : "#71717a";

  ctx.fillStyle = "#0e1017";
  ctx.fillRect(0, 32, 86, 256);
  for (let i = 0; i < 7; i += 1) {
    ctx.fillStyle = i === 1 ? accent : "#27272f";
    ctx.fillRect(16, 52 + i * 28, 52, 8);
  }

  const lineColors = [accent, "#d4d4d8", "#818cf8", "#34d399", "#a1a1aa", accent, "#f4f4f5"];
  for (let i = 0; i < 11; i += 1) {
    const indent = (i % 3) * 26;
    const width = 96 + ((i * 87) % 230);
    ctx.fillStyle = lineColors[i % lineColors.length]!;
    ctx.fillRect(108 + indent, 52 + i * 20, Math.min(376 - indent, width), 8);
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
        emissiveIntensity: 0.95,
      };
    case "completed":
      return {
        label: "Done",
        statusClass: "is-done",
        glowHex: 0x10b981,
        emissiveIntensity: 0.72,
      };
    case "waiting":
    case "queued":
      return {
        label: "Waiting",
        statusClass: "is-waiting",
        glowHex: 0xf59e0b,
        emissiveIntensity: 0.65,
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
        emissiveIntensity: 0.28,
      };
  }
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
      new THREE.BoxGeometry(slatW + 0.2, 1.78, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x111115, roughness: 0.95 }),
    );
    felt.position.set(0, 0.89, -zd / 2 + 0.08);
    group.add(felt);

    const count = Math.floor(slatW / 0.24);
    const slatGeo = new THREE.BoxGeometry(0.11, 1.74, 0.07);
    const slatMat = new THREE.MeshStandardMaterial({ color: 0x7d5232, roughness: 0.5 });
    const inst = new THREE.InstancedMesh(slatGeo, slatMat, count);
    inst.castShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i += 1) {
      dummy.position.set(-slatW / 2 + 0.12 + i * 0.24, 0.89, -zd / 2 + 0.14);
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
    roughness: 0.4,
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

  const screenTex = createMonitorCodeTexture(zone.status, anisotropy);
  const monitorMaterials: THREE.MeshStandardMaterial[] = [];
  const monitorOffsets = isMain ? [-0.78, 0.78] : [0];
  for (const mx of monitorOffsets) {
    const monW = isMain ? 1.32 : 1.08;
    const monGroup = new THREE.Group();
    monGroup.position.set(mx, deskY + 0.28, deskZ + 0.2);
    if (isMain) {
      monGroup.rotation.y = mx < 0 ? 0.14 : -0.14;
    }

    const bezel = new THREE.Mesh(
      createBeveledSlab(monW, 0.06, 0.72, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.28, metalness: 0.4 }),
    );
    bezel.castShadow = true;
    monGroup.add(bezel);

    const screenMat = new THREE.MeshStandardMaterial({
      map: screenTex,
      emissiveMap: screenTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: meta.emissiveIntensity,
      roughness: 0.14,
    });
    monitorMaterials.push(screenMat);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(monW - 0.08, 0.64), screenMat);
    screen.position.set(0, 0.36, -0.036);
    screen.rotation.y = Math.PI;
    monGroup.add(screen);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.32, 10), metalLegMat);
    arm.position.set(0, -0.08, 0.05);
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
  agentRoot.position.set(0, 0.58, seatZ + 0.04);

  const accentColor = new THREE.Color(zone.accentColor);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.42,
    metalness: 0.08,
  });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.32, 8, 16), bodyMat);
  torso.position.y = 0.38;
  torso.castShadow = true;
  agentRoot.add(torso);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.95, 0);
  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.27, 18, 16),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32 }),
  );
  headMesh.scale.set(1.06, 0.96, 1.0);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const visor = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.082, 0.25, 6, 12),
    new THREE.MeshStandardMaterial({
      color: 0x09090b,
      emissive: meta.glowHex,
      emissiveIntensity: meta.emissiveIntensity * 0.9,
      roughness: 0.12,
    }),
  );
  visor.rotation.z = Math.PI / 2;
  visor.position.set(0, 0.02, 0.21);
  headGroup.add(visor);

  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.285, 0.03, 8, 20, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.5 }),
  );
  band.position.y = 0.03;
  headGroup.add(band);

  for (const sx of [-0.29, 0.29]) {
    const earcup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.065, 12),
      new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.32, metalness: 0.25 }),
    );
    earcup.rotation.z = Math.PI / 2;
    earcup.position.set(sx, 0.02, 0);
    headGroup.add(earcup);
  }
  agentRoot.add(headGroup);

  const armMat = new THREE.MeshStandardMaterial({
    color: accentColor.clone().multiplyScalar(0.86),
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
    workHalo.position.set(0, 2.34, seatZ);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.4, 0.032, 8, 24),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.4,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    workHalo.add(ring);
    const orbGeo = new THREE.SphereGeometry(0.07, 10, 10);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.8,
    });
    for (let k = 0; k < 3; k += 1) {
      const angle = (k / 3) * Math.PI * 2;
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.set(Math.cos(angle) * 0.46, 0.06, Math.sin(angle) * 0.46);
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
    y: 2.75,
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
      monitorMaterials,
      workHalo,
      doneRing,
      floorGlowMat,
    },
  };
}

function addGlassRoomWalls(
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
    mullionMat: THREE.MeshStandardMaterial;
    glassMat: THREE.MeshStandardMaterial;
  },
): void {
  const t = 0.13;
  const lowH = 0.44;
  const glassH = 1.44;

  const addSegment = (cx: number, cz: number, sx: number, sz: number) => {
    if (sx <= 0.05 && sz <= 0.05) return;
    const base = new THREE.Mesh(new THREE.BoxGeometry(sx, lowH, sz), mats.baseMat);
    base.position.set(cx, lowH / 2, cz);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.96, glassH, sz * 0.96), mats.glassMat);
    glass.position.set(cx, lowH + glassH / 2, cz);
    group.add(glass);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.06, sz), mats.mullionMat);
    rail.position.set(cx, lowH + glassH + 0.03, cz);
    group.add(rail);
  };

  const left = room.x;
  const right = room.x + room.w;
  const top = room.z;
  const bottom = room.z + room.d;

  addSegment(left, top + room.d / 2, t, room.d);
  addSegment(right, top + room.d / 2, t, room.d);

  const doorLeft = room.doorX;
  const doorRight = room.doorX + room.doorW;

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

  const postGeo = new THREE.CylinderGeometry(0.1, 0.1, lowH + glassH + 0.08, 10);
  for (const [px, pz] of [
    [left, top],
    [right, top],
    [left, bottom],
    [right, bottom],
  ]) {
    const post = new THREE.Mesh(postGeo, mats.mullionMat);
    post.position.set(px!, (lowH + glassH + 0.08) / 2, pz!);
    post.castShadow = true;
    group.add(post);
  }
}

export function buildOfficeWorld3D(layout: OfficeLayout, maxAnisotropy = 8): BuiltOfficeWorld {
  const root = new THREE.Group();
  const agentRigs: AnimatedAgentRig[] = [];
  const zoneFloorMats = new Map<string, THREE.MeshBasicMaterial>();
  const labels: WorldLabelAnchor[] = [];

  const parquet = createParquetTextures(maxAnisotropy);
  const stoneTex = createHallwayStoneTexture(maxAnisotropy);

  const totalW = layout.width * WORLD_SCALE;
  const totalD = layout.height * WORLD_SCALE;

  const studioGround = new THREE.Mesh(
    new THREE.PlaneGeometry(totalW + 280, totalD + 280),
    new THREE.MeshStandardMaterial({ color: 0x050507, roughness: 0.96 }),
  );
  studioGround.rotation.x = -Math.PI / 2;
  studioGround.position.set(totalW / 2, -0.52, totalD / 2);
  studioGround.receiveShadow = true;
  root.add(studioGround);

  const plinth = new THREE.Mesh(
    createBeveledSlab(totalW + 2.4, totalD + 2.4, 0.42, 0.8),
    new THREE.MeshStandardMaterial({ color: 0x111116, roughness: 0.68 }),
  );
  plinth.position.set(totalW / 2, -0.48, totalD / 2);
  plinth.receiveShadow = true;
  root.add(plinth);

  const hw = layout.hallwayRect;
  const hallW = hw.w * WORLD_SCALE;
  const hallD = hw.h * WORLD_SCALE;
  const hallCX = toWorldX(hw.x + hw.w / 2);
  const hallCZ = toWorldZ(hw.y + hw.h / 2);

  const hallTex = stoneTex.clone();
  hallTex.needsUpdate = true;
  hallTex.repeat.set(Math.max(2, hallW / 4.2), Math.max(1, hallD / 4.2));

  const hallFloor = new THREE.Mesh(
    createBeveledSlab(hallW, hallD, 0.14, 0.25),
    new THREE.MeshStandardMaterial({ map: hallTex, roughness: 0.46, metalness: 0.08 }),
  );
  hallFloor.position.set(hallCX, -0.14, hallCZ);
  hallFloor.receiveShadow = true;
  root.add(hallFloor);

  const brassTrimMat = new THREE.MeshStandardMaterial({
    color: 0xa1804e,
    metalness: 0.8,
    roughness: 0.26,
  });
  for (const dz of [-hallD / 2 + 0.12, hallD / 2 - 0.12]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.6, 0.02, 0.05), brassTrimMat);
    strip.position.set(hallCX, 0.015, hallCZ + dz);
    root.add(strip);
  }

  const wallMats = {
    baseMat: new THREE.MeshStandardMaterial({ color: 0x18181e, roughness: 0.52 }),
    mullionMat: new THREE.MeshStandardMaterial({ color: 0x121217, metalness: 0.68, roughness: 0.28 }),
    glassMat: new THREE.MeshStandardMaterial({
      color: 0xd4e4f7,
      transparent: true,
      opacity: 0.16,
      roughness: 0.1,
      metalness: 0.1,
    }),
  };

  for (const room of layout.rooms) {
    const rw = room.rect.w * WORLD_SCALE;
    const rd = room.rect.h * WORLD_SCALE;
    const rx = toWorldX(room.rect.x);
    const rz = toWorldZ(room.rect.y);

    const roomWood = parquet.map.clone();
    roomWood.needsUpdate = true;
    roomWood.repeat.set(Math.max(2, rw / 4.4), Math.max(2, rd / 4.4));

    const roomBump = parquet.bump.clone();
    roomBump.needsUpdate = true;
    roomBump.repeat.set(Math.max(2, rw / 4.4), Math.max(2, rd / 4.4));

    const floor = new THREE.Mesh(
      createBeveledSlab(rw, rd, 0.16, 0.25),
      new THREE.MeshStandardMaterial({
        map: roomWood,
        bumpMap: roomBump,
        bumpScale: 0.02,
        roughness: 0.48,
      }),
    );
    floor.position.set(rx + rw / 2, -0.16, rz + rd / 2);
    floor.receiveShadow = true;
    root.add(floor);

    const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
    addGlassRoomWalls(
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
      y: 2.25,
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
      emissiveIntensity: 0.3,
      roughness: 0.35,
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
    emissiveIntensity: 0.85,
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
    agentRigs,
    newRoomSpinner,
    zoneFloorMats,
    labels,
    dispose() {
      parquet.map.dispose();
      parquet.bump.dispose();
      stoneTex.dispose();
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
