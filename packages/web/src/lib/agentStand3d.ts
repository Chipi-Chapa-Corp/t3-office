import * as THREE from "three";
import {
  computeStandKinds,
  type AgentStandKind,
  type OfficeZone,
  type T3StandSummary,
  type T3ThreadSummary,
} from "@t3-office/protocol";
import { WORLD_SCALE, toWorldX, toWorldZ } from "./office3dBuilder.ts";

export interface StandMediaItem {
  readonly id: string;
  readonly kind: "image" | "video" | "audio";
  readonly url: string;
  readonly name: string;
}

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
  readonly mediaItems?: readonly StandMediaItem[];
}

export interface AgentStandMeshHandle {
  readonly group: THREE.Group;
  readonly hitMeshes: readonly THREE.Mesh[];
  readonly screenMesh: THREE.Mesh;
  readonly kind: AgentStandKind;
  setHitData(hit: AgentStandHitData): void;
  update(options: AgentStandUpdateOptions): void;
  setHovered(hovered: boolean): void;
  setHoveredTile(index: number | null): void;
  scrollBy(deltaY: number): boolean;
  canScroll(): boolean;
  pickMediaAtUv(u: number, v: number): { readonly index: number; readonly item: StandMediaItem } | null;
  dispose(): void;
}

export interface CreateAgentStandOptions {
  readonly hitData?: AgentStandHitData;
  readonly labels?: readonly string[];
  readonly mediaItems?: readonly StandMediaItem[];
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

interface CachedMediaThumb {
  status: "loading" | "ready" | "error";
  source: HTMLImageElement | HTMLCanvasElement | null;
}

interface MediaBoardLayoutMetrics {
  readonly viewX: number;
  readonly viewY: number;
  readonly viewW: number;
  readonly viewH: number;
  readonly cols: number;
  readonly gap: number;
  readonly tileW: number;
  readonly tileH: number;
  readonly totalContentH: number;
  readonly maxScrollY: number;
}

function computeMediaBoardMetrics(
  canvasW: number,
  canvasH: number,
  itemCount: number,
): MediaBoardLayoutMetrics {
  const viewX = 28;
  const viewY = 92;
  const viewW = canvasW - viewX - 36;
  const viewH = canvasH - viewY - 26;
  const cols = itemCount <= 1 ? 1 : itemCount === 2 ? 2 : 3;
  const gap = 22;
  const tileW = (viewW - gap * (cols - 1)) / cols;
  const tileH =
    cols === 1
      ? Math.min(viewH, Math.round(tileW * 0.62))
      : cols === 2
        ? Math.min(viewH, Math.round(tileW * 0.78))
        : Math.round(tileW * 0.74);
  const rows = Math.max(1, Math.ceil(Math.max(1, itemCount) / cols));
  const totalContentH = rows * tileH + Math.max(0, rows - 1) * gap;
  const maxScrollY = Math.max(0, totalContentH - viewH);
  return { viewX, viewY, viewW, viewH, cols, gap, tileW, tileH, totalContentH, maxScrollY };
}

function visibleMediaRange(metrics: MediaBoardLayoutMetrics, scrollY: number, count: number) {
  const stride = metrics.tileH + metrics.gap;
  const start = Math.floor(scrollY / stride) * metrics.cols;
  const end = Math.ceil((scrollY + metrics.viewH) / stride) * metrics.cols;
  return { start, end: Math.min(count, end) };
}

function drawCoverSource(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLCanvasElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom = 1,
): void {
  const sw = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const sh = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (sw <= 0 || sh <= 0) return;
  const scale = Math.max(dw / sw, dh / sh) * zoom;
  const rw = sw * scale;
  const rh = sh * scale;
  const rx = dx + (dw - rw) / 2;
  const ry = dy + (dh - rh) / 2;
  ctx.drawImage(source, rx, ry, rw, rh);
}

function paintMediaWallCanvas(
  canvas: HTMLCanvasElement,
  items: readonly StandMediaItem[],
  fallbackCount: number,
  accentHex: number,
  scrollY: number,
  hoveredIndex: number | null,
  cache: ReadonlyMap<string, CachedMediaThumb>,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const accentCss = hexToCss(accentHex);
  const displayCount = items.length > 0 ? items.length : fallbackCount;

  ctx.clearRect(0, 0, w, h);

  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, "#111620");
  bgGrad.addColorStop(1, "#090c12");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
  ctx.fillRect(0, 0, w, 74);
  ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
  ctx.fillRect(0, 73, w, 1.5);

