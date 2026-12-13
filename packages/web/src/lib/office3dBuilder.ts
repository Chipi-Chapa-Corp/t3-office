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

export interface AnimatedAgentRig {
  readonly zoneId: string;
  readonly status: T3ThreadStatus | null;
  readonly root: THREE.Group;
  readonly head: THREE.Group;
  readonly leftArm: THREE.Mesh;
  readonly rightArm: THREE.Mesh;
  readonly monitorMaterials: THREE.MeshStandardMaterial[];
  readonly statusBadge: THREE.Sprite;
  readonly workHalo: THREE.Group | null;
  readonly doneRing: THREE.Mesh | null;
  readonly floorGlowMat: THREE.MeshBasicMaterial;
}

export interface BuiltOfficeWorld {
  readonly root: THREE.Group;
  readonly agentRigs: AnimatedAgentRig[];
  readonly newRoomSpinner: THREE.Mesh;
  readonly zoneFloorMats: Map<string, THREE.MeshBasicMaterial>;
  dispose(): void;
}

function createWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#b98a5b";
  ctx.fillRect(0, 0, 256, 256);

  const plankH = 32;
  const tones = ["#b88757", "#c49668", "#ae7d4e", "#bf9060", "#b58454", "#c79b6f", "#b08050", "#bd8d5d"];
  for (let row = 0; row < 8; row += 1) {
    ctx.fillStyle = tones[row % tones.length]!;
    ctx.fillRect(0, row * plankH, 256, plankH - 1);
    ctx.fillStyle = "rgba(62, 37, 16, 0.25)";
    ctx.fillRect(0, (row + 1) * plankH - 1, 256, 1);
    const splitX = ((row * 97 + 43) % 210) + 20;
    ctx.fillRect(splitX, row * plankH, 1.5, plankH);
    ctx.fillStyle = "rgba(255, 240, 215, 0.08)";
    ctx.fillRect(10, row * plankH + 8, 90, 2);
    ctx.fillRect(130, row * plankH + 18, 70, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTerrazzoTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#dad6ce";
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = "#d1ccc2";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);

  ctx.strokeStyle = "rgba(85, 78, 70, 0.16)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 126, 126);
  ctx.strokeRect(129, 129, 126, 126);

  const speckles = ["#94a3b8", "#a8a29e", "#c2b8a3", "#78716c"];
  for (let i = 0; i < 60; i += 1) {
    ctx.fillStyle = speckles[i % speckles.length]!;
    const sx = (i * 53 + 17) % 248;
    const sy = (i * 89 + 31) % 248;
    ctx.fillRect(sx, sy, 3, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTextSprite(
  text: string,
  options?: {
    bg?: string;
    border?: string;
    color?: string;
    fontSize?: number;
    scaleY?: number;
  },
): THREE.Sprite {
  const fontSize = options?.fontSize ?? 28;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = `700 ${fontSize}px Inter, -apple-system, sans-serif`;
  const textW = ctx.measureText(text).width;
  const padX = 24;
  const padY = 14;
  canvas.width = Math.max(96, Math.ceil(textW + padX * 2));
  canvas.height = Math.ceil(fontSize + padY * 2);

  ctx.font = `700 ${fontSize}px Inter, -apple-system, sans-serif`;
  ctx.fillStyle = options?.bg ?? "rgba(15, 23, 42, 0.9)";
  ctx.beginPath();
  ctx.roundRect(2, 2, canvas.width - 4, canvas.height - 4, 14);
  ctx.fill();

  if (options?.border) {
    ctx.strokeStyle = options.border;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.fillStyle = options?.color ?? "#f8fafc";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  const scaleY = options?.scaleY ?? 0.68;
  const aspect = canvas.width / canvas.height;
  sprite.scale.set(scaleY * aspect, scaleY, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function statusMeta(status: T3ThreadStatus | null): {
  label: string;
  bg: string;
  border: string;
  color: string;
  screenHex: number;
  emissiveIntensity: number;
} {
  switch (status) {
    case "running":
    case "starting":
    case "preparing":
      return {
        label: "⚡ WORKING",
        bg: "rgba(3, 105, 161, 0.94)",
        border: "#38bdf8",
        color: "#e0f2fe",
        screenHex: 0x38bdf8,
        emissiveIntensity: 1.15,
      };
    case "completed":
      return {
        label: "✓ DONE",
        bg: "rgba(6, 95, 70, 0.95)",
        border: "#34d399",
        color: "#d1fae5",
        screenHex: 0x10b981,
        emissiveIntensity: 0.9,
      };
    case "waiting":
    case "queued":
      return {
        label: "⏳ WAITING",
        bg: "rgba(146, 64, 14, 0.94)",
        border: "#fbbf24",
        color: "#fef3c7",
        screenHex: 0xf59e0b,
        emissiveIntensity: 0.75,
      };
    case "failed":
      return {
        label: "! ERROR",
        bg: "rgba(153, 27, 27, 0.95)",
        border: "#f87171",
        color: "#fee2e2",
        screenHex: 0xef4444,
        emissiveIntensity: 0.95,
      };
    default:
      return {
        label: "💤 IDLE",
        bg: "rgba(30, 41, 59, 0.82)",
        border: "rgba(148, 163, 184, 0.45)",
        color: "#94a3b8",
        screenHex: 0x334155,
        emissiveIntensity: 0.2,
      };
  }
}

function createPlantMesh(): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.24, 0.46, 10),
    new THREE.MeshStandardMaterial({ color: 0xb8613c, roughness: 0.8 }),
  );
  pot.position.y = 0.23;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);

  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.06, 10),
    new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 1 }),
  );
  soil.position.y = 0.45;
  g.add(soil);

  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.65 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x40916c, roughness: 0.6 });
  const foliageCoords: Array<[number, number, number, number, boolean]> = [
    [0, 0.85, 0, 0.36, false],
    [-0.22, 0.7, 0.14, 0.26, true],
    [0.24, 0.72, -0.12, 0.28, false],
    [0.06, 0.68, 0.24, 0.24, true],
    [-0.14, 0.74, -0.22, 0.25, true],
  ];
  for (const [x, y, z, r, alt] of foliageCoords) {
    const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), alt ? leafMat2 : leafMat1);
    leaf.position.set(x, y, z);
    leaf.castShadow = true;
    g.add(leaf);
  }
  return g;
}

