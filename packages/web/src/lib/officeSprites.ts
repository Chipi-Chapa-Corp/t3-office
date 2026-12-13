import type { Facing, T3ThreadStatus } from "@t3-office/protocol";

const HAIR_PALETTE = ["#2b1d16", "#5a3825", "#c98a3b", "#1f2937", "#7c2d12", "#3b2f4a"];
const SKIN_PALETTE = ["#f6d0b1", "#e8b48c", "#d69a6c", "#f9dcc4"];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function createWoodFloorPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement("canvas");
  tile.width = 64;
  tile.height = 32;
  const g = tile.getContext("2d");
  if (!g) return null;

  g.fillStyle = "#c49a6c";
  g.fillRect(0, 0, 64, 32);

  g.fillStyle = "#bc9163";
  g.fillRect(0, 0, 64, 15);
  g.fillStyle = "#caa276";
  g.fillRect(0, 16, 64, 15);

  g.fillStyle = "rgba(84, 52, 26, 0.22)";
  g.fillRect(0, 15, 64, 1);
  g.fillRect(0, 31, 64, 1);
  g.fillRect(32, 0, 1, 15);
  g.fillRect(12, 16, 1, 15);

  g.fillStyle = "rgba(255, 240, 215, 0.08)";
  g.fillRect(4, 3, 18, 2);
  g.fillRect(40, 9, 16, 2);
  g.fillRect(22, 21, 24, 2);

  return ctx.createPattern(tile, "repeat");
}

export function createHallwayTilePattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement("canvas");
  tile.width = 48;
  tile.height = 48;
  const g = tile.getContext("2d");
  if (!g) return null;

  g.fillStyle = "#d9d4cb";
  g.fillRect(0, 0, 48, 48);

  g.fillStyle = "#cfc9be";
  g.fillRect(0, 0, 24, 24);
  g.fillRect(24, 24, 24, 24);

  g.fillStyle = "rgba(92, 84, 74, 0.14)";
  g.fillRect(0, 23, 48, 1);
  g.fillRect(0, 47, 48, 1);
  g.fillRect(23, 0, 1, 48);
  g.fillRect(47, 0, 1, 48);

  return ctx.createPattern(tile, "repeat");
}

