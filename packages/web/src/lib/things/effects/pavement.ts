import * as THREE from "three";
import { createInstancedParticleMaterial } from "../../particlePool3d.ts";
import { Sheets } from "../../sheets.ts";
import { kitUniforms } from "../../world/kitBatch.ts";
import { CHALK_WIDTH, RAINBOW } from "../kinds/chalk.ts";

const MOST = { chalk: 5_000, puddles: 24 } as const;
const STROKE = { length: 0.1, overlap: 1.25, jump: 0.8, opacity: 0.86 } as const;
const LASTS = { chalk: 240, puddles: 40 } as const;
const FADES_IN = 12;
const RAIN_WEARS = 9;
const WASHES = 0.6;
const PUDDLE = { tone: 0x16212b, opacity: 0.42, spreads: 0.35 } as const;
const HEIGHT = { chalk: 0.014, puddles: 0.02 } as const;
const REDRAWN_EVERY = 0.4;
const DARKEST = 0.34;
const GRAINS = [[-0.5, -0.3, -0.5, 0.42], [-0.32, -0.02, -0.38, 0.5], [-0.05, 0.2, -0.5, 0.46], [0.18, 0.4, -0.44, 0.5], [0.41, 0.5, -0.5, 0.3]] as const;

const SORTS = ["puddles", "chalk"] as const;
type Sort = (typeof SORTS)[number];

interface Stain {
  readonly at: THREE.Vector3;
  readonly turn: number;
  readonly width: number;
  readonly length: number;
  readonly tone: THREE.Color;
  readonly opacity: number;
  bornAt: number;
}

const EDGES = 40;
const UP = new THREE.Vector3(0, 1, 0);
const [matrix, turned, size, shade] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Color()];
const TONES = RAINBOW.map(({ tone }) => new THREE.Color(tone));
const WET = new THREE.Color(PUDDLE.tone);

const flat = (corners: readonly (readonly [number, number])[]) => new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(corners.flatMap(([x, z]) => [x, 0, z]), 3));
const stroke = () => flat(GRAINS.flatMap(([left, right, back, front]) => [[left, back], [left, front], [right, back], [right, back], [left, front], [right, front]] as const));
const blob = () => {
  const edge = (i: number) => {
    const [angle, reach] = [(i / EDGES) * Math.PI * 2, 0.86 + 0.09 * Math.sin((i / EDGES) * Math.PI * 6) + 0.05 * Math.sin((i / EDGES) * Math.PI * 10 + 1)];
    return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
  };
  return flat(Array.from({ length: EDGES }, (_, i) => [[0, 0], edge(i + 1), edge(i)] as const).flat());
};

export class Pavement {
  readonly root = new THREE.Group();
  readonly #material = createInstancedParticleMaterial(false);
  readonly #sheets: Readonly<Record<Sort, Sheets>> = { puddles: new Sheets(blob(), this.#material, MOST.puddles), chalk: new Sheets(stroke(), this.#material, MOST.chalk) };
  readonly #stains: Record<Sort, Stain[]> = { puddles: [], chalk: [] };
  readonly #pens = new Map<string, THREE.Vector3>();
  #worn = 0;
  #drawnAt = -Infinity;

  constructor() {
    this.root.visible = false;
    this.root.add(...SORTS.map((sort) => this.#sheets[sort].mesh));
  }

  get strokes(): readonly Pick<Stain, "at" | "bornAt">[] {
    return this.#stains.chalk;
  }

  lift(id: string): void {
    this.#pens.delete(id);
  }

  draw(id: string, tip: THREE.Vector3): boolean {
    const last = this.#pens.get(id);
    const length = last ? Math.hypot(tip.x - last.x, tip.z - last.z) : Infinity;
    if (length < STROKE.length) return false;
    this.#pens.set(id, tip.clone());
    if (!last || length > STROKE.jump) return false;
    const turn = Math.atan2(tip.x - last.x, tip.z - last.z);
    const middle = last.clone().add(tip).multiplyScalar(0.5);
    this.#add("chalk", RAINBOW.map(({ aside }, i) => {
      const flip = Math.random() < 0.5 ? 1 : -1;
      return {
        at: new THREE.Vector3(middle.x + Math.cos(turn) * aside, middle.y + HEIGHT.chalk, middle.z - Math.sin(turn) * aside),
        turn,
        width: CHALK_WIDTH * flip,
        length: length * STROKE.overlap * flip,
        tone: TONES[i]!,
        opacity: STROKE.opacity * (0.75 + Math.random() * 0.25),
        bornAt: this.#worn,
      };
    }));
    return true;
  }

  spill(at: THREE.Vector3, reach: number): void {
    for (const stain of this.#stains.chalk) if (stain.at.distanceTo(at) < WASHES) stain.bornAt = Math.min(stain.bornAt, this.#worn - LASTS.chalk + FADES_IN * 0.4);
    const puddle = { turn: Math.random() * 6, width: reach, length: reach * (0.75 + Math.random() * 0.25), tone: WET, opacity: PUDDLE.opacity, bornAt: this.#worn };
    this.#add("puddles", [{ ...puddle, at: at.clone().setY(at.y + HEIGHT.puddles) }]);
  }

  update(dt: number, rain: number, now: number): void {
    this.#worn += dt * (1 + rain * RAIN_WEARS);
    const isSpreading = this.#stains.puddles.some(({ bornAt }) => this.#worn - bornAt < PUDDLE.spreads * 2);
    if (now - this.#drawnAt < REDRAWN_EVERY && !isSpreading) return;
    this.#drawnAt = now;
    for (const sort of SORTS) this.#stains[sort] = this.#stains[sort].filter(({ bornAt }) => this.#worn < bornAt + LASTS[sort]);
    this.root.visible = SORTS.some((sort) => this.#stains[sort].length > 0);
    if (this.root.visible) for (const sort of SORTS) this.#show(sort);
  }

  dispose(): void {
    for (const sheets of Object.values(this.#sheets)) sheets.dispose();
    this.#material.dispose();
  }

  #add(sort: Sort, stains: readonly Stain[]): void {
    this.#stains[sort] = [...this.#stains[sort], ...stains].slice(-MOST[sort]);
    this.#drawnAt = -Infinity;
  }

  #show(sort: Sort): void {
    const light = THREE.MathUtils.lerp(1, DARKEST, kitUniforms.uNight.value);
    this.#stains[sort].forEach(({ at, turn, width, length, tone, opacity, bornAt }, i) => {
      const age = this.#worn - bornAt;
      const spread = sort === "puddles" ? Math.min(1, 0.4 + 0.6 * (age / PUDDLE.spreads)) : 1;
      matrix.compose(at, turned.setFromAxisAngle(UP, turn), size.set(width * spread, 1, length * spread));
      this.#sheets[sort].lay(i, matrix, shade.copy(tone).multiplyScalar(light), opacity * Math.min(1, (LASTS[sort] - age) / FADES_IN));
    });
    this.#sheets[sort].show(this.#stains[sort].length);
  }
}
