import * as THREE from "three";
import { markPassable } from "../physics/passable.ts";
import type { Shop } from "./shopPlan.ts";

const POSTER_SIZE = { width: 0.49, height: 0.85 } as const;
const CANVAS_SIZE = { width: 196, height: 340 } as const;
const WALL_DEPTH = 0.21;
const FRAME_FACE = 0.068;
const FRAME_Y = 1.5;
const PAIR_OFFSET = 0.32;
const WALL_START = 1.6;
const WALL_STEP = 1.55;

type Pen = CanvasRenderingContext2D;

interface PosterSpec {
  readonly draw: (pen: Pen, w: number, h: number) => void;
}

function titleBlock(pen: Pen, lines: readonly string[], y: number, color: string, size: number, w: number, tracking = 0): void {
  pen.fillStyle = color;
  pen.font = `900 ${size}px "Trebuchet MS", Impact, sans-serif`;
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  lines.forEach((line, i) => {
    if (tracking === 0) {
      pen.fillText(line, w / 2, y + i * (size + 4));
      return;
    }
    const chars = [...line];
    const total = chars.reduce((sum, ch) => sum + pen.measureText(ch).width + tracking, -tracking);
    let x = (w - total) / 2;
    for (const ch of chars) {
      const cw = pen.measureText(ch).width;
      pen.fillText(ch, x + cw / 2, y + i * (size + 4));
      x += cw + tracking;
    }
  });
}

