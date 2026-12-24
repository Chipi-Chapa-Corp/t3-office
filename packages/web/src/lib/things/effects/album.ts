import * as THREE from "three";
import { withBasePath } from "../../appUrl.ts";
import { kitUniforms } from "../../world/kitBatch.ts";
import { HANDWRITING } from "../handwriting.ts";
import { PHOTO } from "../kinds/photo.ts";
import type { ShownPhoto } from "../thingStage.ts";

const PIXELS = { width: 304, height: 362, margin: 20, picture: 264, line: 27 } as const;
const DEVELOPS = { seconds: 4.5, stages: 9, blank: "#5d6b66", paper: "#fffcf4" } as const;
const ABOVE = 0.0012;
const LINE_LENGTH = 23;
const NIGHT = 0.5;

interface Print {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly pen: CanvasRenderingContext2D;
  readonly image: HTMLImageElement;
  readonly since: number;
  drawn: string;
}

function linesOf(note: string): string[] {
  const lines = [""];
  for (const word of note.split(" ")) {
    const line = `${lines.at(-1)!} ${word}`.trim();
    if (line.length <= LINE_LENGTH || lines.length === 2) lines[lines.length - 1] = line;
    else lines.push(word);
  }
  return lines;
}

function paint({ pen, image }: Print, share: number, note: string): void {
  const { width, height, margin, picture, line } = PIXELS;
  pen.globalAlpha = 1;
  pen.fillStyle = DEVELOPS.paper;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = DEVELOPS.blank;
  pen.fillRect(margin, margin, picture, picture);
  pen.globalAlpha = share;
  if (share > 0) pen.drawImage(image, margin, margin, picture, picture);
  pen.globalAlpha = 1;
  pen.fillStyle = HANDWRITING.color;
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.font = `italic 600 ${line - 4}px ${HANDWRITING.fontFamily}`;
  const lines = linesOf(note);
  lines.forEach((text, i) => pen.fillText(text, width / 2, margin + picture + (height - margin - picture) / 2 + (i - (lines.length - 1) / 2) * line, width - margin));
}

export class Album {
  readonly root = new THREE.Group();
  readonly #face = new THREE.PlaneGeometry(PHOTO.width, PHOTO.height).rotateX(-Math.PI / 2).translate(0, PHOTO.thickness + ABOVE, 0);
  readonly #prints = new Map<string, Print>();

  constructor() {
    this.root.userData.staticWorld = true;
  }

  show(photos: readonly ShownPhoto[], now: number): void {
    for (const id of this.#prints.keys()) if (!photos.some((photo) => photo.id === id)) this.#remove(id);
    for (const { id, matrix, picture, note = "", isNew } of photos) {
      const print = this.#prints.get(id) ?? this.#add(id, isNew ? now : -Infinity);
      const isLoaded = print.image.complete && print.image.naturalWidth > 0;
      const share = isLoaded ? Math.min(1, Math.floor(((now - print.since) / DEVELOPS.seconds) * DEVELOPS.stages) / DEVELOPS.stages) : 0;
      if (picture && !print.image.src) print.image.src = withBasePath(`/api/office-attachments/${picture}`);
      print.mesh.matrix.copy(matrix);
      print.mesh.updateMatrixWorld(true);
      print.mesh.material.color.setScalar(1 - NIGHT * kitUniforms.uNight.value);
      const state = `${share} ${note}`;
      if (print.drawn === state) continue;
      print.drawn = state;
      paint(print, share, note);
      print.mesh.material.map!.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const id of this.#prints.keys()) this.#remove(id);
    this.#face.dispose();
  }

  #add(id: string, since: number): Print {
    const canvas = Object.assign(document.createElement("canvas"), { width: PIXELS.width, height: PIXELS.height });
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(this.#face, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    mesh.matrixAutoUpdate = false;
    this.root.add(mesh);
    const print = { mesh, pen: canvas.getContext("2d")!, image: new Image(), since, drawn: "" };
    this.#prints.set(id, print);
    return print;
  }

  #remove(id: string): void {
    const { mesh } = this.#prints.get(id)!;
    this.root.remove(mesh);
    mesh.material.map!.dispose();
    mesh.material.dispose();
    this.#prints.delete(id);
  }
}