  drawKindIcon(ctx, "media", 28, 20, 34, STAND_KIND_TINT.media);

  ctx.fillStyle = "#f1f5f9";
  ctx.font = "600 28px Inter, system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText("MEDIA", 76, 38);

  const countText = String(Math.max(0, displayCount));
  ctx.font = "600 24px Inter, system-ui, sans-serif";
  const badgeW = Math.max(54, ctx.measureText(countText).width + 32);
  const badgeX = 186;
  drawRoundedRect(ctx, badgeX, 17, badgeW, 40, 20);
  ctx.fillStyle = "rgba(255, 255, 255, 0.09)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#f8fafc";
  ctx.textAlign = "center";
  ctx.fillText(countText, badgeX + badgeW / 2, 38);
  ctx.textAlign = "left";

  const metrics = computeMediaBoardMetrics(w, h, items.length);
  if (metrics.maxScrollY > 0) {
    ctx.fillStyle = "rgba(226, 232, 240, 0.56)";
    ctx.font = "500 20px Inter, system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("Scroll wheel • Click to enlarge", w - 34, 38);
    ctx.textAlign = "left";
  } else if (items.length > 0) {
    ctx.fillStyle = "rgba(226, 232, 240, 0.52)";
    ctx.font = "500 20px Inter, system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("Click any item to enlarge", w - 34, 38);
    ctx.textAlign = "left";
  }

