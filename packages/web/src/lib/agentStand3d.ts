import * as THREE from "three";
import {
  computeStandKinds,
  type AgentStandKind,
  type OfficeZone,
  type T3StandSummary,
  type T3ThreadSummary,
} from "@t3-office/protocol";
import { WORLD_SCALE, toWorldX, toWorldZ } from "./office3dBuilder.ts";

export interface AgentStandHitData {
  readonly zoneId: string;
  readonly hostId: string;
  readonly threadId: string;
  readonly kind: AgentStandKind;
}

export interface AgentStandVec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface AgentStandPlacement {
  readonly kind: AgentStandKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotationY: number;
  readonly scale: number;
  readonly lookAt: AgentStandVec3;
  readonly cameraPos: AgentStandVec3;
}

export interface AgentStandUpdateOptions {
  readonly count: number;
  readonly accentHex?: number;
  readonly labels?: readonly string[];
}

export interface AgentStandMeshHandle {
  readonly group: THREE.Group;
  readonly hitMeshes: readonly THREE.Mesh[];
  readonly kind: AgentStandKind;
  setHitData(hit: AgentStandHitData): void;
  update(options: AgentStandUpdateOptions): void;
  setHovered(hovered: boolean): void;
  dispose(): void;
}

export interface CreateAgentStandOptions {
  readonly hitData?: AgentStandHitData;
  readonly labels?: readonly string[];
  readonly anisotropy?: number;
}

export interface ResolvedZoneStands {
  readonly stands: readonly AgentStandKind[];
  readonly counts: Readonly<Record<AgentStandKind, number>>;
}

const STAND_KIND_TITLE: Record<AgentStandKind, string> = {
  media: "MEDIA",
  browser: "BROWSER",
  device: "DEVICE",
};

const STAND_KIND_TINT: Record<AgentStandKind, string> = {
  media: "#93c5fd",
  browser: "#86efac",
  device: "#cbd5e1",
};