function createLoungeProps(hallwayCenterX: number, hallwayCenterZ: number, hallW: number): THREE.Group {
  const g = new THREE.Group();
  const baseX = hallwayCenterX - hallW / 2 + 4.8;

  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.04, 3.6),
    new THREE.MeshStandardMaterial({ color: 0x5f7d6e, roughness: 0.95 }),
  );
  rug.position.set(baseX, 0.02, hallwayCenterZ);
  rug.receiveShadow = true;
  g.add(rug);

  const sofaMat = new THREE.MeshStandardMaterial({ color: 0x3c5268, roughness: 0.8 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0x516e8a, roughness: 0.85 });

  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.45, 1.15), sofaMat);
  sofaBase.position.set(baseX, 0.26, hallwayCenterZ - 1.0);
  sofaBase.castShadow = true;
  sofaBase.receiveShadow = true;
  g.add(sofaBase);

  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.8, 0.28), sofaMat);
  sofaBack.position.set(baseX, 0.65, hallwayCenterZ - 1.45);
  sofaBack.castShadow = true;
  g.add(sofaBack);

  for (const offset of [-0.75, 0.75]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.2, 0.88), cushionMat);
    cushion.position.set(baseX + offset, 0.56, hallwayCenterZ - 0.95);
    cushion.castShadow = true;
    g.add(cushion);
  }

  const table = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.14, 0.95),
    new THREE.MeshStandardMaterial({ color: 0x8b5a34, roughness: 0.65 }),
  );
  table.position.set(baseX, 0.44, hallwayCenterZ + 0.55);
  table.castShadow = true;
  table.receiveShadow = true;
  g.add(table);

  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.18, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }),
  );
  mug.position.set(baseX + 0.35, 0.6, hallwayCenterZ + 0.5);
  g.add(mug);

  const plant1 = createPlantMesh();
  plant1.position.set(baseX - 2.4, 0, hallwayCenterZ - 1.2);
  g.add(plant1);

  const plant2 = createPlantMesh();
  plant2.position.set(baseX + 2.5, 0, hallwayCenterZ + 1.2);
  g.add(plant2);

  return g;
}