  if (items.length === 0) {
    ctx.fillStyle = "rgba(226, 232, 240, 0.52)";
    ctx.font = "500 28px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(fallbackCount > 0 ? "Loading media…" : "No media yet", w / 2, h / 2);
    ctx.textAlign = "left";
    return;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(metrics.viewX, metrics.viewY, metrics.viewW, metrics.viewH);
  ctx.clip();

  const { start, end } = visibleMediaRange(metrics, scrollY, items.length);
  for (let i = start; i < end; i += 1) {
    const item = items[i]!;
    const col = i % metrics.cols;
    const row = Math.floor(i / metrics.cols);
    const tx = metrics.viewX + col * (metrics.tileW + metrics.gap);
    const ty = metrics.viewY + row * (metrics.tileH + metrics.gap) - scrollY;

    const isHover = hoveredIndex === i;
    drawRoundedRect(ctx, tx, ty, metrics.tileW, metrics.tileH, 16);
    ctx.fillStyle = "#161d2b";
    ctx.fill();

    ctx.save();
    drawRoundedRect(ctx, tx, ty, metrics.tileW, metrics.tileH, 16);
    ctx.clip();

    const thumb = cache.get(item.url);
    if (thumb?.status === "ready" && thumb.source) {
      drawCoverSource(ctx, thumb.source, tx, ty, metrics.tileW, metrics.tileH, isHover ? 1.04 : 1);
    } else if (item.kind === "audio") {
      const aGrad = ctx.createLinearGradient(tx, ty, tx + metrics.tileW, ty + metrics.tileH);
      aGrad.addColorStop(0, "#1c2538");
      aGrad.addColorStop(1, "#101622");
      ctx.fillStyle = aGrad;
      ctx.fillRect(tx, ty, metrics.tileW, metrics.tileH);
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 4;
      const cx = tx + metrics.tileW / 2;
      const cy = ty + metrics.tileH / 2 - 14;
      ctx.beginPath();
      ctx.arc(cx - 16, cy + 20, 11, 0, Math.PI * 2);
      ctx.arc(cx + 22, cy + 12, 11, 0, Math.PI * 2);
      ctx.moveTo(cx - 5, cy + 20);
      ctx.lineTo(cx - 5, cy - 28);
      ctx.lineTo(cx + 33, cy - 36);
      ctx.lineTo(cx + 33, cy + 12);
      ctx.stroke();
    } else {
      const loadGrad = ctx.createLinearGradient(tx, ty, tx + metrics.tileW, ty + metrics.tileH);
      loadGrad.addColorStop(0, "#182131");
      loadGrad.addColorStop(1, "#101622");
      ctx.fillStyle = loadGrad;
      ctx.fillRect(tx, ty, metrics.tileW, metrics.tileH);
      ctx.fillStyle = "rgba(226, 232, 240, 0.45)";
      ctx.font = "500 20px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        thumb?.status === "error" ? "Preview unavailable" : "Loading…",
        tx + metrics.tileW / 2,
        ty + metrics.tileH / 2 - 10,
      );
      ctx.textAlign = "left";
    }

    if (item.kind === "video") {
      const cx = tx + metrics.tileW / 2;
      const cy = ty + metrics.tileH / 2 - 12;
      ctx.fillStyle = "rgba(9, 12, 18, 0.62)";
      ctx.beginPath();
      ctx.arc(cx, cy, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 14);
      ctx.lineTo(cx + 16, cy);
      ctx.lineTo(cx - 10, cy + 14);
      ctx.closePath();
      ctx.fill();

      drawRoundedRect(ctx, tx + 14, ty + 14, 92, 32, 16);
      ctx.fillStyle = "rgba(9, 12, 18, 0.74)";
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.font = "600 17px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("VIDEO", tx + 60, ty + 31);
      ctx.textAlign = "left";
    }

    const capH = 44;
    const capGrad = ctx.createLinearGradient(tx, ty + metrics.tileH - capH - 18, tx, ty + metrics.tileH);
    capGrad.addColorStop(0, "rgba(8, 10, 15, 0)");
    capGrad.addColorStop(0.45, "rgba(8, 10, 15, 0.72)");
    capGrad.addColorStop(1, "rgba(8, 10, 15, 0.92)");
    ctx.fillStyle = capGrad;
    ctx.fillRect(tx, ty + metrics.tileH - capH - 18, metrics.tileW, capH + 18);

    ctx.fillStyle = "#f1f5f9";
    ctx.font = "500 20px Inter, system-ui, sans-serif";
    const maxChars = Math.max(12, Math.floor((metrics.tileW - 28) / 11));
    const trimmed = item.name.length > maxChars ? `${item.name.slice(0, maxChars - 1)}…` : item.name;
    ctx.fillText(trimmed, tx + 14, ty + metrics.tileH - 20);
    ctx.restore();

    drawRoundedRect(ctx, tx, ty, metrics.tileW, metrics.tileH, 16);
    ctx.strokeStyle = isHover ? "rgba(255, 255, 255, 0.92)" : "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = isHover ? 4.5 : 2;
    ctx.stroke();
  }

  ctx.restore();