function hexToCss(hex: number): string {
  return `#${(hex & 0xffffff).toString(16).padStart(6, "0")}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawKindIcon(
  ctx: CanvasRenderingContext2D,
  kind: AgentStandKind,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (kind === "media") {
    drawRoundedRect(ctx, x, y, size, size * 0.84, 5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + size * 0.3, y + size * 0.28, size * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + size * 0.14, y + size * 0.7);
    ctx.lineTo(x + size * 0.44, y + size * 0.42);
    ctx.lineTo(x + size * 0.64, y + size * 0.58);
    ctx.lineTo(x + size * 0.84, y + size * 0.36);
    ctx.stroke();
  } else if (kind === "browser") {
    drawRoundedRect(ctx, x, y, size, size * 0.84, 5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y + size * 0.26);
    ctx.lineTo(x + size, y + size * 0.26);
    ctx.stroke();
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(x + 6 + i * 6, y + size * 0.13, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const phoneW = size * 0.62;
    const phoneX = x + (size - phoneW) / 2;
    drawRoundedRect(ctx, phoneX, y, phoneW, size * 0.92, 5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(phoneX + phoneW * 0.34, y + size * 0.78);
    ctx.lineTo(phoneX + phoneW * 0.66, y + size * 0.78);
    ctx.stroke();
  }

  ctx.restore();
}

function paintStandCanvas(
  canvas: HTMLCanvasElement,
  kind: AgentStandKind,
  count: number,
  accentHex: number,
  labels: readonly string[],
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const accentCss = hexToCss(accentHex);
  const kindTint = STAND_KIND_TINT[kind];

  ctx.clearRect(0, 0, w, h);

  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, "#10141d");
  bgGrad.addColorStop(1, "#090b10");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
  ctx.fillRect(0, 0, w, 72);
  ctx.fillStyle = "rgba(255, 255, 255, 0.09)";
  ctx.fillRect(0, 71, w, 1.5);

  drawKindIcon(ctx, kind, 28, 22, 30, kindTint);

  ctx.fillStyle = "#f1f5f9";
  ctx.font = "600 24px Inter, system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText(STAND_KIND_TITLE[kind], 72, 37);

  const countText = String(Math.max(0, count));
  ctx.font = "600 22px Inter, system-ui, sans-serif";
  const badgeW = Math.max(46, ctx.measureText(countText).width + 28);
  const badgeX = w - 26 - badgeW;
  drawRoundedRect(ctx, badgeX, 17, badgeW, 38, 19);
  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#f8fafc";
  ctx.textAlign = "center";
  ctx.fillText(countText, badgeX + badgeW / 2, 37);
  ctx.textAlign = "left";

  const padX = 28;
  const contentTop = 94;
  const contentW = w - padX * 2;
  const contentH = h - contentTop - 26;

  if (kind === "media") {
    const cols = count >= 5 ? 3 : 2;
    const rows = 2;
    const gap = 16;
    const tileW = (contentW - gap * (cols - 1)) / cols;
    const tileH = (contentH - gap * (rows - 1)) / rows;
    const tileCount = Math.min(cols * rows, Math.max(2, count));
    const palette = ["#1b2538", "#1a2930", "#222036", "#1e2734", "#1b2b28", "#272334"];

    for (let i = 0; i < tileCount; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const tx = padX + col * (tileW + gap);
      const ty = contentTop + row * (tileH + gap);

      drawRoundedRect(ctx, tx, ty, tileW, tileH, 12);
      ctx.fillStyle = palette[i % palette.length]!;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.11)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.save();
      ctx.clip();
      const innerGrad = ctx.createLinearGradient(tx, ty, tx + tileW, ty + tileH);
      innerGrad.addColorStop(0, "rgba(255, 255, 255, 0.06)");
      innerGrad.addColorStop(1, "rgba(0, 0, 0, 0.18)");
      ctx.fillStyle = innerGrad;
      ctx.fillRect(tx, ty, tileW, tileH);

      ctx.fillStyle = i === 0 ? accentCss : kindTint;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.arc(tx + tileW * 0.28, ty + tileH * 0.34, Math.min(tileW, tileH) * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(tx + 14, ty + tileH - 22);
      ctx.lineTo(tx + tileW * 0.42, ty + tileH * 0.48);
      ctx.lineTo(tx + tileW * 0.68, ty + tileH * 0.66);
      ctx.lineTo(tx + tileW - 14, ty + tileH * 0.38);
      ctx.lineTo(tx + tileW - 14, ty + tileH - 22);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      const label = labels[i];
      if (label) {
        ctx.fillStyle = "rgba(8, 10, 15, 0.74)";
        ctx.fillRect(tx, ty + tileH - 30, tileW, 30);
        ctx.fillStyle = "rgba(241, 245, 249, 0.85)";
        ctx.font = "500 14px Inter, system-ui, sans-serif";
        const trimmed = label.length > 18 ? `${label.slice(0, 17)}…` : label;
        ctx.fillText(trimmed, tx + 10, ty + tileH - 14);
      }
      ctx.restore();
    }
  } else if (kind === "browser") {
    const shown = Math.min(4, Math.max(1, count));
    const cols = shown === 1 ? 1 : 2;
    const rows = shown > 2 ? 2 : 1;
    const gap = 16;
    const cardW = (contentW - gap * (cols - 1)) / cols;
    const cardH = (contentH - gap * (rows - 1)) / rows;

    for (let i = 0; i < shown; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = padX + col * (cardW + gap);
      const cy = contentTop + row * (cardH + gap);

      drawRoundedRect(ctx, cx, cy, cardW, cardH, 12);
      ctx.fillStyle = "#121722";
      ctx.fill();
      ctx.strokeStyle = i === 0 ? "rgba(255, 255, 255, 0.22)" : "rgba(255, 255, 255, 0.1)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.save();
      ctx.clip();
      ctx.fillStyle = "#181e2c";
      ctx.fillRect(cx, cy, cardW, 34);
      for (let d = 0; d < 3; d += 1) {
        ctx.fillStyle = d === 0 && i === 0 ? kindTint : "rgba(255, 255, 255, 0.22)";
        ctx.beginPath();
        ctx.arc(cx + 16 + d * 12, cy + 17, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      drawRoundedRect(ctx, cx + 56, cy + 8, Math.max(40, cardW - 70), 18, 5);
      ctx.fillStyle = "rgba(8, 10, 16, 0.72)";
      ctx.fill();

      const label = labels[i];
      if (label) {
        ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
        ctx.font = "500 13px Inter, system-ui, sans-serif";
        const trimmed = label.length > 26 ? `${label.slice(0, 25)}…` : label;
        ctx.fillText(trimmed, cx + 64, cy + 17);
      }

      const bodyY = cy + 48;
      const innerW = cardW - 28;
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      drawRoundedRect(ctx, cx + 14, bodyY, innerW * 0.56, 16, 4);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
      drawRoundedRect(ctx, cx + 14, bodyY + 26, innerW, Math.max(24, cardH - 90), 8);
      ctx.fill();
      ctx.restore();
    }
  } else {
    const shown = Math.min(3, Math.max(1, count));
    const gap = 22;
    const maxPhoneW = Math.min(156, (contentW - gap * (shown - 1)) / shown);
    const phoneH = Math.min(contentH - 6, maxPhoneW * 1.92);
    const phoneW = phoneH / 1.92;
    const totalW = shown * phoneW + (shown - 1) * gap;
    const startX = padX + (contentW - totalW) / 2;
    const startY = contentTop + (contentH - phoneH) / 2;

    for (let i = 0; i < shown; i += 1) {
      const px = startX + i * (phoneW + gap);
      drawRoundedRect(ctx, px, startY, phoneW, phoneH, 24);
      ctx.fillStyle = "#161b26";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      drawRoundedRect(ctx, px + 8, startY + 8, phoneW - 16, phoneH - 16, 18);
      ctx.fillStyle = "#0b0f17";
      ctx.fill();

      drawRoundedRect(ctx, px + phoneW * 0.34, startY + 15, phoneW * 0.32, 8, 4);
      ctx.fillStyle = "#1e2433";
      ctx.fill();

      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      drawRoundedRect(ctx, px + 18, startY + 38, phoneW - 36, 44, 10);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
      drawRoundedRect(ctx, px + 18, startY + 92, phoneW - 36, 56, 10);
      ctx.fill();
      ctx.fillStyle = "rgba(147, 197, 253, 0.22)";
      drawRoundedRect(ctx, px + 18, startY + 160, (phoneW - 36) * 0.62, 18, 6);
      ctx.fill();

      const label = labels[i];
      if (label) {
        ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
        ctx.font = "500 13px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        const trimmed = label.length > 14 ? `${label.slice(0, 13)}…` : label;
        ctx.fillText(trimmed, px + phoneW / 2, startY + phoneH - 22);
        ctx.textAlign = "left";
      }
    }
  }
}

export function createAgentStandMesh(
  kind: AgentStandKind,
  count: number,
  accentHex: number,
  options?: CreateAgentStandOptions,
): AgentStandMeshHandle {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const hitMeshes: THREE.Mesh[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    materials.push(mat);
    return mat;
  };

  const frameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e222c,
      roughness: 0.3,
      metalness: 0.74,
    }),
  );
  const bezelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x11141c,
      roughness: 0.36,
      metalness: 0.56,
    }),
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.26,
      roughness: 0.28,
      metalness: 0.35,
    }),
  );

  const isMediaWall = kind === "media";
  const canvas = document.createElement("canvas");
  canvas.width = isMediaWall ? 1024 : 640;
  canvas.height = isMediaWall ? 1024 : 440;
  let currentCount = count;
  let currentAccentHex = accentHex;
  let currentLabels: readonly string[] = options?.labels ?? [];
  paintStandCanvas(canvas, kind, currentCount, currentAccentHex, currentLabels);

  const screenTex = new THREE.CanvasTexture(canvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = options?.anisotropy ?? 4;

  const screenMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: screenTex,
      emissiveMap: screenTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.22,
      roughness: 0.22,
      metalness: 0.08,
    }),
  );

  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x05070b,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );

  const shadowPad = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.96, 0.56)), shadowMat);
  shadowPad.rotation.x = -Math.PI / 2;
  shadowPad.position.set(0, 0.005, -0.02);
  group.add(shadowPad);

  const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.84, 0.042, 0.44)), frameMat);
  plinth.position.set(0, 0.021, -0.02);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const legGeo = trackGeo(new THREE.CylinderGeometry(0.021, 0.025, 1.38, 12));
  for (const side of [-1, 1] as const) {
    const leg = new THREE.Mesh(legGeo, frameMat);
    leg.position.set(side * 0.3, 0.69, -0.04);
    leg.rotation.z = side * 0.035;
    leg.castShadow = true;
    group.add(leg);
  }

  const rearBrace = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.017, 0.02, 1.04, 10)),
    frameMat,
  );
  rearBrace.position.set(0, 0.5, -0.18);
  rearBrace.rotation.x = 0.28;
  rearBrace.castShadow = true;
  group.add(rearBrace);

  const crossBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.64, 0.032, 0.036)), frameMat);
  crossBar.position.set(0, 0.48, -0.05);
  group.add(crossBar);

  const boardPivot = new THREE.Group();
  boardPivot.position.set(0, 1.24, 0.01);
  boardPivot.rotation.x = -0.14;
  group.add(boardPivot);

  const boardW = isMediaWall ? 2.65 : 1.24;
  const boardH = isMediaWall ? 2.15 : 0.86;
  const boardD = 0.044;
  if (isMediaWall) {
    boardPivot.position.set(0, 1.56, 0.01);
    boardPivot.rotation.x = -0.05;
  }

  const boardChassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(boardW, boardH, boardD)), bezelMat);
  boardChassis.castShadow = true;
  boardChassis.receiveShadow = true;
  boardPivot.add(boardChassis);
  hitMeshes.push(boardChassis);

  const accentRail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(boardW - 0.08, 0.018, 0.014)),
    accentMat,
  );
  accentRail.position.set(0, boardH / 2 + 0.008, 0.014);
  boardPivot.add(accentRail);

  const screenFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(boardW - 0.072, boardH - 0.072)),
    screenMat,
  );
  screenFace.position.set(0, 0, boardD / 2 + 0.004);
  boardPivot.add(screenFace);
  hitMeshes.push(screenFace);

  const hitProxyMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const hitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(boardW + 0.16, boardH + 0.22, 0.22)),
    hitProxyMat,
  );
  hitProxy.position.set(0, 0, 0.02);
  boardPivot.add(hitProxy);
  hitMeshes.push(hitProxy);

  const applyHitData = (hit: AgentStandHitData) => {
    group.userData.standHit = hit;
    for (const mesh of hitMeshes) {
      mesh.userData.standHit = hit;
    }
  };

  if (options?.hitData) {
    applyHitData(options.hitData);
  }

  let hovered = false;

  const applyHoverVisual = () => {
    screenMat.emissiveIntensity = hovered ? 0.38 : 0.22;
    accentMat.emissiveIntensity = hovered ? 0.56 : 0.26;
    const restY = isMediaWall ? 1.56 : 1.24;
    boardPivot.position.y = hovered ? restY + 0.03 : restY;
  };

  return {
    group,
    hitMeshes,
    kind,
    setHitData(hit: AgentStandHitData) {
      applyHitData(hit);
    },
    update(next: AgentStandUpdateOptions) {
      const nextAccent = next.accentHex ?? currentAccentHex;
      const nextLabels = next.labels ?? currentLabels;
      const labelsChanged =
        nextLabels.length !== currentLabels.length ||
        nextLabels.some((item, idx) => item !== currentLabels[idx]);
      if (
        next.count === currentCount &&
        nextAccent === currentAccentHex &&
        !labelsChanged
      ) {
        return;
      }
      currentCount = next.count;
      currentAccentHex = nextAccent;
      currentLabels = nextLabels;
      accentMat.color.setHex(currentAccentHex);
      accentMat.emissive.setHex(currentAccentHex);
      paintStandCanvas(canvas, kind, currentCount, currentAccentHex, currentLabels);
      screenTex.needsUpdate = true;
    },
    setHovered(nextHovered: boolean) {
      if (hovered === nextHovered) return;
      hovered = nextHovered;
      applyHoverVisual();
    },
    dispose() {
      screenTex.dispose();
      for (const geo of geometries) {
        geo.dispose();
      }
      for (const mat of materials) {
        mat.dispose();
      }
    },
  };
}

export function readStandHitFromObject(object: THREE.Object3D | null): AgentStandHitData | null {
  let curr: THREE.Object3D | null = object;
  while (curr) {
    const candidate = curr.userData?.standHit as AgentStandHitData | undefined;
    if (
      candidate &&
      typeof candidate.zoneId === "string" &&
      typeof candidate.hostId === "string" &&
      typeof candidate.threadId === "string" &&
      (candidate.kind === "media" || candidate.kind === "browser" || candidate.kind === "device")
    ) {
      return candidate;
    }
    curr = curr.parent;
  }
  return null;
}

export function computeStandPositions(
  zone: OfficeZone,
  facingSouth: boolean,
  standKinds: readonly AgentStandKind[],
): AgentStandPlacement[] {
  const kinds = standKinds.slice(0, 3);
  if (kinds.length === 0) return [];

  const isMain = zone.kind === "main_desk";
  const zw = zone.rect.w * WORLD_SCALE;
  const zd = zone.rect.h * WORLD_SCALE;
  const cx = toWorldX(zone.rect.x + zone.rect.w / 2);
  const cz = toWorldZ(zone.rect.y + zone.rect.h / 2);
  const dir: 1 | -1 = facingSouth ? -1 : 1;
  const baseFaceRotY = facingSouth ? Math.PI : 0;
  const scale = isMain ? 1 : 0.78;
  const halfBoardW = 0.66 * scale;
  const maxOffsetX = Math.max(1.5, zw / 2 - halfBoardW - 0.16);

  interface SlotSpec {
    readonly dx: number;
    readonly dz: number;
    readonly inwardYaw: number;
  }

  let slots: SlotSpec[];
  if (isMain) {
    const wingZ = dir * (-zd / 2 + 1.18);
    const innerX = Math.min(maxOffsetX, 3.35);
    const outerX = Math.min(maxOffsetX, 4.9);
    if (kinds.length === 1) {
      slots = [{ dx: innerX, dz: wingZ, inwardYaw: 0.24 }];
    } else if (kinds.length === 2) {
      slots = [
        { dx: -innerX, dz: wingZ, inwardYaw: -0.24 },
        { dx: innerX, dz: wingZ, inwardYaw: 0.24 },
      ];
    } else {
      slots = [
        { dx: -innerX, dz: wingZ + dir * 0.12, inwardYaw: -0.26 },
        { dx: Math.min(maxOffsetX, 3.22), dz: wingZ - dir * 0.08, inwardYaw: 0.18 },
        { dx: outerX, dz: wingZ + dir * 0.56, inwardYaw: 0.44 },
      ];
    }
  } else {
    const wingZ = dir * (-zd / 2 + 1.12);
    const sideX = Math.min(maxOffsetX, 2.02);
    if (kinds.length === 1) {
      slots = [{ dx: sideX, dz: wingZ, inwardYaw: 0.28 }];
    } else if (kinds.length === 2) {
      slots = [
        { dx: -sideX, dz: wingZ, inwardYaw: -0.28 },
        { dx: sideX, dz: wingZ, inwardYaw: 0.28 },
      ];
    } else {
      slots = [
        { dx: -sideX, dz: wingZ, inwardYaw: -0.28 },
        { dx: sideX, dz: wingZ - dir * 0.04, inwardYaw: 0.24 },
        { dx: Math.min(maxOffsetX, 2.08), dz: wingZ + dir * 1.06, inwardYaw: 0.48 },
      ];
    }
  }

  return kinds.map((kind, idx) => {
    const slot = slots[idx]!;
    const x = cx + slot.dx;
    const z = cz + slot.dz;
    const rotationY = baseFaceRotY - dir * slot.inwardYaw;
    const lookY = 1.24 * scale;
    const camDist = 2.55 * scale;
    const nx = Math.sin(rotationY);
    const nz = Math.cos(rotationY);
    return {
      kind,
      x,
      y: 0,
      z,
      rotationY,
      scale,
      lookAt: { x, y: lookY, z },
      cameraPos: {
        x: x + nx * camDist,
        y: 1.54 * scale,
        z: z + nz * camDist,
      },
    };
  });
}

export function resolveZoneStands(
  zone: OfficeZone,
  threads: readonly T3ThreadSummary[],
  standSummaryByKey?: ReadonlyMap<string, T3StandSummary>,
): ResolvedZoneStands {
  const zero: ResolvedZoneStands = {
    stands: [],
    counts: { media: 0, browser: 0, device: 0 },
  };
  if (!zone.hostId || !zone.threadId) {
    return zero;
  }

  const targetId = zone.targetThreadId ?? zone.threadId;
  const cached = standSummaryByKey?.get(`${zone.hostId}:${targetId}`);
  if (cached) {
    return {
      stands: cached.stands,
      counts: {
        media: cached.mediaCount,
        browser: cached.browserTabCount,
        device: cached.deviceCount,
      },
    };
  }

  const parentThread = threads.find(
    (t) => t.hostId === zone.hostId && t.id === zone.threadId,
  );
  if (!parentThread) return zero;

  if (zone.kind === "cubicle" && zone.subagentId) {
    const sub = parentThread.subagents.find((s) => s.id === zone.subagentId);
    if (!sub) return zero;
    const mediaCount = sub.mediaCount ?? 0;
    const browserTabCount = sub.browserTabCount ?? 0;
    const deviceCount = sub.deviceCount ?? 0;
    const stands =
      sub.stands ??
      computeStandKinds({ mediaCount, browserTabCount, deviceCount });
    return {
      stands,
      counts: {
        media: mediaCount,
        browser: browserTabCount,
        device: deviceCount,
      },
    };
  }

  const mediaCount = parentThread.mediaCount ?? 0;
  const browserTabCount = parentThread.browserTabCount ?? 0;
  const deviceCount = parentThread.deviceCount ?? 0;
  const stands =
    parentThread.stands ??
    computeStandKinds({ mediaCount, browserTabCount, deviceCount });
  return {
    stands,
    counts: {
      media: mediaCount,
      browser: browserTabCount,
      device: deviceCount,
    },
  };
}
