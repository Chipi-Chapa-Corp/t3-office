import * as THREE from "three";
import type { Fixture } from "../../../world/kitBatch.ts";
import { APOTHEM, across, FRIEZE, SHELF, SIDES, SIGN, turnOf } from "./plan.ts";
import { type Path, STOP, written } from "./sentence.ts";

const SHEET = { width: 2048, height: 536 } as const;
const BAND = { width: 1024, height: 104 } as const;
const PLATE = { width: 512, height: 112 } as const;
const [INK, GOLD, FAINT] = ["#3a2a1c", "#f2c56b", "#cdbd9b"] as const;
const BEFORE = APOTHEM - SHELF.depth;

function font(size: number): string {
  return `600 ${size}px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`;
}

function cornerOf(side: number, isPlate: boolean): readonly [x: number, y: number] {
  if (isPlate) return [(side % 4) * PLATE.width, BAND.height * 3 + Math.floor(side / 4) * PLATE.height];
  return [(side % 2) * BAND.width, Math.floor(side / 2) * BAND.height];
}

function sheetGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const order: number[] = [];
  for (let side = 0; side < SIDES; side += 1) {
    for (const isPlate of [false, true]) {
      const [shape, cell, out] = isPlate ? ([SIGN, PLATE, BEFORE - 0.06] as const) : ([FRIEZE, BAND, BEFORE - 0.004] as const);
      const [left, top] = cornerOf(side, isPlate);
      const [sin, cos] = [Math.sin(turnOf(side)), Math.cos(turnOf(side))];
      const first = positions.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
        const x = (u - 0.5) * shape.width;
        positions.push(x * cos - out * sin, shape.up + (v - 0.5) * shape.height, -x * sin - out * cos);
        uvs.push((left + u * cell.width) / SHEET.width, 1 - (top + (1 - v) * cell.height) / SHEET.height);
      }
      order.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(order);
  return geometry;
}

export class Writing implements Fixture {
  readonly root: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  readonly #pen: CanvasRenderingContext2D;

  constructor() {
    const canvas = Object.assign(document.createElement("canvas"), SHEET);
    this.#pen = canvas.getContext("2d")!;
    this.#pen.textBaseline = "middle";
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    this.root = new THREE.Mesh(sheetGeometry(), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  }

  write(path: Path, back: number, words: readonly (string | null)[]): void {
    this.#pen.clearRect(0, 0, SHEET.width, SHEET.height);
    this.#writeFrieze(path, across(back));
    this.#pen.textAlign = "center";
    words.forEach((word, side) => {
      const [x, y] = cornerOf(side, true);
      this.#pen.font = font(word === STOP ? 150 : 74);
      this.#pen.fillStyle = side === back ? FAINT : GOLD;
      this.#pen.fillText(word ?? "", x + PLATE.width / 2, y + PLATE.height / 2 - (word === STOP ? 26 : -4), PLATE.width - 40);
    });
    this.root.material.map!.needsUpdate = true;
  }

  #writeFrieze(path: Path, ahead: number): void {
    const pen = this.#pen;
    pen.font = font(66);
    pen.fillStyle = INK;
    pen.textAlign = "right";
    const words = written(path).split(" ");
    for (let wall = 0; wall < SIDES && words.length > 0; wall += 1) {
      let line = words.pop()!;
      while (words.length > 0 && pen.measureText(`${words.at(-1)} ${line}`).width < BAND.width - 70) line = `${words.pop()} ${line}`;
      const [x, y] = cornerOf((ahead + wall) % SIDES, false);
      const isWhole = wall === 0 && words.length === 0;
      pen.textAlign = isWhole ? "center" : "right";
      pen.fillText(line, x + (isWhole ? BAND.width / 2 : BAND.width - 30), y + BAND.height / 2 + 4, BAND.width - 40);
    }
  }

  fade(strength: number): void {
    this.root.material.opacity = strength;
    this.root.visible = strength > 0.01;
  }

  dispose(): void {
    this.root.geometry.dispose();
    this.root.material.map!.dispose();
    this.root.material.dispose();
  }
}