function buildWorkstation(zone: OfficeZone, isMain: boolean): {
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
    opacity: 0.1,
  });
  const floorPad = new THREE.Mesh(new THREE.PlaneGeometry(zw - 0.2, zd - 0.2), floorGlowMat);
  floorPad.rotation.x = -Math.PI / 2;
  floorPad.position.y = 0.03;
  group.add(floorPad);

  if (!isMain) {
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.7,
      metalness: 0.1,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.5, roughness: 0.3 });
    const h = 1.25;
    const t = 0.1;

    const back = new THREE.Mesh(new THREE.BoxGeometry(zw - 0.1, h, t), wallMat);
    back.position.set(0, h / 2, -zd / 2 + 0.08);
    back.castShadow = true;
    back.receiveShadow = true;
    group.add(back);

    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(zw - 0.1, 0.06, t + 0.02), trimMat);
    backTrim.position.set(0, h + 0.03, -zd / 2 + 0.08);
    group.add(backTrim);

    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(t, h, zd * 0.72), wallMat);
      panel.position.set(side * (zw / 2 - 0.08), h / 2, -zd * 0.12);
      panel.castShadow = true;
      panel.receiveShadow = true;
      group.add(panel);
    }
  }

  const deskW = isMain ? Math.min(zw - 1.4, 5.2) : Math.min(zw - 0.9, 3.0);
  const deskD = isMain ? 1.45 : 1.15;
  const deskY = 0.92;
  const deskZ = isMain ? 0.55 : 0.42;

  const woodMat = new THREE.MeshStandardMaterial({
    color: isMain ? 0x8f5e38 : 0xa16f47,
    roughness: 0.55,
  });
  const legMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.5,
    roughness: 0.4,
  });

  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(deskW, 0.12, deskD), woodMat);
  deskTop.position.set(0, deskY, deskZ);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  group.add(deskTop);

  for (const lx of [-deskW / 2 + 0.18, deskW / 2 - 0.18]) {
    for (const lz of [deskZ - deskD / 2 + 0.14, deskZ + deskD / 2 - 0.14]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, deskY, 0.1), legMat);
      leg.position.set(lx, deskY / 2, lz);
      leg.castShadow = true;
      group.add(leg);
    }
  }

  const monitorMaterials: THREE.MeshStandardMaterial[] = [];
  const monitorOffsets = isMain ? [-0.72, 0.72] : [0];
  for (const mx of monitorOffsets) {
    const monW = isMain ? 1.15 : 0.95;
    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(monW, 0.68, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 }),
    );
    bezel.position.set(mx, deskY + 0.52, deskZ + 0.15);
    bezel.rotation.y = Math.PI;
    bezel.castShadow = true;
    group.add(bezel);

    const screenMat = new THREE.MeshStandardMaterial({
      color: meta.screenHex,
      emissive: meta.screenHex,
      emissiveIntensity: meta.emissiveIntensity,
      roughness: 0.2,
    });
    monitorMaterials.push(screenMat);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(monW - 0.12, 0.56), screenMat);
    screen.position.set(mx, deskY + 0.52, deskZ + 0.1);
    screen.rotation.y = Math.PI;
    group.add(screen);

    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.1), legMat);
    stand.position.set(mx, deskY + 0.14, deskZ + 0.18);
    group.add(stand);
  }

  const keyboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.04, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
  );
  keyboard.position.set(0, deskY + 0.08, deskZ - 0.28);
  group.add(keyboard);

  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.09, 0.18, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 }),
  );
  mug.position.set(deskW / 2 - 0.38, deskY + 0.15, deskZ - 0.18);
  group.add(mug);

  const seatZ = deskZ - 0.95;
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.72), chairMat);
  seat.position.set(0, 0.56, seatZ);
  seat.castShadow = true;
  group.add(seat);
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.75, 0.12), chairMat);
  chairBack.position.set(0, 0.95, seatZ - 0.34);
  chairBack.castShadow = true;
  group.add(chairBack);

  const agentRoot = new THREE.Group();
  agentRoot.position.set(0, 0.62, seatZ + 0.04);

  const accentColor = new THREE.Color(zone.accentColor);
  const torsoMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.55 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.4), torsoMat);
  torso.position.y = 0.36;
  torso.castShadow = true;
  agentRoot.add(torso);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.94, 0);
  const headMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.48, 0.46),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 }),
  );
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.16, 0.08),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: meta.screenHex,
      emissiveIntensity: meta.emissiveIntensity * 0.85,
      roughness: 0.15,
    }),
  );
  visor.position.set(0, 0.03, 0.22);
  headGroup.add(visor);

  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6),
    legMat,
  );
  antenna.position.set(0, 0.33, 0);
  headGroup.add(antenna);
  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 8, 8),
    new THREE.MeshStandardMaterial({
      color: meta.screenHex,
      emissive: meta.screenHex,
      emissiveIntensity: 1.2,
    }),
  );
  tip.position.set(0, 0.45, 0);
  headGroup.add(tip);
  agentRoot.add(headGroup);

  const armGeo = new THREE.BoxGeometry(0.16, 0.52, 0.16);
  const armMat = new THREE.MeshStandardMaterial({ color: accentColor.clone().multiplyScalar(0.85) });
  const leftArm = new THREE.Mesh(armGeo, armMat);
  leftArm.position.set(-0.38, 0.46, 0.24);
  leftArm.rotation.x = -1.15;
  leftArm.castShadow = true;
  agentRoot.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, armMat);
  rightArm.position.set(0.38, 0.46, 0.24);
  rightArm.rotation.x = -1.15;
  rightArm.castShadow = true;
  agentRoot.add(rightArm);

  group.add(agentRoot);

  let workHalo: THREE.Group | null = null;
  const isWorking =
    zone.status === "running" || zone.status === "starting" || zone.status === "preparing";
  if (isWorking) {
    workHalo = new THREE.Group();
    workHalo.position.set(0, 2.38, seatZ);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.04, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    ring.rotation.x = Math.PI / 2;
    workHalo.add(ring);
    for (let k = 0; k < 3; k += 1) {
      const angle = (k / 3) * Math.PI * 2;
      const orb = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.12, 0.12),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc }),
      );
      orb.position.set(Math.cos(angle) * 0.48, 0.08, Math.sin(angle) * 0.48);
      workHalo.add(orb);
    }
    group.add(workHalo);
  }

  let doneRing: THREE.Mesh | null = null;
  if (zone.status === "completed") {
    doneRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.045, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x34d399 }),
    );
    doneRing.rotation.x = Math.PI / 2;
    doneRing.position.set(0, 2.35, seatZ);
    group.add(doneRing);
  }

  const statusBadge = createTextSprite(meta.label, {
    bg: meta.bg,
    border: meta.border,
    color: meta.color,
    fontSize: 24,
    scaleY: 0.54,
  });
  statusBadge.position.set(0, 2.95, seatZ);
  group.add(statusBadge);

  const shortTitle =
    zone.label.length > (isMain ? 28 : 16)
      ? `${zone.label.slice(0, isMain ? 27 : 15)}…`
      : zone.label;
  const namePlate = createTextSprite(shortTitle, {
    bg: "rgba(15, 23, 42, 0.86)",
    border: zone.accentColor,
    color: "#f8fafc",
    fontSize: 22,
    scaleY: isMain ? 0.56 : 0.46,
  });
  namePlate.position.set(0, 1.85, deskZ + 0.55);
  group.add(namePlate);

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
      statusBadge,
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
): void {
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x243044, roughness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    transparent: true,
    opacity: 0.17,
    roughness: 0.12,
    metalness: 0.15,
  });
  const topRailMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

  const t = 0.16;
  const lowH = 0.55;
  const glassH = 1.25;

  const addSegment = (cx: number, cz: number, sx: number, sz: number) => {
    if (sx <= 0.05 && sz <= 0.05) return;
    const base = new THREE.Mesh(new THREE.BoxGeometry(sx, lowH, sz), baseMat);
    base.position.set(cx, lowH / 2, cz);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(sx, glassH, sz), glassMat);
    glass.position.set(cx, lowH + glassH / 2, cz);
    group.add(glass);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.08, sz), topRailMat);
    rail.position.set(cx, lowH + glassH + 0.04, cz);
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
}

