import * as THREE from "three";
import { createInstancedParticleMaterial } from "../particlePool3d.ts";
import { smooth } from "../people/form.ts";
import { seeded } from "../world/random.ts";
import type { Shaft } from "./elsewhere.ts";

const [COLUMNS, ROWS, MOTES] = [9, 10, 22] as const;
const RIBBON = COLUMNS * ROWS;
const CORNERS = [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1]] as const;
const NARROWEST = 0.05;
const MOTE = { half: 0.0085, bright: 2.6, sinks: 0.012 } as const;
const TOO_CLOSE = { from: 0.4, to: 2.2 } as const;
const MOTE_TOO_CLOSE = { from: 0.8, to: 1.6 } as const;

const [eye, sight, side, spot, right, up] = Array.from({ length: 6 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

const alongBeam = (share: number) => (smooth(0, 0.07, share) * (1 - smooth(0.55, 1, share)) * 0.45) / (0.3 + share);
const acrossBeam = (aside: number) => (1 - aside * aside) ** 2;

interface Mote {
  readonly share: number;
  readonly aside: number;
  readonly angle: number;
  readonly pace: number;
}

class Beam {
  readonly mesh: THREE.InstancedMesh;
  readonly #position = new THREE.BufferAttribute(new Float32Array((RIBBON + MOTES * CORNERS.length) * 3), 3).setUsage(THREE.DynamicDrawUsage);
  readonly #opacity = new THREE.BufferAttribute(new Float32Array(RIBBON + MOTES * CORNERS.length), 1).setUsage(THREE.DynamicDrawUsage);
  readonly #from: THREE.Vector3;
  readonly #ray: THREE.Vector3;
  readonly #basis: readonly [THREE.Vector3, THREE.Vector3];
  readonly #motes: readonly Mote[];
  readonly #half: number;
  readonly #strength: number;
  clock = 0;

  constructor({ from, to, wide, color, strength }: Shaft, stance: THREE.Matrix4, material: THREE.Material, seed: number) {
    const random = seeded(seed);
    this.#from = new THREE.Vector3(...from).applyMatrix4(stance);
    this.#ray = new THREE.Vector3(...to).applyMatrix4(stance).sub(this.#from);
    const first = new THREE.Vector3(this.#ray.y, this.#ray.z, this.#ray.x).cross(this.#ray).normalize();
    this.#basis = [first, new THREE.Vector3().crossVectors(this.#ray, first).normalize()];
    this.#half = wide / 2;
    this.#strength = strength;
    this.#motes = Array.from({ length: MOTES }, () => ({ share: random(), aside: Math.sqrt(random()) * 0.85, angle: random() * Math.PI * 2, pace: 0.5 + random() }));
    const geometry = new THREE.BufferGeometry().setAttribute("position", this.#position).setAttribute("aOpacity", this.#opacity);
    geometry.setIndex([
      ...Array.from({ length: (ROWS - 1) * (COLUMNS - 1) }, (_, i) => {
        const low = Math.floor(i / (COLUMNS - 1)) * COLUMNS + (i % (COLUMNS - 1));
        return [low, low + 1, low + COLUMNS, low + 1, low + COLUMNS + 1, low + COLUMNS];
      }).flat(),
      ...this.#motes.flatMap((_, i) => [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1].map((corner) => RIBBON + i * CORNERS.length + corner)),
    ]);
    this.mesh = new THREE.InstancedMesh(geometry, material, 1);
    this.mesh.setMatrixAt(0, new THREE.Matrix4());
    this.mesh.setColorAt(0, new THREE.Color(color));
    this.mesh.frustumCulled = false;
    this.mesh.onBeforeRender = (_renderer, _scene, camera) => this.#face(camera);
  }

  #widthAt(share: number): number {
    return this.#half * (NARROWEST + (1 - NARROWEST) * share);
  }

  #face(camera: THREE.Camera): void {
    eye.setFromMatrixPosition(camera.matrixWorld);
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    for (let row = 0; row < ROWS; row += 1) {
      const share = row / (ROWS - 1);
      spot.copy(this.#ray).multiplyScalar(share).add(this.#from);
      side.crossVectors(this.#ray, sight.copy(eye).sub(spot));
      const wide = this.#widthAt(share);
      const outside = 0.3 + 0.7 * smooth(0.5, 1.8, side.length() / this.#ray.length() / wide);
      const bright = this.#strength * alongBeam(share) * outside * smooth(TOO_CLOSE.from, TOO_CLOSE.to, sight.length());
      side.setLength(wide);
      for (let column = 0; column < COLUMNS; column += 1) {
        const aside = (column / (COLUMNS - 1)) * 2 - 1;
        const vertex = row * COLUMNS + column;
        this.#position.setXYZ(vertex, spot.x + side.x * aside, spot.y + side.y * aside, spot.z + side.z * aside);
        this.#opacity.setX(vertex, bright * acrossBeam(aside));
      }
    }
    this.#motes.forEach(({ share: born, aside, angle, pace }, i) => {
      const share = (born + this.clock * MOTE.sinks * pace) % 1;
      const wide = this.#widthAt(share) * aside;
      const turn = angle + this.clock * 0.06 * pace;
      spot.copy(this.#ray).multiplyScalar(share).add(this.#from).addScaledVector(this.#basis[0], Math.cos(turn) * wide).addScaledVector(this.#basis[1], Math.sin(turn) * wide);
      const glint = 0.55 + 0.45 * Math.sin(this.clock * pace * 1.7 + angle * 5);
      const bright = Math.min(1, this.#strength * MOTE.bright) * glint * smooth(0, 0.1, share) * (1 - smooth(0.8, 1, share)) * smooth(MOTE_TOO_CLOSE.from, MOTE_TOO_CLOSE.to, spot.distanceTo(eye));
      CORNERS.forEach(([x, y], corner) => {
        const vertex = RIBBON + i * CORNERS.length + corner;
        this.#position.setXYZ(vertex, spot.x + (right.x * x + up.x * y) * MOTE.half, spot.y + (right.y * x + up.y * y) * MOTE.half, spot.z + (right.z * x + up.z * y) * MOTE.half);
        this.#opacity.setX(vertex, corner === 0 ? bright : 0);
      });
    });
    this.#position.needsUpdate = true;
    this.#opacity.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

export class Shafts {
  readonly root = new THREE.Group();
  readonly #material = createInstancedParticleMaterial(true);
  readonly #beams: readonly Beam[];

  constructor(shafts: readonly Shaft[], stance: THREE.Matrix4) {
    this.#material.blending = THREE.AdditiveBlending;
    this.#beams = shafts.map((shaft, i) => new Beam(shaft, stance, this.#material, 700 + i));
    for (const { mesh } of this.#beams) this.root.add(mesh);
  }

  step(clock: number): void {
    for (const beam of this.#beams) beam.clock = clock;
  }

  dispose(): void {
    for (const beam of this.#beams) beam.dispose();
    this.#material.dispose();
  }
}