export function drawPlant(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.fillStyle = "rgba(18, 20, 26, 0.24)";
  ctx.beginPath();
  ctx.ellipse(x, y + 11, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#a85a3a";
  ctx.fillRect(x - 8, y + 1, 16, 10);
  ctx.fillStyle = "#c9734f";
  ctx.fillRect(x - 10, y - 2, 20, 4);

  ctx.fillStyle = "#2d6a4f";
  ctx.beginPath();
  ctx.arc(x - 7, y - 7, 7, 0, Math.PI * 2);
  ctx.arc(x + 7, y - 7, 7, 0, Math.PI * 2);
  ctx.arc(x, y - 12, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#40916c";
  ctx.beginPath();
  ctx.arc(x - 4, y - 10, 5, 0, Math.PI * 2);
  ctx.arc(x + 5, y - 9, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawLoungeProps(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  const rugX = x + 36;
  const rugY = y + 22;
  const rugW = Math.min(220, w - 80);
  const rugH = h - 44;

  ctx.fillStyle = "#7c9885";
  ctx.fillRect(rugX, rugY, rugW, rugH);
  ctx.strokeStyle = "#b5c9ba";
  ctx.lineWidth = 3;
  ctx.strokeRect(rugX + 6, rugY + 6, rugW - 12, rugH - 12);

  const sofaX = rugX + 18;
  const sofaY = rugY + 12;
  ctx.fillStyle = "rgba(15, 23, 42, 0.18)";
  ctx.fillRect(sofaX + 3, sofaY + 5, 84, 30);
  ctx.fillStyle = "#4a5d6e";
  ctx.fillRect(sofaX, sofaY, 84, 28);
  ctx.fillStyle = "#62798d";
  ctx.fillRect(sofaX + 6, sofaY + 8, 34, 18);
  ctx.fillRect(sofaX + 44, sofaY + 8, 34, 18);
  ctx.fillStyle = "#364654";
  ctx.fillRect(sofaX, sofaY, 84, 8);

  const tableX = sofaX + 18;
  const tableY = sofaY + 38;
  ctx.fillStyle = "rgba(15, 23, 42, 0.18)";
  ctx.fillRect(tableX + 2, tableY + 4, 48, 22);
  ctx.fillStyle = "#8c5e3c";
  ctx.fillRect(tableX, tableY, 48, 20);
  ctx.fillStyle = "#a8744f";
  ctx.fillRect(tableX + 2, tableY + 2, 44, 14);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(tableX + 12, tableY + 6, 5, 5);
  ctx.fillStyle = "#78350f";
  ctx.fillRect(tableX + 13, tableY + 7, 3, 3);

  drawPlant(ctx, x + 18, y + 24);
  drawPlant(ctx, x + w - 22, y + h - 22);
  ctx.restore();
}

export function drawOfficeChair(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.25)";
  ctx.beginPath();
  ctx.ellipse(x, y + 8, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#334155";
  ctx.fillRect(x - 10, y - 6, 20, 14);
  ctx.fillStyle = "#475569";
  ctx.fillRect(x - 8, y - 4, 16, 10);
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(x - 11, y - 9, 22, 5);
  ctx.restore();
}

export function drawWorkstationDesk(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  status: T3ThreadStatus | null,
  time: number,
  isMain: boolean,
): void {
  const isBusy = status === "running" || status === "starting" || status === "preparing";
  ctx.save();

  ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
  ctx.fillRect(x + 3, y + 6, w, h);

  ctx.fillStyle = isMain ? "#6e472b" : "#7c5538";
  ctx.fillRect(x, y + h - 7, w, 7);
  ctx.fillStyle = isMain ? "#9c6b43" : "#ad7c54";
  ctx.fillRect(x, y, w, h - 6);
  ctx.fillStyle = "rgba(255, 244, 224, 0.16)";
  ctx.fillRect(x + 2, y + 2, w - 4, 3);

  const monitorW = isMain ? 30 : 22;
  const monitorH = 14;
  const screenColor = isBusy
    ? "#0ea5e9"
    : status === "completed"
      ? "#10b981"
      : status === "waiting"
        ? "#f59e0b"
        : "#334155";

  const drawMonitor = (mx: number, my: number) => {
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(mx, my, monitorW, monitorH);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(mx + 2, my + 2, monitorW - 4, monitorH - 4);
    ctx.fillStyle = screenColor;
    const lineCount = isBusy ? 3 : 2;
    for (let i = 0; i < lineCount; i += 1) {
      const shimmer = isBusy ? ((Math.floor(time / 180) + i * 5) % 8) : 0;
      const lw = Math.max(4, monitorW - 8 - shimmer);
      ctx.fillRect(mx + 3, my + 3 + i * 3, lw, 2);
    }
    ctx.fillStyle = "#475569";
    ctx.fillRect(mx + monitorW / 2 - 3, my + monitorH, 6, 3);
  };

  if (isMain) {
    drawMonitor(x + w / 2 - monitorW - 4, y + 5);
    drawMonitor(x + w / 2 + 4, y + 5);
  } else {
    drawMonitor(x + (w - monitorW) / 2, y + 5);
  }

  ctx.fillStyle = "#1e293b";
  ctx.fillRect(x + w / 2 - 14, y + 23, 28, 6);
  ctx.fillStyle = "#64748b";
  ctx.fillRect(x + w / 2 - 12, y + 24, 24, 3);

  const mugX = x + w - 16;
  const mugY = y + 10;
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(mugX, mugY, 7, 7);
  ctx.fillStyle = "#78350f";
  ctx.fillRect(mugX + 1, mugY + 1, 5, 4);

  ctx.restore();
}

export function drawPixelCharacter(
  ctx: CanvasRenderingContext2D,
  options: {
    x: number;
    y: number;
    seed: string;
    shirtColor: string;
    facing: Facing;
    walking: boolean;
    speaking: boolean;
    isAgent: boolean;
    status?: T3ThreadStatus | null;
    label?: string;
    highlightSelf?: boolean;
    time: number;
  },
): void {
  const {
    x,
    y,
    seed,
    shirtColor,
    facing,
    walking,
    speaking,
    isAgent,
    status,
    label,
    highlightSelf,
    time,
  } = options;
  const hash = hashString(seed);
  const hairColor = HAIR_PALETTE[hash % HAIR_PALETTE.length]!;
  const skinColor = SKIN_PALETTE[(hash >> 3) % SKIN_PALETTE.length]!;
  const isBusy = status === "running" || status === "starting" || status === "preparing";
  const step = walking ? Math.sin(time * 0.018) * 2.4 : isBusy ? Math.sin(time * 0.01) * 1.1 : 0;

  ctx.save();

  if (speaking) {
    const pulse = 1 + Math.sin(time * 0.012) * 0.2;
    ctx.beginPath();
    ctx.arc(x, y + 2, 20 * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(239, 68, 68, 0.85)";
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (highlightSelf) {
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 15, 7, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.fillStyle = "rgba(15, 23, 42, 0.3)";
  ctx.beginPath();
  ctx.ellipse(x, y + 13, 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  const legOffset = walking ? Math.round(step) : 0;
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(x - 6, y + 7 + legOffset * 0.5, 5, 6);
  ctx.fillRect(x + 1, y + 7 - legOffset * 0.5, 5, 6);

  ctx.fillStyle = shirtColor;
  ctx.fillRect(x - 9, y - 3 + Math.abs(step) * 0.25, 18, 12);
  ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
  ctx.fillRect(x - 9, y + 6 + Math.abs(step) * 0.25, 18, 3);

  ctx.fillStyle = skinColor;
  ctx.fillRect(x - 8, y - 16 + Math.abs(step) * 0.25, 16, 13);

  ctx.fillStyle = isAgent ? "#38bdf8" : hairColor;
  ctx.fillRect(x - 9, y - 19 + Math.abs(step) * 0.25, 18, 6);
  ctx.fillRect(x - 9, y - 15 + Math.abs(step) * 0.25, 3, 5);
  ctx.fillRect(x + 6, y - 15 + Math.abs(step) * 0.25, 3, 5);

  if (isAgent) {
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(x - 7, y - 12, 14, 5);
    ctx.fillStyle = isBusy ? "#38bdf8" : status === "completed" ? "#34d399" : "#94a3b8";
    ctx.fillRect(x - 5, y - 11, 4, 3);
    ctx.fillRect(x + 1, y - 11, 4, 3);
  } else if (facing !== "up") {
    const ex = facing === "left" ? -2 : facing === "right" ? 2 : 0;
    ctx.fillStyle = "#111827";
    ctx.fillRect(x - 4 + ex, y - 11, 2, 3);
    ctx.fillRect(x + 2 + ex, y - 11, 2, 3);
  }

  if (isAgent && isBusy) {
    const bx = x + 13;
    const by = y - 24;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(bx - 10, by - 8, 22, 14, 6);
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const phase = Math.floor(time / 240) % 3;
    for (let d = 0; d < 3; d += 1) {
      ctx.fillStyle = d === phase ? "#0284c7" : "#94a3b8";
      ctx.beginPath();
      ctx.arc(bx - 4 + d * 5, by - 1, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (label) {
    ctx.font = "600 11px Inter, sans-serif";
    const text = speaking ? `🎙 ${label}` : label;
    const w = ctx.measureText(text).width + 12;
    ctx.fillStyle = speaking ? "rgba(185, 28, 28, 0.94)" : "rgba(15, 23, 42, 0.88)";
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y + 17, w, 17, 6);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.textAlign = "center";
    ctx.fillText(text, x, y + 29);
  }

  ctx.restore();
}
