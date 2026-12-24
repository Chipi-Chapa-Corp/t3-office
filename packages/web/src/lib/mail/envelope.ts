import type { NewsKind } from "@t3-office/protocol";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { trace } from "./ink.ts";
import { writeByHand } from "./handwriting.ts";

export const ENVELOPE = { width: 0.23, height: 0.15, thickness: 0.007 } as const;
export const FLAP_TIP = 0.088;
export const SEAL_COLOURS: Readonly<Record<NewsKind, number>> = { waiting: 0xc62f2b, broken: 0xe39a1f, done: 0x2c9a57 };
export type Face = "address" | "back";

const PANEL = { width: 512, height: 334 } as const;
const PUFF = 0.0035;
const PAPER = "#e6d5b1";
const FOLD = "rgb(120 92 52 / 34%)";
const INK = "#2d3550";
const STAMP = { x: 404, y: 26, width: 82, height: 98, tooth: 9 } as const;
const ADDRESS = ["To whom it", "may concern", "The Office"] as const;

function paintAddress(ink: CanvasRenderingContext2D): void {
  const { x, y, width, height, tooth } = STAMP;
  ink.lineCap = ink.lineJoin = "round";
  ink.strokeStyle = INK;
  ink.lineWidth = 4.5;
  ADDRESS.forEach((line, row) => trace(ink, writeByHand(line, 150 + row * 16, 150 + row * 50, 32, Infinity).strokes));
  ink.lineWidth = 2.6;
  ink.globalAlpha = 0.7;
  trace(ink, writeByHand("Front desk", 26, 28, 19, Infinity).strokes);
  ink.globalAlpha = 1;
  ink.fillStyle = "#fffaf0";
  ink.fillRect(x, y, width, height);
  ink.fillStyle = PAPER;
  for (let along = tooth / 2; along < width; along += tooth) for (const edge of [y, y + height]) ink.fill(new Path2D(`M${x + along - 3} ${edge}a3 3 0 1 0 6 0a3 3 0 1 0 -6 0`));
  for (let along = tooth / 2; along < height; along += tooth) for (const edge of [x, x + width]) ink.fill(new Path2D(`M${edge - 3} ${y + along}a3 3 0 1 0 6 0a3 3 0 1 0 -6 0`));
  ink.fillStyle = "#2f6f8f";
  ink.fillRect(x + 9, y + 9, width - 18, height - 18);
  ink.fillStyle = "#f3c65f";
  ink.fill(new Path2D(`M${x + 41} ${y + 42}m-13 0a13 13 0 1 0 26 0a13 13 0 1 0 -26 0`));
  ink.fillStyle = "#e9efe6";
  ink.fill(new Path2D(`M${x + 9} ${y + 89}v-20l17 -16l13 12l15 -19l19 22v21z`));
  ink.strokeStyle = "rgb(40 44 60 / 62%)";
  ink.lineWidth = 3;
  for (const radius of [34, 24]) ink.stroke(new Path2D(`M${x - 22 - radius} ${y + 58}a${radius} ${radius} 0 1 0 ${radius * 2} 0a${radius} ${radius} 0 1 0 ${-radius * 2} 0`));
  for (let wave = 0; wave < 4; wave += 1) ink.stroke(new Path2D(`M${x + 14} ${y + 38 + wave * 13}q12 -9 24 0t24 0t24 0`));
}

function paintBack(ink: CanvasRenderingContext2D): void {
  const { width, height } = PANEL;
  const seam = new Path2D(`M4 ${height - 4}L${width * 0.42} ${height * 0.5}Q${width / 2} ${height * 0.42} ${width * 0.58} ${height * 0.5}L${width - 4} ${height - 4}`);
  ink.fillStyle = "rgb(255 252 240 / 60%)";
  ink.fill(seam);
  ink.strokeStyle = FOLD;
  ink.lineWidth = 3;
  ink.stroke(seam);
  const tip = (FLAP_TIP / ENVELOPE.height) * height;
  const shade = new Path2D(`M0 0L${width * 0.42} ${tip - 14}Q${width / 2} ${tip + 16} ${width * 0.58} ${tip - 14}L${width} 0z`);
  ink.shadowColor = "rgb(80 56 24 / 55%)";
  ink.shadowBlur = 14;
  ink.shadowOffsetY = 7;
  ink.fillStyle = PAPER;
  ink.fill(shade);
  ink.shadowColor = "transparent";
}