  if (metrics.maxScrollY > 0) {
    const trackX = w - 22;
    const trackW = 10;
    drawRoundedRect(ctx, trackX, metrics.viewY, trackW, metrics.viewH, 5);
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fill();

    const thumbRatio = Math.max(0.14, metrics.viewH / Math.max(metrics.viewH, metrics.totalContentH));
    const thumbH = Math.round(metrics.viewH * thumbRatio);
    const thumbY =
      metrics.viewY + Math.round((scrollY / metrics.maxScrollY) * (metrics.viewH - thumbH));
    drawRoundedRect(ctx, trackX, thumbY, trackW, thumbH, 5);
    ctx.fillStyle = "rgba(226, 232, 240, 0.56)";
    ctx.fill();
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
  canvas.width = isMediaWall ? 1536 : 640;
  canvas.height = isMediaWall ? 1072 : 440;
  let currentCount = count;
  let currentAccentHex = accentHex;
  let currentLabels: readonly string[] = options?.labels ?? [];
  let currentMediaItems: readonly StandMediaItem[] = options?.mediaItems ?? [];
  let mediaScrollY = 0;
  let hoveredTileIndex: number | null = null;
  let disposed = false;
  const mediaThumbCache = new Map<string, CachedMediaThumb>();

  const screenTex = new THREE.CanvasTexture(canvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = options?.anisotropy ?? 8;

  const repaint = () => {
    if (disposed) return;
    if (isMediaWall) {
      const metrics = computeMediaBoardMetrics(canvas.width, canvas.height, currentMediaItems.length);
      mediaScrollY = Math.max(0, Math.min(metrics.maxScrollY, mediaScrollY));
      const { start, end } = visibleMediaRange(metrics, mediaScrollY, currentMediaItems.length);
      ensureMediaThumbs(currentMediaItems.slice(start, end));
      paintMediaWallCanvas(
        canvas,
        currentMediaItems,
        currentCount,
        currentAccentHex,
        mediaScrollY,
        hoveredTileIndex,
        mediaThumbCache,
      );
    } else {
      paintStandCanvas(canvas, kind, currentCount, currentAccentHex, currentLabels);
    }
    screenTex.needsUpdate = true;
  };

  const ensureMediaThumbs = (items: readonly StandMediaItem[]) => {
    if (!isMediaWall || typeof document === "undefined") return;
    const activeUrls = new Set(items.map((item) => item.url));
    for (const url of Array.from(mediaThumbCache.keys())) {
      if (!activeUrls.has(url)) {
        mediaThumbCache.delete(url);
      }
    }
    for (const item of items) {
      if (item.kind === "audio" || mediaThumbCache.has(item.url)) continue;
      const entry: CachedMediaThumb = { status: "loading", source: null };
      mediaThumbCache.set(item.url, entry);
      if (item.kind === "image") {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.decoding = "async";
        img.onload = () => {
          if (disposed) return;
          entry.status = "ready";
          entry.source = img;
          repaint();
        };
        img.onerror = () => {
          if (disposed) return;
          entry.status = "error";
          repaint();
        };
        img.src = item.url;
      } else if (item.kind === "video") {
        const video = document.createElement("video");
        video.muted = true;
        video.playsInline = true;
        video.preload = "metadata";
        video.crossOrigin = "anonymous";
        let captured = false;
        const captureFrame = () => {
          if (captured || disposed) return;
          if (video.videoWidth <= 0 || video.videoHeight <= 0) return;
          captured = true;
          try {
            const thumb = document.createElement("canvas");
            thumb.width = 480;
            thumb.height = Math.max(180, Math.round((480 * video.videoHeight) / video.videoWidth));
            const tctx = thumb.getContext("2d");
            tctx?.drawImage(video, 0, 0, thumb.width, thumb.height);
            entry.status = "ready";
            entry.source = thumb;
          } catch {
            entry.status = "error";
          } finally {
            video.pause();
            video.removeAttribute("src");
            video.load();
          }
          repaint();
        };
        video.addEventListener("loadeddata", () => {
          if (video.duration > 0.25 && video.currentTime < 0.05) {
            try {
              video.currentTime = Math.min(0.25, video.duration * 0.15);
            } catch {
              captureFrame();
            }
          } else {
            captureFrame();
          }
        });
        video.addEventListener("seeked", captureFrame);
        video.addEventListener("error", () => {
          if (disposed || captured) return;
          captured = true;
          entry.status = "error";
          repaint();
        });
        video.src = item.url;
      }
    }
  };

  repaint();

  const screenMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: screenTex,
      emissiveMap: screenTex,
      emissive: 0xffffff,
      emissiveIntensity: isMediaWall ? 0.42 : 0.22,
      roughness: 0.24,
      metalness: 0.06,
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

  const shadowPad = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(isMediaWall ? 3.2 : 0.96, isMediaWall ? 0.72 : 0.56)),
    shadowMat,
  );
  shadowPad.rotation.x = -Math.PI / 2;
  shadowPad.position.set(0, 0.005, -0.02);
  group.add(shadowPad);

