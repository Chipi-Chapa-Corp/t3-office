import { type Envelope, type NewsKind, PIGEONHOLES, type Pigeonhole } from "@t3-office/protocol";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { writeByHand } from "./handwriting.ts";
import type { Vec } from "../world/sculptor.ts";

const HOLE = { width: 0.35, height: 0.33, depth: 0.2 } as const;
const BOARD = 0.018;
const FOOT = 1.545;
const BACK = -0.8;
const BESIDE_HIS_HEAD = 0.27;
const LABEL = { width: 0.33, height: 0.082 } as const;
const LETTERS = { width: 512, height: 128, size: 78 } as const;
export const ENVELOPE = { width: 0.23, height: 0.15, thickness: 0.007 } as const;
const MOST_SHOWN = 3;
const LEANS = -0.16;
const WARM = new THREE.Color(0xffd98a);
const LIT = { waiting: 0.16, looked: 0.6 } as const;
export const SEAL_COLOURS: Readonly<Record<NewsKind, number>> = { waiting: 0xc62f2b, broken: 0xe39a1f, done: 0x2c9a57 };

const placed = (geometry: THREE.BufferGeometry, [x, y, z]: Vec, lean = 0): THREE.BufferGeometry => geometry.rotateX(lean).translate(x, y, z);
const plank = (width: number, height: number, depth: number, at: Vec): THREE.BufferGeometry => placed(new THREE.BoxGeometry(width, height, depth), at);

function middleOf(place: number): Vec {
  const [column, row] = [place % 4, Math.floor(place / 4)];
  const fromHim = column < 2 ? column - 2 : column - 1;
  const across = Math.sign(fromHim) * (BESIDE_HIS_HEAD + (Math.abs(fromHim) - 0.5) * HOLE.width);
  return [across, FOOT + (1.5 - row) * HOLE.height, BACK + HOLE.depth / 2];
}

function buildWood(): THREE.BufferGeometry {
  const boards: THREE.BufferGeometry[] = [];
  const height = HOLE.height * 2;
  for (const side of [-1, 1] as const) {
    const middle = side * (BESIDE_HIS_HEAD + HOLE.width);
    boards.push(plank(HOLE.width * 2 + BOARD, height + BOARD, BOARD, [middle, FOOT + height / 2, BACK]));
    for (let row = 0; row <= 2; row += 1) boards.push(plank(HOLE.width * 2 + BOARD, BOARD, HOLE.depth, [middle, FOOT + row * HOLE.height, BACK + HOLE.depth / 2]));
    for (let column = 0; column <= 2; column += 1) boards.push(plank(BOARD, height, HOLE.depth, [side * (BESIDE_HIS_HEAD + column * HOLE.width), FOOT + height / 2, BACK + HOLE.depth / 2]));
  }
  return mergeGeometries(boards);
}

function buildLabels(): THREE.BufferGeometry {
  return mergeGeometries(
    Array.from({ length: PIGEONHOLES }, (_, place) => {
      const [x, y] = middleOf(place);
      const label = new THREE.PlaneGeometry(LABEL.width, LABEL.height);
      const uv = label.attributes.uv!;
      for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - (place + 1 - uv.getY(i)) / PIGEONHOLES);
      return label.translate(x, y - HOLE.height / 2 + LABEL.height / 2 + BOARD, BACK + HOLE.depth + 0.003);
    }),
  );
}

function envelopeAt(place: number, layer: number): Vec {
  const [x, y, z] = middleOf(place);
  return [x + (layer - 0.5) * 0.012, y + 0.045 + layer * 0.016, z + 0.045 - layer * 0.04];
}

function writeNames(ctx: CanvasRenderingContext2D, holes: readonly Pigeonhole[]): void {
  const { width, height, size } = LETTERS;
  ctx.fillStyle = "#efe0bd";
  ctx.fillRect(0, 0, width, height * PIGEONHOLES);
  ctx.strokeStyle = "#2a2320";
  ctx.lineWidth = size * 0.13;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  holes.forEach(({ name }, place) => {
    const natural = writeByHand(name, 0, 0, size, Infinity);
    const share = Math.min(1, (width - 50) / natural.width);
    const { strokes, width: across } = writeByHand(name, 0, 0, size * share, Infinity);
    ctx.save();
    ctx.translate((width - across) / 2, height * place + (height - size * share) / 2);
    ctx.beginPath();
    for (const path of strokes) for (let i = 0; i < path.length; i += 2) ctx[i === 0 ? "moveTo" : "lineTo"](path[i]!, path[i + 1]!);
    ctx.stroke();
    ctx.restore();
  });
}

