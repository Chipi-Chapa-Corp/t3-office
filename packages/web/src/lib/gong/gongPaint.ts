import type { Release } from "@t3-office/protocol";
import * as THREE from "three";

const DISC = 1024;
const GRAIN = { width: 256, height: 512 } as const;
export const PLAQUE = { width: 0.78, height: 0.29 } as const;
const PLATE = { width: 1024, height: 380 } as const;
const SERIF = "Georgia, 'Times New Roman', serif";
const INK = "#3a2413";
const MARKS = 780;

function paint({ width, height }: { readonly width: number; readonly height: number }, draw: (ink: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const chance = (i: number) => Math.abs(Math.sin(i * 127.1 + 11.7) * 43758.5453) % 1;

function ring(ink: CanvasRenderingContext2D, radius: number, width: number, color: string): void {
  ink.beginPath();
  ink.arc(DISC / 2, DISC / 2, radius * (DISC / 2), 0, Math.PI * 2);
  ink.lineWidth = width;
  ink.strokeStyle = color;
  ink.stroke();
}

function hammer(ink: CanvasRenderingContext2D): void {
  for (let i = 0; i < MARKS; i += 1) {
    const [turn, away] = [i * 2.39996, Math.sqrt((i + 0.5) / MARKS) * 0.76 + 0.02];
    const [x, y, size] = [DISC / 2 + Math.cos(turn) * away * (DISC / 2), DISC / 2 + Math.sin(turn) * away * (DISC / 2), 11 + chance(i) * 9];
    const dent = ink.createRadialGradient(x - size * 0.3, y - size * 0.35, size * 0.1, x, y, size);
    dent.addColorStop(0, `rgb(74 38 12 / ${0.2 + chance(i + 0.5) * 0.14})`);
    dent.addColorStop(0.7, "rgb(255 214 140 / 13%)");
    dent.addColorStop(1, "rgb(255 214 140 / 0%)");
    ink.fillStyle = dent;
    ink.fillRect(x - size, y - size, size * 2, size * 2);
  }
}

const paintDisc = (ink: CanvasRenderingContext2D): void => {
  const middle = DISC / 2;
  const bronze = ink.createRadialGradient(middle, middle, 0, middle, middle, middle);
  for (const [at, color] of [[0, "#e0a548"], [0.23, "#c98a34"], [0.29, "#7c4a1c"], [0.33, "#a86c28"], [0.62, "#bd7f31"], [0.76, "#925a22"], [0.8, "#5d3516"], [0.9, "#6d4019"], [1, "#4a2a12"]] as const) bronze.addColorStop(at, color);
  ink.fillStyle = bronze;
  ink.fillRect(0, 0, DISC, DISC);
  hammer(ink);
  for (let i = 0; i < 46; i += 1) ring(ink, 0.3 + (i / 46) * 0.48, 1 + chance(i) * 1.6, `rgb(${i % 2 ? "255 220 150" : "58 30 10"} / ${5 + chance(i + 9) * 9}%)`);
  for (const [radius, width, color] of [[0.262, 5, "#4a2a10"], [0.274, 3, "#efc06c"], [0.782, 7, "#3c210d"], [0.798, 3, "#dba24c"], [0.925, 4, "#b77b32"]] as const) ring(ink, radius, width, color);
  ink.fillStyle = "#c48c3c";
  for (let i = 0; i < 40; i += 1) {
    const turn = (i / 40) * Math.PI * 2;
    ink.save();
    ink.translate(middle + Math.cos(turn) * middle * 0.862, middle + Math.sin(turn) * middle * 0.862);
    ink.rotate(turn);
    ink.beginPath();
    ink.ellipse(0, 0, i % 2 ? 9 : 17, i % 2 ? 9 : 7, 0, 0, Math.PI * 2);
    ink.fill();
    ink.restore();
  }
};

const paintGrain = (ink: CanvasRenderingContext2D): void => {
  const { width, height } = GRAIN;
  ink.fillStyle = "#6e2f1f";
  ink.fillRect(0, 0, width, height);
  for (let i = 0; i < 70; i += 1) {
    const [x, bend] = [chance(i) * width, (chance(i + 3) - 0.5) * 16];
    ink.strokeStyle = `rgb(${i % 3 ? "38 12 8" : "176 92 58"} / ${10 + chance(i + 7) * 22}%)`;
    ink.lineWidth = 0.8 + chance(i + 5) * 2.4;
    ink.beginPath();
    ink.moveTo(x, 0);
    ink.bezierCurveTo(x + bend, height * 0.33, x - bend, height * 0.66, x, height);
    ink.stroke();
  }
};

let shared: { readonly disc: THREE.CanvasTexture; readonly grain: THREE.CanvasTexture; readonly plaque: THREE.CanvasTexture } | null = null;

export function gongTextures(): NonNullable<typeof shared> {
  if (shared) return shared;
  const grain = paint(GRAIN, paintGrain);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.repeat.set(3.4, 1.3);
  shared = { disc: paint({ width: DISC, height: DISC }, paintDisc), grain, plaque: paintPlaque(null) };
  return shared;
}

function engrave(ink: CanvasRenderingContext2D, text: string, y: number, size: number, font: string, color = INK): void {
  ink.font = font.replace("$", String(size));
  const widest = PLATE.width - 104;
  const fitting = Math.min(size, (size * widest) / Math.max(1, ink.measureText(text).width));
  ink.font = font.replace("$", String(fitting));
  ink.fillStyle = "rgb(255 236 190 / 70%)";
  ink.fillText(text, PLATE.width / 2, y + 2);
  ink.fillStyle = color;
  ink.fillText(text, PLATE.width / 2, y);
}

export const paintPlaque = (release: Release | null): THREE.CanvasTexture =>
  paint(PLATE, (ink) => {
    const { width, height } = PLATE;
    const brass = ink.createLinearGradient(0, 0, width, height);
    for (const [at, color] of [[0, "#d8a654"], [0.35, "#eac57c"], [0.6, "#cf9a47"], [1, "#b98237"]] as const) brass.addColorStop(at, color);
    ink.fillStyle = brass;
    ink.fillRect(0, 0, width, height);
    for (const [inset, line] of [[24, 5], [36, 2]] as const) {
      ink.lineWidth = line;
      ink.strokeStyle = "#7a4c1d";
      ink.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
    }
    ink.textAlign = "center";
    if (!release) {
      engrave(ink, "FOR BIG NEWS", 190, 92, `700 $px ${SERIF}`);
      engrave(ink, "strike once", 270, 46, `italic 400 $px ${SERIF}`);
      return;
    }
    const day = new Date(release.at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    engrave(ink, release.title, 138, 96, `700 $px ${SERIF}`);
    engrave(ink, release.line, 222, 60, `italic 400 $px ${SERIF}`);
    engrave(ink, `${release.by}, ${day}`, 312, 44, `600 $px ${SERIF}`, "#6b431c");
  });
