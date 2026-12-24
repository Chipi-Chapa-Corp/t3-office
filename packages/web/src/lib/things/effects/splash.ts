import * as THREE from "three";
import { createInstancedParticleMaterial } from "../../particlePool3d.ts";
import { Sheets } from "../../sheets.ts";
import { kitUniforms } from "../../world/kitBatch.ts";

const PER_SPLASH = { water: 130, rubber: 9 } as const;
const MOST = (PER_SPLASH.water + PER_SPLASH.rubber) * 4;
const GRAVITY = 9;
const SLOWS = 1.6;
const STRETCH = { perSpeed: 0.34, most: 3 } as const;
const TONES = [0xf2fbff, 0xcdeeff, 0xaee2f8, 0x8fd2f2].map((tone) => new THREE.Color(tone));
const DARKEST = 0.4;
const AHEAD = new THREE.Vector3(0, 0, 1);

interface Drop {
  readonly from: THREE.Vector3;
  readonly push: THREE.Vector3;
  readonly size: number;
  readonly tone: THREE.Color;
  readonly opacity: number;
  readonly ground: number;
  readonly bornAt: number;
}

const between = (low: number, high: number) => low + Math.random() * (high - low);
const [at, speed, size] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const [turn, matrix, shade] = [new THREE.Quaternion(), new THREE.Matrix4(), new THREE.Color()];

export class Splash {
  readonly root = new THREE.Group();
  readonly #material = createInstancedParticleMaterial(false);
  readonly #sheets = new Sheets(new THREE.IcosahedronGeometry(1, 1), this.#material, MOST);
  #drops: readonly Drop[] = [];

  constructor() {
    this.root.visible = false;
    this.root.add(this.#sheets.mesh);
  }

  burst(from: THREE.Vector3, ground: number, rubber: number, now: number): void {
    const scrap = new THREE.Color(rubber);
    const drops = Array.from({ length: PER_SPLASH.water + PER_SPLASH.rubber }, (_, i): Drop => {
      const isRubber = i >= PER_SPLASH.water;
      const [around, rise] = [Math.random() * Math.PI * 2, between(-0.35, 1)];
      const pace = between(0.6, 1) * (isRubber ? 2.4 : between(1.2, 4.6));
      const out = Math.sqrt(1 - rise * rise * 0.8);
      return {
        from: from.clone(),
        push: new THREE.Vector3(Math.cos(around) * out, rise * 0.85 + 0.15, Math.sin(around) * out).multiplyScalar(pace),
        size: isRubber ? 0.022 : 0.009 + 0.03 * Math.random() ** 2.5,
        tone: isRubber ? scrap : TONES[i % TONES.length]!,
        opacity: isRubber ? 1 : between(0.35, 0.75),
        ground,
        bornAt: now,
      };
    });
    this.#drops = [...this.#drops, ...drops].slice(-MOST);
  }

  update(now: number): void {
    if (this.#drops.length === 0) return;
    const light = THREE.MathUtils.lerp(1, DARKEST, kitUniforms.uNight.value);
    let shown = 0;
    this.#drops = this.#drops.filter(({ from, push, size: girth, tone, opacity, ground, bornAt }) => {
      const age = now - bornAt;
      const slowed = Math.exp(-SLOWS * age);
      at.copy(from).addScaledVector(push, (1 - slowed) / SLOWS);
      at.y -= (GRAVITY / 2) * age ** 2;
      if (at.y < ground) return false;
      speed.copy(push).multiplyScalar(slowed);
      speed.y -= GRAVITY * age;
      const pace = speed.length();
      turn.setFromUnitVectors(AHEAD, speed.divideScalar(pace));
      matrix.compose(at, turn, size.set(girth, girth, girth * Math.min(STRETCH.most, 1 + pace * STRETCH.perSpeed)));
      this.#sheets.lay(shown, matrix, shade.copy(tone).multiplyScalar(light), opacity);
      shown += 1;
      return true;
    });
    this.#sheets.show(shown);
    this.root.visible = shown > 0;
  }

  dispose(): void {
    this.#sheets.dispose();
    this.#material.dispose();
  }
}