export class LetterRack {
  readonly root = new THREE.Group();
  readonly #paper = new THREE.MeshStandardMaterial({ color: 0xf6ead0, roughness: 0.85 });
  readonly #ownPaper = new THREE.MeshStandardMaterial({ color: 0xf6ead0, roughness: 0.85, emissive: WARM });
  readonly #wax = new THREE.MeshStandardMaterial({ roughness: 0.4 });
  readonly #names: CanvasRenderingContext2D;
  readonly #labels: THREE.MeshBasicMaterial;
  readonly #others: THREE.Mesh;
  readonly #own: THREE.Mesh;
  readonly #seal: THREE.Mesh;
  readonly #ownHole = new THREE.Vector3();
  #hasOwn = false;

  constructor() {
    this.#names = Object.assign(document.createElement("canvas"), { width: LETTERS.width, height: LETTERS.height * PIGEONHOLES }).getContext("2d")!;
    const map = new THREE.CanvasTexture(this.#names.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    this.#labels = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
    const wood = new THREE.Mesh(buildWood(), new THREE.MeshStandardMaterial({ color: 0x9b663a, roughness: 0.58, metalness: 0.02 }));
    wood.castShadow = true;
    wood.receiveShadow = true;
    this.#others = new THREE.Mesh(new THREE.BufferGeometry(), this.#paper);
    this.#own = new THREE.Mesh(new THREE.BufferGeometry(), this.#ownPaper);
    this.#seal = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.023, 0.008, 18).rotateX(Math.PI / 2 + LEANS), this.#wax);
    this.root.add(wood, new THREE.Mesh(buildLabels(), this.#labels), this.#others, this.#own, this.#seal);
    this.show([], "", []);
  }

  get ownHole(): THREE.Vector3 | null {
    return this.#hasOwn ? this.#ownHole.clone().applyMatrix4(this.root.matrixWorld) : null;
  }

  show(holes: readonly Pigeonhole[], selfId: string, envelopes: readonly Envelope[]): void {
    writeNames(this.#names, holes);
    this.#labels.map!.needsUpdate = true;
    const lay = (mesh: THREE.Mesh, places: readonly Vec[]) => {
      mesh.geometry.dispose();
      mesh.visible = places.length > 0;
      mesh.geometry = mesh.visible ? mergeGeometries(places.map((at) => placed(new THREE.BoxGeometry(ENVELOPE.width, ENVELOPE.height, ENVELOPE.thickness), at, LEANS))) : new THREE.BufferGeometry();
    };
    lay(this.#others, holes.flatMap(({ personId, isFull }, place) => (isFull && personId !== selfId ? [envelopeAt(place, 0)] : [])));
    const place = holes.findIndex(({ personId }) => personId === selfId);
    const own = place < 0 ? [] : envelopes.slice(0, MOST_SHOWN).map((_, layer) => envelopeAt(place, layer));
    lay(this.#own, own);
    this.#hasOwn = own.length > 0;
    const seal = envelopes[0]?.seal ?? null;
    this.#seal.visible = this.#hasOwn && seal !== null;
    if (seal) this.#wax.color.setHex(SEAL_COLOURS[seal]);
    if (!own[0]) return;
    this.#ownHole.set(...own[0]);
    this.#seal.position.set(own[0][0], own[0][1], own[0][2] + ENVELOPE.thickness);
    this.#seal.updateMatrixWorld();
  }

  live(isLookedAt: boolean, night: number, dt: number): void {
    this.#labels.color.setScalar(1 - night * 0.38);
    const wanted = isLookedAt ? LIT.looked : LIT.waiting;
    this.#ownPaper.emissiveIntensity += (wanted - this.#ownPaper.emissiveIntensity) * (1 - Math.exp(-dt * 10));
  }

  dispose(): void {
    this.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      (object.geometry as THREE.BufferGeometry).dispose();
      (object.material as THREE.Material).dispose();
    });
    this.#labels.map!.dispose();
  }
}
