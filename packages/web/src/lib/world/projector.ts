import * as THREE from "three";
import { createInstancedParticleMaterial } from "../particlePool3d.ts";
import { Sheets } from "../sheets.ts";
import { SCREEN } from "./cinemaHall.ts";
import { seeded } from "./random.ts";

const WIDTHS = Array.from({ length: 12 }, (_, i) => 1 - i / 13);
const LENGTHS = [1, 0.62, 0.36, 0.2] as const;
const BEAM_OPACITY = 0.0032;
const SPECKS = 110;
const SPECK = { size: 0.0045, opacity: 0.75, metresPerSecond: 0.035 } as const;
const WHITE = new THREE.Color(0xffffff);

interface Speck {
  readonly start: number;
  readonly aside: number;
  readonly up: number;
  readonly phase: number;
}

const matrix = new THREE.Matrix4();
const tone = new THREE.Color();

function pyramid(): THREE.BufferGeometry {
  const rim = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const;
  const corners = rim.flatMap(([ax, ay], i) => {
    const [bx, by] = rim[(i + 1) % rim.length]!;
    return [0, 0, 0, ax, ay, 1, bx, by, 1, 0, 0, 0, bx, by, 1, ax, ay, 1];
  });
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
}

export class Projector {
  readonly root = new THREE.Group();
  readonly #material = createInstancedParticleMaterial(false);
  readonly #beam = new Sheets(pyramid(), this.#material, WIDTHS.length * LENGTHS.length);
  readonly #dust = new Sheets(new THREE.OctahedronGeometry(1), this.#material, SPECKS);
  readonly #lens: THREE.Vector3;
  readonly #throw: THREE.Vector3;
  readonly #specks: readonly Speck[];

  constructor(lens: THREE.Vector3, screen: THREE.Vector3) {
    this.#lens = lens;
    this.#throw = screen.clone().sub(lens);
    this.#material.blending = THREE.AdditiveBlending;
    const random = seeded(1895);
    this.#specks = Array.from({ length: SPECKS }, () => ({ start: random(), aside: random() - 0.5, up: random() - 0.5, phase: random() * Math.PI * 2 }));
    this.root.add(this.#beam.mesh, this.#dust.mesh);
  }

  shine(time: number, light: number, strength: number): void {
    this.root.visible = strength > 0;
    if (!this.root.visible) return;
    const { x, y, z } = this.#throw;
    const flicker = 0.9 + 0.1 * Math.sin(time * 23) * Math.sin(time * 7.1);
    tone.set(light).lerp(WHITE, 0.45);
    WIDTHS.forEach((width, i) =>
      LENGTHS.forEach((length, k) => {
        const [w, h] = [SCREEN.width * width * length, SCREEN.height * width * length];
        matrix.set(w, 0, x * length, this.#lens.x, 0, h, y * length, this.#lens.y, 0, 0, z * length, this.#lens.z, 0, 0, 0, 1);
        this.#beam.lay(i * LENGTHS.length + k, matrix, tone, BEAM_OPACITY * strength * flicker);
      }),
    );
    this.#beam.show(WIDTHS.length * LENGTHS.length);
    this.#specks.forEach(({ start, aside, up, phase }, i) => {
      const along = (start + (time * SPECK.metresPerSecond) / Math.abs(z)) % 1;
      const across = aside + Math.sin(time * 0.31 + phase) * 0.04;
      const rise = up + Math.sin(time * 0.23 + phase * 2) * 0.05;
      matrix.makeScale(SPECK.size, SPECK.size, SPECK.size).setPosition(this.#lens.x + (x + across * SCREEN.width) * along, this.#lens.y + (y + rise * SCREEN.height) * along, this.#lens.z + z * along);
      const twinkle = 0.35 + 0.65 * Math.max(0, Math.sin(time * 1.3 + phase * 5));
      this.#dust.lay(i, matrix, tone, SPECK.opacity * strength * twinkle * (1 - along * 0.6));
    });
    this.#dust.show(SPECKS);
  }

  dispose(): void {
    this.#beam.dispose();
    this.#dust.dispose();
    this.#material.dispose();
  }
}