  const plinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(isMediaWall ? 2.7 : 0.84, 0.048, isMediaWall ? 0.52 : 0.44)),
    frameMat,
  );
  plinth.position.set(0, 0.024, -0.02);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const legHeight = isMediaWall ? 1.82 : 1.38;
  const legSpread = isMediaWall ? 1.12 : 0.3;
  const legGeo = trackGeo(
    new THREE.CylinderGeometry(isMediaWall ? 0.032 : 0.021, isMediaWall ? 0.038 : 0.025, legHeight, 12),
  );
  for (const side of [-1, 1] as const) {
    const leg = new THREE.Mesh(legGeo, frameMat);
    leg.position.set(side * legSpread, legHeight / 2, -0.05);
    leg.rotation.z = side * (isMediaWall ? 0.02 : 0.035);
    leg.castShadow = true;
    group.add(leg);
  }

  const rearBrace = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.02, 0.024, isMediaWall ? 1.24 : 1.04, 10)),
    frameMat,
  );
  rearBrace.position.set(0, isMediaWall ? 0.58 : 0.5, -0.2);
  rearBrace.rotation.x = 0.28;
  rearBrace.castShadow = true;
  group.add(rearBrace);

  const crossBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(isMediaWall ? 2.28 : 0.64, 0.036, 0.04)),
    frameMat,
  );
  crossBar.position.set(0, isMediaWall ? 0.56 : 0.48, -0.05);
  group.add(crossBar);

  const restY = isMediaWall ? 1.84 : 1.24;
  const boardPivot = new THREE.Group();
  boardPivot.position.set(0, restY, 0.015);
  boardPivot.rotation.x = isMediaWall ? -0.06 : -0.14;
  group.add(boardPivot);

  const boardW = isMediaWall ? 3.8 : 1.24;
  const boardH = isMediaWall ? 2.65 : 0.86;
  const boardD = isMediaWall ? 0.064 : 0.044;

  const boardChassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(boardW, boardH, boardD)), bezelMat);
  boardChassis.castShadow = true;
  boardChassis.receiveShadow = true;
  boardPivot.add(boardChassis);

  const accentRail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(boardW - 0.1, 0.022, 0.016)),
    accentMat,
  );
  accentRail.position.set(0, boardH / 2 + 0.01, 0.016);
  boardPivot.add(accentRail);

  const screenFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(boardW - 0.088, boardH - 0.088)),
    screenMat,
  );
  screenFace.position.set(0, 0, boardD / 2 + 0.005);
  boardPivot.add(screenFace);
  hitMeshes.push(screenFace);
  hitMeshes.push(boardChassis);

  if (!isMediaWall) {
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
  }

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
    screenMat.emissiveIntensity = isMediaWall
      ? hovered
        ? 0.54
        : 0.42
      : hovered
        ? 0.38
        : 0.22;
    accentMat.emissiveIntensity = hovered ? 0.56 : 0.26;
    if (!isMediaWall) {
      boardPivot.position.y = hovered ? restY + 0.03 : restY;
    }
  };

  return {
    group,
    hitMeshes,
    screenMesh: screenFace,
    kind,
    setHitData(hit: AgentStandHitData) {
      applyHitData(hit);
    },
    update(next: AgentStandUpdateOptions) {
      const nextAccent = next.accentHex ?? currentAccentHex;
      const nextLabels = next.labels ?? currentLabels;
      const nextMedia = next.mediaItems ?? currentMediaItems;
      const labelsChanged =
        nextLabels.length !== currentLabels.length ||
        nextLabels.some((item, idx) => item !== currentLabels[idx]);
      const mediaChanged =
        isMediaWall &&
        (nextMedia.length !== currentMediaItems.length ||
          nextMedia.some(
            (item, idx) =>
              item.id !== currentMediaItems[idx]?.id ||
              item.url !== currentMediaItems[idx]?.url ||
              item.name !== currentMediaItems[idx]?.name,
          ));
      if (
        next.count === currentCount &&
        nextAccent === currentAccentHex &&
        !labelsChanged &&
        !mediaChanged
      ) {
        return;
      }
      currentCount = next.count;
      currentAccentHex = nextAccent;
      currentLabels = nextLabels;
      if (isMediaWall) {
        currentMediaItems = nextMedia;
        if (hoveredTileIndex !== null && hoveredTileIndex >= currentMediaItems.length) {
          hoveredTileIndex = null;
        }
      }
      accentMat.color.setHex(currentAccentHex);
      accentMat.emissive.setHex(currentAccentHex);
      repaint();
    },
    setHovered(nextHovered: boolean) {
      if (hovered === nextHovered) return;
      hovered = nextHovered;
      if (!hovered && hoveredTileIndex !== null) {
        hoveredTileIndex = null;
        repaint();
      }
      applyHoverVisual();
    },
    setHoveredTile(index: number | null) {
      if (!isMediaWall || hoveredTileIndex === index) return;
      hoveredTileIndex = index;
      repaint();
    },
    scrollBy(deltaY: number): boolean {
      if (!isMediaWall || currentMediaItems.length === 0) return false;
      const metrics = computeMediaBoardMetrics(canvas.width, canvas.height, currentMediaItems.length);
      if (metrics.maxScrollY <= 0) return false;
      const step = Math.sign(deltaY) * Math.min(260, Math.max(48, Math.abs(deltaY) * 1.4));
      const nextScroll = Math.max(0, Math.min(metrics.maxScrollY, mediaScrollY + step));
      if (Math.abs(nextScroll - mediaScrollY) < 0.5) return false;
      mediaScrollY = nextScroll;
      repaint();
      return true;
    },
    canScroll(): boolean {
      if (!isMediaWall || currentMediaItems.length === 0) return false;
      const metrics = computeMediaBoardMetrics(canvas.width, canvas.height, currentMediaItems.length);
      return metrics.maxScrollY > 0;
    },
    pickMediaAtUv(u: number, v: number) {
      if (!isMediaWall || currentMediaItems.length === 0) return null;
      const px = u * canvas.width;
      const py = (1 - v) * canvas.height;
      const metrics = computeMediaBoardMetrics(canvas.width, canvas.height, currentMediaItems.length);
      if (
        px < metrics.viewX ||
        px > metrics.viewX + metrics.viewW ||
        py < metrics.viewY ||
        py > metrics.viewY + metrics.viewH
      ) {
        return null;
      }
      const relX = px - metrics.viewX;
      const relY = py - metrics.viewY + mediaScrollY;
      const cellW = metrics.tileW + metrics.gap;
      const cellH = metrics.tileH + metrics.gap;
      const col = Math.floor(relX / cellW);
      const row = Math.floor(relY / cellH);
      if (col < 0 || col >= metrics.cols || row < 0) return null;
      const inTileX = relX - col * cellW;
      const inTileY = relY - row * cellH;
      if (inTileX > metrics.tileW || inTileY > metrics.tileH) return null;
      const index = row * metrics.cols + col;
      const item = currentMediaItems[index];
      if (!item) return null;
      return { index, item };
    },
    dispose() {
      disposed = true;
      mediaThumbCache.clear();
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

  const deskHalfW = (isMain ? Math.min(zw - 1.4, 4.3) : Math.min(zw - 1.3, 2.75)) / 2;

  return kinds.map((kind, idx) => {
    const slot = slots[idx]!;
    const side = slot.dx >= 0 ? 1 : -1;
    const isMedia = kind === "media";
    const kindHalfW = (isMedia ? 1.92 : 0.66) * scale;
    let dx = slot.dx;
    let dz = slot.dz;
    let yaw = isMedia ? side * 0.14 : slot.inwardYaw;

    if (isMedia) {
      const minClearDx = deskHalfW + kindHalfW + 0.55;
      const roomAllowableDx = Math.max(zw / 2 - kindHalfW - 0.15, isMain ? 5.9 : zw / 2 - 0.4);
      if (minClearDx <= roomAllowableDx) {
        dx = side * Math.max(Math.abs(slot.dx), minClearDx);
      } else {
        dx = side * Math.max(deskHalfW + 0.65, zw / 2 - 0.35);
        dz = slot.dz + dir * 1.55;
        yaw = side * (Math.PI / 2 - 0.16);
      }
    } else {
      const kindMaxOffsetX = Math.max(1.2, zw / 2 - kindHalfW - 0.22);
      const minClearDx = deskHalfW + kindHalfW + 0.35;
      dx = side * Math.min(kindMaxOffsetX, Math.max(Math.abs(slot.dx), minClearDx));
    }

    const x = cx + dx;
    const z = cz + dz;
    const rotationY = baseFaceRotY - dir * yaw;
    const lookY = (isMedia ? 1.84 : 1.24) * scale;
    const camDist = (isMedia ? 4.4 : 2.55) * scale;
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
        y: (isMedia ? 2.15 : 1.54) * scale,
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
