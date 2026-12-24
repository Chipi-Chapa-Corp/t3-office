import * as THREE from "three";
import { createInstancedParticleMaterial } from "../../particlePool3d.ts";
import { Sheets } from "../../sheets.ts";
import { seeded } from "../random.ts";
import { softDisc } from "./softShapes.ts";

const PUFFS = 64;
const HISSES_MS = 1300;
const HANGS_MS = 1500;
const JET = { reach: 1.15, tires: 3.4, rises: 0.42, strays: 0.2 } as const;
const PUFF = { small: 0.035, wide: 0.36 } as const;
const THICKNESS = 0.42;
const DIMS = 0.72;
const WHITE = new THREE.Color(0xf6f8f8);

export const STEAMS_MS = HISSES_MS + HANGS_MS;

const matrix = new THREE.Matrix4();
const tone = new THREE.Color();
const [at, toEye, side, up] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

export class SteamJet {
  readonly #material = createInstancedParticleMaterial(false);
  readonly #puffs = new Sheets(softDisc(16, 4), this.#material, PUFFS);
  readonly #strays: readonly THREE.Vector3[];

  constructor() {
    const random = seeded(417);
    this.#strays = Array.from({ length: PUFFS }, () => new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(JET.strays * 2));
  }

  get mesh(): THREE.InstancedMesh {
    return this.#puffs.mesh;
  }

  blow(valve: THREE.Vector3, ahead: THREE.Vector3, sinceMs: number, eye: THREE.Vector3, dark: number): void {
    let shown = 0;
    if (sinceMs < STEAMS_MS) {
      this.#material.opacity = THICKNESS * (1 - THREE.MathUtils.smoothstep(sinceMs, HISSES_MS, STEAMS_MS));
      tone.copy(WHITE).multiplyScalar(1 - dark * DIMS);
      for (const [i, stray] of this.#strays.entries()) {
        const age = (sinceMs - (i / PUFFS) * HISSES_MS) / HANGS_MS;
        if (age <= 0 || age >= 1) continue;
        const flown = 1 - Math.exp(-age * JET.tires);
        at.copy(valve).addScaledVector(ahead, flown * JET.reach).addScaledVector(stray, flown);
        at.y += age * age * JET.rises;
        const radius = THREE.MathUtils.lerp(PUFF.small, PUFF.wide, flown) * (1 - age ** 3);
        toEye.copy(eye).sub(at).normalize();
        side.crossVectors(THREE.Object3D.DEFAULT_UP, toEye).normalize();
        up.crossVectors(toEye, side);
        matrix.makeBasis(side.multiplyScalar(radius), toEye, up.multiplyScalar(-radius)).setPosition(at);
        this.#puffs.lay(shown++, matrix, tone, 1);
      }
    }
    this.#puffs.show(shown);
  }

  dispose(): void {
    this.#puffs.dispose();
    this.#material.dispose();
  }
}