export function paintEnvelope(): THREE.CanvasTexture {
  const ink = Object.assign(document.createElement("canvas"), { width: PANEL.width, height: PANEL.height * 2 }).getContext("2d")!;
  ink.fillStyle = PAPER;
  ink.fillRect(0, 0, PANEL.width, PANEL.height * 2);
  paintAddress(ink);
  ink.translate(0, PANEL.height);
  paintBack(ink);
  const map = new THREE.CanvasTexture(ink.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function foldFlap(): THREE.BufferGeometry {
  const half = ENVELOPE.width / 2;
  const outline = new THREE.Shape();
  outline.moveTo(-half, 0);
  outline.lineTo(-half * 0.16, -FLAP_TIP + 0.0075);
  outline.quadraticCurveTo(0, -FLAP_TIP - 0.0045, half * 0.16, -FLAP_TIP + 0.0075);
  outline.lineTo(half, 0);
  const flap = new THREE.ExtrudeGeometry(outline, { depth: 0.0012, bevelEnabled: true, bevelThickness: 0.0004, bevelSize: 0.0005, bevelSegments: 1, curveSegments: 8 });
  const { position, uv } = flap.attributes as { position: THREE.BufferAttribute; uv: THREE.BufferAttribute };
  for (let i = 0; i < position.count; i += 1) {
    position.setZ(i, position.getZ(i) + 0.004 * Math.sin((-position.getY(i) / FLAP_TIP) * Math.PI) + 0.0006);
    uv.setXY(i, 0.5 + position.getX(i) * 0.8, 0.03);
  }
  flap.computeVertexNormals();
  return flap;
}

export function buildEnvelope(face: Face): THREE.BufferGeometry {
  const { width, height, thickness } = ENVELOPE;
  const body = new THREE.BoxGeometry(width, height, thickness, 8, 6, 1).toNonIndexed();
  const { position, normal, uv } = body.attributes as { position: THREE.BufferAttribute; normal: THREE.BufferAttribute; uv: THREE.BufferAttribute };
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const isFront = normal.getZ(i) > 0.5;
    const isSeen = isFront || normal.getZ(i) < -0.5;
    const half = isFront === (face === "address") ? 1 : 0;
    if (isSeen) uv.setY(i, (uv.getY(i) + half) / 2);
    else uv.setXY(i, 0.02, 0.02);
    position.setZ(i, Math.sign(z) * (thickness * 0.18 + PUFF * Math.max(0, Math.cos((x / width) * Math.PI) * Math.cos((y / height) * Math.PI)) ** 0.6));
  }
  body.computeVertexNormals();
  return body;
}

export function buildSealed(): THREE.BufferGeometry {
  return mergeGeometries([buildEnvelope("back"), foldFlap().translate(0, ENVELOPE.height / 2, ENVELOPE.thickness * 0.18)]);
}

export function pressSeal(radius: number): THREE.BufferGeometry {
  const profile = [[0, 0.32], [0.5, 0.32], [0.58, 0.2], [0.66, 0.36], [0.84, 0.4], [0.96, 0.24], [1, 0]] as const;
  const seal = new THREE.LatheGeometry(profile.map(([out, up]) => new THREE.Vector2(out * radius, up * radius)).toReversed(), 30).rotateX(Math.PI / 2);
  const position = seal.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i += 1) {
    const [x, y] = [position.getX(i), position.getY(i)];
    const run = 1 + (Math.hypot(x, y) / radius) ** 3 * (0.09 * Math.sin(Math.atan2(y, x) * 3 + 0.7) + 0.05 * Math.sin(Math.atan2(y, x) * 5));
    position.setXY(i, x * run, y * run);
  }
  seal.computeVertexNormals();
  return seal;
}
