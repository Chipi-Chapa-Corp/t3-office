import { type Envelope, PIGEONHOLES, type Pigeonhole } from "@t3-office/protocol";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Vec } from "../world/sculptor.ts";
import { middleOfHole, RACK, RACK_LABEL } from "../world/vakhterPlan.ts";
import { buildEnvelope, buildSealed, ENVELOPE, type Face, paintEnvelope, pressSeal, SEAL_COLOURS } from "./envelope.ts";
import { writeByHand } from "./handwriting.ts";
import { trace } from "./ink.ts";

const LETTERS = { width: 512, height: 128, size: 78 } as const;
const MOST_SHOWN = 3;
const LEANS = -0.16;
const WARM = new THREE.Color(0xffd98a);
const LIT = { waiting: 0.16, looked: 0.6 } as const;

const [place, lean, turn] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler()];
const AS_IT_IS = new THREE.Vector3(1, 1, 1);

interface Lying {
  readonly at: Vec;
  readonly tilt: number;
  readonly face: Face;
}

function buildLabels(): THREE.BufferGeometry {
  return mergeGeometries(
    Array.from({ length: PIGEONHOLES }, (_, place) => {
      const [x, y] = middleOfHole(place);
      const label = new THREE.PlaneGeometry(RACK_LABEL.width, RACK_LABEL.height);
      const uv = label.attributes.uv!;
      for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - (place + 1 - uv.getY(i)) / PIGEONHOLES);
      return label.translate(x, y - RACK.height / 2 + RACK_LABEL.height / 2 + RACK.board, RACK.back + RACK.depth + 0.006);
    }),
  );
}

function lay(hole: number, layer: number, face: Face): Lying {
  const [x, y, z] = middleOfHole(hole);
  const chance = Math.sin(hole * 12.9898 + layer * 78.233);
  return { at: [x + (layer - 0.5) * 0.02 + chance * 0.012, y + 0.047 + layer * 0.02, z + 0.045 - layer * 0.036], tilt: chance * 0.085 + (layer % 2 ? 0.07 : -0.02), face };
}

function stand({ at, tilt, face }: Lying): THREE.BufferGeometry {
  return (face === "back" ? buildSealed() : buildEnvelope("address")).applyMatrix4(place.compose(new THREE.Vector3(...at), lean.setFromEuler(turn.set(LEANS, 0, tilt)), AS_IT_IS));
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
    trace(ctx, strokes);
    ctx.restore();
  });
}

export class LetterRack {
  readonly root = new THREE.Group();
  readonly #print = paintEnvelope();
  readonly #paper = new THREE.MeshStandardMaterial({ map: this.#print, roughness: 0.85 });
  readonly #ownPaper = new THREE.MeshStandardMaterial({ map: this.#print, roughness: 0.85, emissive: WARM });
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
    this.#others = new THREE.Mesh(new THREE.BufferGeometry(), this.#paper);
    this.#own = new THREE.Mesh(new THREE.BufferGeometry(), this.#ownPaper);
    this.#seal = new THREE.Mesh(pressSeal(0.023), this.#wax);
    this.root.add(new THREE.Mesh(buildLabels(), this.#labels), this.#others, this.#own, this.#seal);
    this.show([], "", []);
  }

  get ownHole(): THREE.Vector3 | null {
    return this.#hasOwn ? this.#ownHole.clone().applyMatrix4(this.root.matrixWorld) : null;
  }

  show(holes: readonly Pigeonhole[], selfId: string, envelopes: readonly Envelope[]): void {
    writeNames(this.#names, holes);
    this.#labels.map!.needsUpdate = true;
    const fill = (mesh: THREE.Mesh, letters: readonly Lying[]) => {
      mesh.geometry.dispose();
      mesh.visible = letters.length > 0;
      mesh.geometry = mesh.visible ? mergeGeometries(letters.map(stand)) : new THREE.BufferGeometry();
    };
    fill(this.#others, holes.flatMap(({ personId, isFull }, hole) => (isFull && personId !== selfId ? [lay(hole, 0, hole % 2 ? "back" : "address"), lay(hole, 1, hole % 2 ? "address" : "back")] : [])));
    const ownHole = holes.findIndex(({ personId }) => personId === selfId);
    const own = ownHole < 0 ? [] : envelopes.slice(0, MOST_SHOWN).map((_, layer) => lay(ownHole, layer, layer === 0 ? "back" : "address"));
    fill(this.#own, own);
    this.#hasOwn = own.length > 0;
    const seal = envelopes[0]?.seal ?? null;
    this.#seal.visible = this.#hasOwn && seal !== null;
    if (seal) this.#wax.color.setHex(SEAL_COLOURS[seal]);
    if (!own[0]) return;
    const { at, tilt } = own[0];
    this.#ownHole.set(...at);
    this.#seal.rotation.set(LEANS, 0, tilt);
    this.#seal.position.set(0, ENVELOPE.height * 0.02, 0.0045).applyEuler(this.#seal.rotation).add(this.#ownHole);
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
    this.#print.dispose();
  }
}