export function buildOfficeWorld3D(layout: OfficeLayout): BuiltOfficeWorld {
  const root = new THREE.Group();
  const agentRigs: AnimatedAgentRig[] = [];
  const zoneFloorMats = new Map<string, THREE.MeshBasicMaterial>();

  const woodTex = createWoodTexture();
  const terrazzoTex = createTerrazzoTexture();

  const hw = layout.hallwayRect;
  const hallW = hw.w * WORLD_SCALE;
  const hallD = hw.h * WORLD_SCALE;
  const hallCX = toWorldX(hw.x + hw.w / 2);
  const hallCZ = toWorldZ(hw.y + hw.h / 2);

  const hallTex = terrazzoTex.clone();
  hallTex.needsUpdate = true;
  hallTex.repeat.set(Math.max(2, hallW / 3.2), Math.max(1, hallD / 3.2));

  const hallFloor = new THREE.Mesh(
    new THREE.BoxGeometry(hallW, 0.24, hallD),
    new THREE.MeshStandardMaterial({ map: hallTex, roughness: 0.72 }),
  );
  hallFloor.position.set(hallCX, -0.12, hallCZ);
  hallFloor.receiveShadow = true;
  root.add(hallFloor);

  root.add(createLoungeProps(hallCX, hallCZ, hallW));

  for (const room of layout.rooms) {
    const rw = room.rect.w * WORLD_SCALE;
    const rd = room.rect.h * WORLD_SCALE;
    const rx = toWorldX(room.rect.x);
    const rz = toWorldZ(room.rect.y);

    const roomWood = woodTex.clone();
    roomWood.needsUpdate = true;
    roomWood.repeat.set(Math.max(2, rw / 4), Math.max(2, rd / 4));

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(rw, 0.26, rd),
      new THREE.MeshStandardMaterial({ map: roomWood, roughness: 0.65 }),
    );
    floor.position.set(rx + rw / 2, -0.13, rz + rd / 2);
    floor.receiveShadow = true;
    root.add(floor);

    const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
    addGlassRoomWalls(root, {
      x: rx,
      z: rz,
      w: rw,
      d: rd,
      doorX: toWorldX(room.doorRect.x),
      doorW: room.doorRect.w * WORLD_SCALE,
      doorOnBottom,
    });

    const p1 = createPlantMesh();
    p1.position.set(rx + 0.85, 0, rz + 0.85);
    root.add(p1);

    const p2 = createPlantMesh();
    p2.position.set(rx + rw - 0.85, 0, rz + 0.85);
    root.add(p2);

    const sign = createTextSprite(room.projectName.toUpperCase(), {
      bg: "rgba(15, 23, 42, 0.92)",
      border: "#64748b",
      color: "#cbd5e1",
      fontSize: 20,
      scaleY: 0.45,
    });
    sign.position.set(
      toWorldX(room.doorRect.x + room.doorRect.w / 2),
      2.25,
      doorOnBottom ? rz + rd : rz,
    );
    root.add(sign);
  }

  for (const zone of layout.zones) {
    if (zone.kind !== "main_desk" && zone.kind !== "cubicle") continue;
    const { group, rig } = buildWorkstation(zone, zone.kind === "main_desk");
    root.add(group);
    agentRigs.push(rig);
    zoneFloorMats.set(zone.id, rig.floorGlowMat);
  }

  const door = layout.newRoomDoor;
  const dw = door.rect.w * WORLD_SCALE;
  const dd = door.rect.h * WORLD_SCALE;
  const dx = toWorldX(door.rect.x + door.rect.w / 2);
  const dz = toWorldZ(door.rect.y + door.rect.h / 2);

  const portalPadMat = new THREE.MeshStandardMaterial({
    color: 0x065f46,
    emissive: 0x10b981,
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const portalPad = new THREE.Mesh(new THREE.BoxGeometry(dw, 0.24, dd), portalPadMat);
  portalPad.position.set(dx, -0.12, dz);
  portalPad.receiveShadow = true;
  root.add(portalPad);

  const newRoomSpinner = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55, 0),
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
  );
  newRoomSpinner.position.set(dx, 1.4, dz);
  newRoomSpinner.castShadow = true;
  root.add(newRoomSpinner);

  const portalLabel = createTextSprite("+ New Room", {
    bg: "rgba(6, 78, 59, 0.94)",
    border: "#34d399",
    color: "#d1fae5",
    fontSize: 24,
    scaleY: 0.56,
  });
  portalLabel.position.set(dx, 2.4, dz);
  root.add(portalLabel);

  return {
    root,
    agentRigs,
    newRoomSpinner,
    zoneFloorMats,
    dispose() {
      woodTex.dispose();
      terrazzoTex.dispose();
      root.traverse((obj) => {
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
    },
  };
}
