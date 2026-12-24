import * as THREE from "three";
import type { ParticlePool3D } from "../../particlePool3d.ts";
import type { OfficeSoundEngine } from "../../soundEngine.ts";
import type { ThingBearers } from "../bearers.ts";
import { kindOf } from "../catalog.ts";
import { CANOPY } from "../kinds/umbrella.ts";
import type { CarriedThing } from "../thingStage.ts";
import { BubbleSwarm } from "./bubbleSwarm.ts";
import { type Air, EFFECTS } from "./moments.ts";

const SCRAPS = 26;
const DROPLETS = 5;

function seedOf(id: string, step: number): number {
  let seed = step + 1;
  for (const letter of id) seed = (seed * 31 + letter.charCodeAt(0)) % 2147483647;
  return seed + 1;
}

export class ThingEffects {
  readonly root = new THREE.Group();
  readonly #bearers: ThingBearers;
  readonly #particles: () => ParticlePool3D | null;
  readonly #sounds: () => OfficeSoundEngine;
  readonly #loudnessAt: (x: number, z: number) => number;
  readonly #swarm: BubbleSwarm;
  readonly #breathOf = new Map<string, number>();
  #shelters: readonly THREE.Vector3[] = [];
  #flames: readonly THREE.Vector3[] = [];
  #now = 0;

  constructor(bearers: ThingBearers, particles: () => ParticlePool3D | null, sounds: () => OfficeSoundEngine, loudnessAt: (x: number, z: number) => number) {
    this.#bearers = bearers;
    this.#particles = particles;
    this.#sounds = sounds;
    this.#loudnessAt = loudnessAt;
    this.#swarm = new BubbleSwarm((at) => this.#popBubble(at));
    this.root.userData.staticWorld = true;
  }

  get flames(): readonly THREE.Vector3[] {
    return this.#flames;
  }

  isSheltered(x: number, y: number, z: number): boolean {
    return this.#shelters.some((apex) => y < apex.y && Math.hypot(x - apex.x, z - apex.z) < CANOPY.radius);
  }

  live(carried: readonly CarriedThing[], air: Air): void {
    this.#now += air.dt;
    const shelters: THREE.Vector3[] = [];
    const flames: THREE.Vector3[] = [];
    for (const { id, by } of carried) {
      const effect = EFFECTS[kindOf(id)];
      const carriage = effect && this.#bearers.carriageOf(by, id);
      if (!carriage) continue;
      const { matrix, motion } = carriage;
      effect({
        ...air, id, motion, matrix,
        loudness: this.#loudnessAt(matrix.elements[12], matrix.elements[14]),
        sounds: this.#sounds(),
        shelter: (apex) => shelters.push(apex.clone()),
        shine: (at) => flames.push(at.clone()),
        breathe: (breath) => {
          if (this.#breathOf.get(id) === motion.step) return;
          this.#breathOf.set(id, motion.step);
          if (!this.#swarm.root.parent) this.root.add(this.#swarm.root);
          this.#swarm.blow({ ...breath, seed: seedOf(id, motion.step), colliders: air.world.colliders }, this.#now);
        },
      });
    }
    this.#shelters = shelters;
    this.#flames = flames;
    this.#swarm.update(this.#now, this.#bearers.whereabouts(), air.facing);
  }

  burst([x, y, z]: readonly [number, number, number], color: number): void {
    for (let i = 0; i < SCRAPS; i += 1) {
      const [turn, rise, pace] = [Math.random() * Math.PI * 2, Math.random() * 2 - 1, 1.2 + Math.random() * 1.6];
      this.#particles()?.spawn({ kind: "spark", x, y, z, vx: Math.cos(turn) * pace, vy: rise * pace, vz: Math.sin(turn) * pace, colorHex: color, opacity: 1, baseScale: 0.7, grow: 0, shrink: 0.8, spin: 7, maxAge: 0.5 + Math.random() * 0.3 });
    }
  }

  dispose(): void {
    this.#swarm.dispose();
  }

  #popBubble({ x, y, z }: THREE.Vector3): void {
    const loudness = this.#loudnessAt(x, z);
    if (loudness > 0) this.#sounds().playBubblePop(loudness);
    for (let i = 0; i < DROPLETS; i += 1) {
      const turn = (i / DROPLETS) * Math.PI * 2;
      this.#particles()?.spawn({ kind: "spark", x, y, z, vx: Math.cos(turn) * 0.5, vy: Math.sin(turn) * 0.5, vz: 0, colorHex: 0xe6f4ff, opacity: 0.8, baseScale: 0.1, grow: 0, shrink: 0.7, spin: 4, maxAge: 0.2 });
    }
  }
}
