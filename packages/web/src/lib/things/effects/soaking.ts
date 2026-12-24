import * as THREE from "three";
import type { ParticlePool3D } from "../../particlePool3d.ts";

const REACH = 1.25;
const DRIES_IN = 32;
const RAIN = { soaksIn: 22, most: 0.75 } as const;
const DRIPS = { perSecond: 9, whileOver: 0.3, seconds: 0.45 } as const;
const TONE = 0xbfe6fb;

const between = (low: number, high: number) => low + Math.random() * (high - low);

export class Soaking {
  readonly #soaked = new Map<string, { readonly wetness: number; readonly since: number }>();

  splash(at: THREE.Vector3, people: Iterable<readonly [id: string, at: THREE.Vector3]>, isDry: (person: THREE.Vector3) => boolean, now: number): void {
    for (const [id, person] of people) {
      const caught = 1.2 - Math.hypot(person.x - at.x, person.z - at.z) / REACH;
      if (caught > 0 && !isDry(person)) this.#soaked.set(id, { wetness: Math.min(1, this.wetnessOf(id, now) + caught), since: now });
    }
  }

  rainOn(people: Iterable<readonly [id: string, at: THREE.Vector3]>, isDry: (person: THREE.Vector3, id: string) => boolean, rain: number, now: number, dt: number): void {
    for (const [id, person] of people) {
      const wetness = this.wetnessOf(id, now);
      if (wetness < RAIN.most * rain && !isDry(person, id)) this.#soaked.set(id, { wetness: wetness + (rain * dt) / RAIN.soaksIn, since: now });
    }
  }

  wetnessOf(id: string, now: number): number {
    const soaked = this.#soaked.get(id);
    return soaked ? Math.max(0, soaked.wetness - (now - soaked.since) / DRIES_IN) : 0;
  }

  drip(people: Iterable<readonly [id: string, at: THREE.Vector3]>, particles: ParticlePool3D, now: number, dt: number): void {
    for (const [id, { x, y, z }] of people) {
      const wetness = this.wetnessOf(id, now);
      if (wetness < DRIPS.whileOver || Math.random() > DRIPS.perSecond * wetness * dt) continue;
      const [turn, out] = [Math.random() * Math.PI * 2, between(0.12, 0.26)];
      particles.spawn({ kind: "spark", x: x + Math.cos(turn) * out, y: y + between(0.55, 1.3), z: z + Math.sin(turn) * out, vx: 0, vy: -1.3, vz: 0, colorHex: TONE, opacity: 0.85, baseScale: 0.17, grow: 0, spin: 0, maxAge: DRIPS.seconds });
    }
  }
}
