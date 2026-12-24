import * as THREE from "three";
import { type Broadcast, OPEN_AIR } from "../../boombox/loudspeakers.ts";
import { beatOf, TUNES } from "../../boombox/tunes.ts";
import type { ParticlePool3D } from "../../particlePool3d.ts";
import { SPEAKERS } from "../kinds/boombox.ts";
import type { PlayingThing } from "../thingStage.ts";

const FELT_WITHIN = 7;
const NOTE = { rises: 0.55, seconds: 1.5, size: 0.36, tones: [0xffd166, 0xff8fab, 0x8ecbff, 0xb5e48c] } as const;

const spot = new THREE.Vector3();
const ahead = new THREE.Vector3();

export interface Beat {
  readonly beat: number;
  readonly closeness: number;
}

export class Boomboxes {
  #sources: readonly { readonly at: THREE.Vector3; readonly beat: number }[] = [];
  readonly #lastBeats = new Map<string, number>();

  live(playing: readonly PlayingThing[], clock: number, particles: ParticlePool3D, loudnessAt: (x: number, z: number) => number): Broadcast[] {
    this.#sources = playing.map(({ id, tune, matrix }) => {
      const beat = beatOf(TUNES[tune], clock);
      if (this.#lastBeats.get(id) !== Math.floor(beat)) this.#thump(matrix, Math.floor(beat), particles);
      this.#lastBeats.set(id, Math.floor(beat));
      return { at: new THREE.Vector3().setFromMatrixPosition(matrix), beat };
    });
    return playing.map(({ id, tune }, i) => ({ id, tune, cutoff: OPEN_AIR, loudness: loudnessAt(this.#sources[i]!.at.x, this.#sources[i]!.at.z) }));
  }

  beatAt(person: THREE.Vector3): Beat | null {
    let nearest: Beat | null = null;
    for (const { at, beat } of this.#sources) {
      const closeness = 1 - at.distanceTo(person) / FELT_WITHIN;
      if (closeness > (nearest?.closeness ?? 0)) nearest = { beat, closeness };
    }
    return nearest;
  }

  #thump(matrix: THREE.Matrix4, beat: number, particles: ParticlePool3D): void {
    ahead.set(0, 0, 1).transformDirection(matrix);
    for (const speaker of SPEAKERS) {
      const { x, y, z } = spot.set(...speaker).applyMatrix4(matrix);
      particles.spawn({ kind: "ring", x, y, z, vx: ahead.x * 0.35, vy: ahead.y * 0.35, vz: ahead.z * 0.35, colorHex: 0xffffff, opacity: 0.2, baseScale: 0.3, grow: 1.3, spin: 0, maxAge: 0.38, rotY: Math.atan2(ahead.x, ahead.z) });
    }
    const { x, y, z } = spot.set(...SPEAKERS[beat % 2]!).applyMatrix4(matrix);
    const aside = beat % 2 === 0 ? -0.22 : 0.22;
    particles.spawnSpeechSymbol({ symbol: "♪", x, y: y + 0.12, z, vx: ahead.x * 0.2 + ahead.z * aside, vy: NOTE.rises, vz: ahead.z * 0.2 - ahead.x * aside, colorHex: NOTE.tones[beat % NOTE.tones.length]!, baseScale: NOTE.size, maxAge: NOTE.seconds });
  }
}