function drawMatrix(pen: Pen, w: number, h: number): void {
  pen.fillStyle = "#040d06";
  pen.fillRect(0, 0, w, h);
  const glyphs = "01アイウエオカキクケコサシスセソT3";
  pen.font = "700 12px monospace";
  pen.textAlign = "center";
  for (let col = 0; col < 15; col += 1) {
    const x = 10 + col * 12.6;
    const rows = 14 + ((col * 7) % 12);
    for (let row = 0; row < rows; row += 1) {
      const bright = row === rows - 1;
      pen.fillStyle = bright ? "#d9ffe3" : `rgba(38, 224, 96, ${0.18 + (row / rows) * 0.72})`;
      pen.fillText(glyphs[(col * 5 + row * 3) % glyphs.length]!, x, 14 + row * 12.5);
    }
  }
  pen.fillStyle = "rgba(3, 10, 5, 0.72)";
  pen.beginPath();
  pen.ellipse(w / 2, h * 0.56, 46, 58, 0, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = "#0b1a10";
  pen.fillRect(w / 2 - 42, h * 0.52, 36, 15);
  pen.fillRect(w / 2 + 6, h * 0.52, 36, 15);
  pen.fillRect(w / 2 - 8, h * 0.55, 16, 4);
  pen.strokeStyle = "#4cff82";
  pen.lineWidth = 2;
  pen.strokeRect(w / 2 - 42, h * 0.52, 36, 15);
  pen.strokeRect(w / 2 + 6, h * 0.52, 36, 15);
  pen.fillStyle = "#e03a3a";
  pen.beginPath();
  pen.roundRect(w / 2 - 44, h * 0.74, 30, 12, 6);
  pen.fill();
  pen.fillStyle = "#2d7eff";
  pen.beginPath();
  pen.roundRect(w / 2 + 14, h * 0.74, 30, 12, 6);
  pen.fill();
  titleBlock(pen, ["THE", "MATRIX"], 56, "#86ffaa", 28, w, 2);
  titleBlock(pen, ["TAKE THE RED PILL"], h - 22, "#4cff82", 11, w);
}

function drawPulpFiction(pen: Pen, w: number, h: number): void {
  const grad = pen.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#f4c430");
  grad.addColorStop(0.58, "#e67e22");
  grad.addColorStop(1, "#a61c1c");
  pen.fillStyle = grad;
  pen.fillRect(0, 0, w, h);
  pen.strokeStyle = "#1d1410";
  pen.lineWidth = 8;
  pen.strokeRect(6, 6, w - 12, h - 12);
  pen.fillStyle = "#1b1412";
  for (const [cx, hair] of [[w * 0.34, "bob"], [w * 0.68, "afro"]] as const) {
    pen.beginPath();
    pen.arc(cx, h * 0.48, hair === "afro" ? 26 : 19, 0, Math.PI * 2);
    pen.fill();
    pen.beginPath();
    pen.moveTo(cx - 28, h * 0.88);
    pen.lineTo(cx - 20, h * 0.56);
    pen.lineTo(cx + 20, h * 0.56);
    pen.lineTo(cx + 28, h * 0.88);
    pen.closePath();
    pen.fill();
    pen.fillStyle = "#f9f1de";
    pen.beginPath();
    pen.moveTo(cx - 8, h * 0.56);
    pen.lineTo(cx + 8, h * 0.56);
    pen.lineTo(cx, h * 0.73);
    pen.closePath();
    pen.fill();
    pen.fillStyle = "#1b1412";
  }
  pen.fillStyle = "#f9e368";
  pen.beginPath();
  pen.ellipse(w / 2, h * 0.76, 32, 16, 0, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = "#2b1c12";
  pen.fillRect(w / 2 - 22, h * 0.77, 44, 24);
  titleBlock(pen, ["PULP", "FICTION"], 56, "#1b1412", 32, w);
  titleBlock(pen, ["PULP", "FICTION"], 54, "#fff4cf", 32, w);
  titleBlock(pen, ["WHAT'S IN THE CASE?"], h - 22, "#fff1c1", 11, w);
}

function drawFightClub(pen: Pen, w: number, h: number): void {
  pen.fillStyle = "#18151b";
  pen.fillRect(0, 0, w, h);
  pen.save();
  pen.translate(w / 2, h * 0.48);
  pen.rotate(-0.22);
  pen.fillStyle = "#f38bb4";
  pen.beginPath();
  pen.roundRect(-64, -42, 128, 84, 18);
  pen.fill();
  pen.strokeStyle = "#d45c8d";
  pen.lineWidth = 4;
  pen.beginPath();
  pen.roundRect(-54, -32, 108, 64, 12);
  pen.stroke();
  pen.fillStyle = "#b74072";
  pen.font = '900 22px "Trebuchet MS", Impact, sans-serif';
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.fillText("FIGHT", 0, -10);
  pen.fillText("CLUB", 0, 14);
  pen.restore();
  for (const [x, y, r] of [[38, 66, 9], [154, 78, 7], [46, 250, 12], [156, 236, 10], [126, 266, 6]] as const) {
    pen.strokeStyle = "rgba(255, 220, 236, 0.55)";
    pen.lineWidth = 2;
    pen.beginPath();
    pen.arc(x, y, r, 0, Math.PI * 2);
    pen.stroke();
  }
  titleBlock(pen, ["RULE #1: DON'T TALK"], h - 26, "#f7a8c7", 11, w);
}

function drawInterstellar(pen: Pen, w: number, h: number): void {
  const grad = pen.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#070b1a");
  grad.addColorStop(0.55, "#151b32");
  grad.addColorStop(1, "#0a0d16");
  pen.fillStyle = grad;
  pen.fillRect(0, 0, w, h);
  for (let i = 0; i < 42; i += 1) {
    pen.fillStyle = `rgba(255,244,214,${0.35 + ((i * 19) % 10) * 0.06})`;
    pen.fillRect(((i * 53) % (w - 16)) + 8, ((i * 89) % (h - 40)) + 8, 2, 2);
  }
  const cx = w / 2;
  const cy = h * 0.44;
  pen.strokeStyle = "rgba(255, 198, 102, 0.45)";
  pen.lineWidth = 10;
  pen.beginPath();
  pen.arc(cx, cy, 44, 0, Math.PI * 2);
  pen.stroke();
  pen.strokeStyle = "#ffd98c";
  pen.lineWidth = 6;
  pen.beginPath();
  pen.ellipse(cx, cy, 78, 13, -0.14, 0, Math.PI * 2);
  pen.stroke();
  pen.fillStyle = "#04050a";
  pen.beginPath();
  pen.arc(cx, cy, 35, 0, Math.PI * 2);
  pen.fill();
  pen.strokeStyle = "#fff1cc";
  pen.lineWidth = 3;
  pen.beginPath();
  pen.moveTo(cx - 78, cy + 10);
  pen.quadraticCurveTo(cx, cy + 4, cx + 78, cy - 10);
  pen.stroke();
  pen.fillStyle = "#d9e4f5";
  pen.beginPath();
  pen.arc(cx, h * 0.78, 10, 0, Math.PI * 2);
  pen.fill();
  pen.fillRect(cx - 8, h * 0.81, 16, 28);
  titleBlock(pen, ["INTERSTELLAR"], 40, "#fff2d4", 18, w, 1.5);
  titleBlock(pen, ["1 HOUR = 7 SPRINTS"], h - 22, "#c6d6ee", 11, w);
}

function drawShrek(pen: Pen, w: number, h: number): void {
  const grad = pen.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#97d94a");
  grad.addColorStop(0.55, "#5c9e2c");
  grad.addColorStop(1, "#2a4d19");
  pen.fillStyle = grad;
  pen.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h * 0.48;
  pen.fillStyle = "#8bc93a";
  pen.strokeStyle = "#1c3310";
  pen.lineWidth = 4;
  for (const side of [-1, 1]) {
    pen.beginPath();
    pen.moveTo(cx + side * 32, cy - 22);
    pen.lineTo(cx + side * 66, cy - 52);
    pen.lineTo(cx + side * 56, cy - 18);
    pen.closePath();
    pen.fill();
    pen.stroke();
  }
  pen.beginPath();
  pen.ellipse(cx, cy, 46, 52, 0, 0, Math.PI * 2);
  pen.fill();
  pen.stroke();
  pen.fillStyle = "#f9f6e8";
  pen.beginPath();
  pen.arc(cx - 16, cy - 8, 9, 0, Math.PI * 2);
  pen.arc(cx + 16, cy - 8, 9, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = "#3a2510";
  pen.beginPath();
  pen.arc(cx - 15, cy - 8, 4.5, 0, Math.PI * 2);
  pen.arc(cx + 15, cy - 8, 4.5, 0, Math.PI * 2);
  pen.fill();
  pen.strokeStyle = "#1c3310";
  pen.lineWidth = 4;
  pen.beginPath();
  pen.arc(cx, cy + 16, 20, 0.15, Math.PI - 0.15);
  pen.stroke();
  titleBlock(pen, ["SHREK"], 48, "#182d0d", 38, w);
  titleBlock(pen, ["SHREK"], 45, "#f5f06c", 38, w);
  titleBlock(pen, ["SOMEBODY ONCE TOLD ME"], h - 24, "#e6ff99", 10, w);
}

function drawBackToTheFuture(pen: Pen, w: number, h: number): void {
  const grad = pen.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#141033");
  grad.addColorStop(0.45, "#6b205e");
  grad.addColorStop(0.75, "#e6612d");
  grad.addColorStop(1, "#181426");
  pen.fillStyle = grad;
  pen.fillRect(0, 0, w, h);
  pen.fillStyle = "#ffcb47";
  pen.beginPath();
  pen.arc(w / 2, h * 0.56, 48, 0, Math.PI * 2);
  pen.fill();
  pen.strokeStyle = "#ff6a26";
  pen.lineWidth = 5;
  pen.beginPath();
  pen.moveTo(w * 0.28, h * 0.94);
  pen.lineTo(w * 0.42, h * 0.68);
  pen.moveTo(w * 0.72, h * 0.94);
  pen.lineTo(w * 0.58, h * 0.68);
  pen.stroke();
  pen.fillStyle = "#cfd8e3";
  pen.beginPath();
  pen.moveTo(w * 0.24, h * 0.68);
  pen.lineTo(w * 0.36, h * 0.54);
  pen.lineTo(w * 0.64, h * 0.54);
  pen.lineTo(w * 0.76, h * 0.68);
  pen.closePath();
  pen.fill();
  pen.fillStyle = "#3bf5ff";
  pen.fillRect(w * 0.34, h * 0.61, w * 0.32, 6);
  pen.fillStyle = "#181a24";
  pen.fillRect(w * 0.37, h * 0.69, w * 0.26, 13);
  titleBlock(pen, ["OUTATIME"], h * 0.69 + 7, "#ff8b38", 9, w);
  titleBlock(pen, ["BACK TO THE", "FUTURE"], 44, "#ffe26a", 21, w);
  titleBlock(pen, ["88 MILES PER HOUR"], h - 20, "#6ff7ff", 11, w);
}

function drawTwinPeaks(pen: Pen, w: number, h: number): void {
  pen.fillStyle = "#5c0f14";
  pen.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i += 1) {
    pen.fillStyle = i % 2 === 0 ? "#8e1922" : "#4b0b10";
    pen.fillRect(i * (w / 8), 0, w / 8, h * 0.68);
  }
  const floorY = h * 0.68;
  pen.fillStyle = "#f2ebe0";
  pen.fillRect(0, floorY, w, h - floorY);
  pen.strokeStyle = "#161414";
  pen.lineWidth = 10;
  for (let row = 0; row < 5; row += 1) {
    pen.beginPath();
    const y = floorY + 12 + row * 22;
    for (let x = -20; x <= w + 20; x += 24) {
      pen.lineTo(x, y + ((x / 24) % 2 === 0 ? -8 : 8));
    }
    pen.stroke();
  }
  pen.fillStyle = "#1a1412";
  pen.fillRect(w / 2 - 26, floorY - 38, 52, 34);
  pen.fillStyle = "#f9f5eb";
  pen.fillRect(w / 2 - 14, floorY - 26, 28, 18);
  titleBlock(pen, ["TWIN", "PEAKS"], 52, "#6cf0a2", 30, w, 2);
  titleBlock(pen, ["FIRE WALK WITH ME"], h - 20, "#f5d78e", 11, w);
}

function drawHarryPotter(pen: Pen, w: number, h: number): void {
  const grad = pen.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#0b1430");
  grad.addColorStop(0.65, "#1b2852");
  grad.addColorStop(1, "#0d1020");
  pen.fillStyle = grad;
  pen.fillRect(0, 0, w, h);
  for (let i = 0; i < 36; i += 1) {
    pen.fillStyle = "#fff1b8";
    pen.fillRect(((i * 47) % (w - 16)) + 8, ((i * 73) % (h * 0.6)) + 10, 2, 2);
  }
  pen.strokeStyle = "#f4ca4c";
  pen.lineWidth = 4;
  pen.beginPath();
  pen.moveTo(w / 2 + 4, 88);
  pen.lineTo(w / 2 - 10, 114);
  pen.lineTo(w / 2 + 4, 114);
  pen.lineTo(w / 2 - 8, 144);
  pen.stroke();
  pen.strokeStyle = "#e8dcc0";
  pen.lineWidth = 4;
  pen.beginPath();
  pen.arc(w / 2 - 32, 178, 22, 0, Math.PI * 2);
  pen.stroke();
  pen.beginPath();
  pen.arc(w / 2 + 32, 178, 22, 0, Math.PI * 2);
  pen.stroke();
  pen.beginPath();
  pen.moveTo(w / 2 - 10, 178);
  pen.lineTo(w / 2 + 10, 178);
  pen.stroke();
  pen.fillStyle = "#f4c430";
  pen.beginPath();
  pen.arc(w / 2, 250, 14, 0, Math.PI * 2);
  pen.fill();
  pen.strokeStyle = "#fff8dc";
  pen.lineWidth = 3;
  pen.beginPath();
  pen.moveTo(w / 2 - 14, 248);
  pen.lineTo(w / 2 - 58, 232);
  pen.moveTo(w / 2 + 14, 248);
  pen.lineTo(w / 2 + 58, 232);
  pen.stroke();
  titleBlock(pen, ["HARRY POTTER"], 44, "#f4ca4c", 20, w, 1);
  titleBlock(pen, ["PLATFORM 9 3/4"], h - 22, "#c6dcf8", 12, w);
}

function drawDeadlock(pen: Pen, w: number, h: number): void {
  const grad = pen.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#121a22");
  grad.addColorStop(0.55, "#19303b");
  grad.addColorStop(1, "#2a1f16");
  pen.fillStyle = grad;
  pen.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h * 0.52;
  pen.strokeStyle = "#48f2e8";
  pen.lineWidth = 4;
  pen.beginPath();
  pen.arc(cx, cy, 52, 0, Math.PI * 2);
  pen.stroke();
  pen.fillStyle = "#f5b841";
  pen.beginPath();
  pen.ellipse(cx, cy + 16, 26, 34, 0, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = "#52fff2";
  pen.beginPath();
  pen.arc(cx, cy - 22, 16, 0, Math.PI * 2);
  pen.fill();
  for (const [ox, oy] of [[cx - 46, cy - 34], [cx + 46, cy - 24], [cx - 38, cy + 44]] as const) {
    pen.fillStyle = "#62fff6";
    pen.beginPath();
    pen.arc(ox, oy, 7, 0, Math.PI * 2);
    pen.fill();
  }
  titleBlock(pen, ["DEADLOCK"], 46, "#f7d47c", 26, w, 2);
  titleBlock(pen, ["DELIVER THE SOUL URN"], h - 22, "#62fff6", 10, w);
}

function drawValheim(pen: Pen, w: number, h: number): void {
  const grad = pen.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#1d2738");
  grad.addColorStop(0.55, "#42332c");
  grad.addColorStop(1, "#1a1714");
  pen.fillStyle = grad;
  pen.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h * 0.54;
  pen.strokeStyle = "#8a5a36";
  pen.lineWidth = 14;
  pen.beginPath();
  pen.arc(cx, cy, 48, 0, Math.PI * 2);
  pen.stroke();
  pen.strokeStyle = "#ff7d24";
  pen.lineWidth = 6;
  pen.beginPath();
  pen.arc(cx, cy, 38, 0, Math.PI * 2);
  pen.stroke();
  pen.fillStyle = "rgba(255, 130, 36, 0.35)";
  pen.beginPath();
  pen.arc(cx, cy, 34, 0, Math.PI * 2);
  pen.fill();
  pen.strokeStyle = "#ffdd88";
  pen.lineWidth = 3;
  pen.beginPath();
  pen.moveTo(cx, cy - 22);
  pen.lineTo(cx, cy + 22);
  pen.moveTo(cx - 14, cy - 8);
  pen.lineTo(cx + 14, cy + 8);
  pen.moveTo(cx + 14, cy - 8);
  pen.lineTo(cx - 14, cy + 8);
  pen.stroke();
  titleBlock(pen, ["VALHEIM"], 48, "#ffba52", 30, w, 2);
  titleBlock(pen, ["THE BEES ARE HAPPY"], h - 22, "#ffd98a", 11, w);
}

const POSTERS: readonly PosterSpec[] = [
  { draw: drawMatrix },
  { draw: drawPulpFiction },
  { draw: drawFightClub },
  { draw: drawInterstellar },
  { draw: drawShrek },
  { draw: drawBackToTheFuture },
  { draw: drawTwinPeaks },
  { draw: drawHarryPotter },
  { draw: drawDeadlock },
  { draw: drawValheim },
];

export function buildCinemaPosters(shop: Shop): {
  readonly root: THREE.Group;
  dispose(): void;
} {
  const root = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(POSTER_SIZE.width, POSTER_SIZE.height);
  const textures: THREE.CanvasTexture[] = [];
  const materials: THREE.MeshBasicMaterial[] = [];

  const created = POSTERS.map(({ draw }) => {
    const canvas = Object.assign(document.createElement("canvas"), CANVAS_SIZE);
    const pen = canvas.getContext("2d")!;
    draw(pen, CANVAS_SIZE.width, CANVAS_SIZE.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map: texture });
    textures.push(texture);
    materials.push(material);
    return material;
  });

  let slot = 0;
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 3; i += 1) {
      const zCenter = shop.back + WALL_START + i * WALL_STEP;
      const xFace = side * (shop.halfWidth - WALL_DEPTH - FRAME_FACE);
      for (const pair of [-1, 1] as const) {
        const material = created[slot % created.length]!;
        const mesh = markPassable(new THREE.Mesh(geometry, material), "light");
        mesh.position.set(xFace, FRAME_Y, zCenter + side * pair * PAIR_OFFSET);
        mesh.rotation.y = (-side * Math.PI) / 2;
        root.add(mesh);
        slot += 1;
      }
    }
  }

  return {
    root,
    dispose() {
      geometry.dispose();
      for (const texture of textures) texture.dispose();
      for (const material of materials) material.dispose();
    },
  };
}
