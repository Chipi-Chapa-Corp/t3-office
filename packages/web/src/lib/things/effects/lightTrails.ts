import * as THREE from "three";
import { createInstancedParticleMaterial } from "../../particlePool3d.ts";
import { Sheets } from "../../sheets.ts";
import { kitUniforms } from "../../world/kitBatch.ts";

const MOST = 900;
const LASTS = { drawn: 9, swept: 0.5 } as const;
const FADES = 2.5;
const SHORTEST = 0.012;
const JUMP = 0.6;
const LAYERS = [{ width: 0.085, opacity: 0.2, tone: 0xff8a3a, power: 1.2 }, { width: 0.026, opacity: 0.95, tone: 0xffdf9a, power: 2.2 }] as const;
const BY_DAY = 0.45;

interface Streak {
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  readonly goneAt: number;
}

const [x, y, z, middle] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const matrix = new THREE.Matrix4();
const size = new THREE.Vector3();
const tone = new THREE.Color();

export class LightTrails {
  readonly root = new THREE.Group();
  readonly #material = createInstancedParticleMaterial(false);
  readonly #sheets = new Sheets(new THREE.PlaneGeometry(1, 1), this.#material, MOST * LAYERS.length);
  readonly #tips = new Map<string, THREE.Vector3>();
  #streaks: readonly Streak[] = [];

  constructor() {
    this.root.visible = false;
    this.root.add(this.#sheets.mesh);
  }

  get streaks(): readonly Streak[] {
    return this.#streaks;
  }

  lift(id: string): void {
    this.#tips.delete(id);
  }

  draw(id: string, tip: THREE.Vector3, isDrawing: boolean, now: number): void {
    const last = this.#tips.get(id);
    const length = last ? last.distanceTo(tip) : Infinity;
    if (length < SHORTEST) return;
    const to = tip.clone();
    this.#tips.set(id, to);
    if (last && length < JUMP) this.#streaks = [...this.#streaks, { from: last, to, goneAt: now + (isDrawing ? LASTS.drawn : LASTS.swept) }].slice(-MOST);
  }

  update(now: number, facing: THREE.Quaternion): void {
    if (this.#streaks.length === 0) return;
    this.#streaks = this.#streaks.filter(({ goneAt }) => now < goneAt);
    const share = THREE.MathUtils.lerp(BY_DAY, 1, kitUniforms.uNight.value);
    this.#streaks.forEach(({ from, to, goneAt }, i) => {
      y.copy(to).sub(from);
      const length = y.length();
      middle.copy(from).add(to).multiplyScalar(0.5);
      x.crossVectors(y.normalize(), z.set(0, 0, 1).applyQuaternion(facing)).normalize();
      z.crossVectors(x, y);
      const left = Math.min(1, (goneAt - now) / FADES);
      LAYERS.forEach(({ width, opacity, tone: color, power }, layer) => {
        matrix.makeBasis(x, y, z).scale(size.set(width * (0.5 + left * 0.5), length + width * 0.5, 1)).setPosition(middle);
        this.#sheets.lay(layer * this.#streaks.length + i, matrix, tone.set(color).multiplyScalar(power), opacity * left * share);
      });
    });
    this.#sheets.show(this.#streaks.length * LAYERS.length);
    this.root.visible = this.#streaks.length > 0;
  }

  dispose(): void {
    this.#sheets.dispose();
    this.#material.dispose();
  }
}
