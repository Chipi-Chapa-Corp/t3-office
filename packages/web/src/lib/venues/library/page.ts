import * as THREE from "three";
import type { Fixture } from "../../world/kitBatch.ts";
import type { Vec } from "../../world/sculptor.ts";

const SHEET = { width: 1024, height: 704 } as const;
const HALF = SHEET.width / 2;
const MARGIN = { side: 46, top: 84, foot: 58 } as const;
const LEADING = 29;
const LINES = Math.floor((SHEET.height - MARGIN.top - MARGIN.foot) / LEADING);
export const TYPE = { body: `23px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`, head: `italic 19px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif` } as const;
export const TINTS = { paper: "#f3e8cf", gutter: "#cdbd9b", ink: "#33271c", faint: "#8d7b62", pencil: "#7d7f88" } as const;

type Leaf = readonly string[];
export type Measure = (text: string) => number;
export type Draw = (pen: CanvasRenderingContext2D) => void;

export function breakLines(paragraph: string, measure: Measure, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of paragraph.split(" ")) {
    const longer = line ? `${line} ${word}` : word;
    if (line && measure(longer) > width) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  return [...lines, line];
}

export function paginate(text: string, measure: Measure): readonly Leaf[] {
  const width = HALF - MARGIN.side * 2;
  const lines = text.trim().split("\n").flatMap((paragraph, i) => breakLines(i === 0 ? paragraph : `\u2003${paragraph}`, measure, width));
  return Array.from({ length: Math.ceil(lines.length / LINES) }, (_, leaf) => lines.slice(leaf * LINES, (leaf + 1) * LINES));
}

export function drawLeaves(pen: CanvasRenderingContext2D, title: string, author: string, leaves: readonly Leaf[], spread: number): void {
  for (const side of [0, 1]) {
    const leaf = leaves[spread * 2 + side];
    if (!leaf) continue;
    const left = side * HALF + MARGIN.side;
    pen.font = TYPE.head;
    pen.fillStyle = TINTS.faint;
    pen.textAlign = "center";
    pen.fillText(side ? author : title, side * HALF + HALF / 2, 46);
    pen.fillText(String(spread * 2 + side + 1), side * HALF + HALF / 2, SHEET.height - 30);
    pen.font = TYPE.body;
    pen.fillStyle = TINTS.ink;
    pen.textAlign = "left";
    leaf.forEach((line, i) => pen.fillText(line, left, MARGIN.top + i * LEADING));
  }
}

export class OpenBook implements Fixture {
  readonly root = new THREE.Group();
  readonly #size: readonly [width: number, height: number];
  #sheet: { readonly pen: CanvasRenderingContext2D; readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> } | null = null;
  #shown = "";

  constructor(at: Vec, turn: number, slant: number, width: number) {
    this.#size = [width, (width * SHEET.height) / SHEET.width];
    this.root.position.set(...at);
    this.root.rotation.set(slant - Math.PI / 2, turn, 0, "YXZ");
  }

  show(what: string | null, draw: Draw): void {
    this.root.visible = what !== null;
    if (what === null || what === this.#shown) return;
    this.#shown = what;
    this.#sheet ??= this.#open();
    const { pen, mesh } = this.#sheet;
    pen.fillStyle = TINTS.paper;
    pen.fillRect(0, 0, SHEET.width, SHEET.height);
    pen.fillStyle = TINTS.gutter;
    pen.fillRect(HALF - 2, 0, 4, SHEET.height);
    draw(pen);
    mesh.material.map!.needsUpdate = true;
  }

  measure(text: string): number {
    this.#sheet ??= this.#open();
    this.#sheet.pen.font = TYPE.body;
    return this.#sheet.pen.measureText(text).width;
  }

  #open() {
    const canvas = Object.assign(document.createElement("canvas"), SHEET);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...this.#size), new THREE.MeshBasicMaterial({ map }));
    this.root.add(mesh);
    this.root.updateWorldMatrix(true, true);
    return { pen: canvas.getContext("2d")!, mesh };
  }

  dispose(): void {
    if (!this.#sheet) return;
    const { geometry, material } = this.#sheet.mesh;
    geometry.dispose();
    material.map!.dispose();
    material.dispose();
  }
}

export { HALF as LEAF_WIDTH, MARGIN };
