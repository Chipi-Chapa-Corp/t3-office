import * as THREE from "three";
import { createInstancedParticleMaterial } from "../../particlePool3d.ts";
import { Sheets } from "../../sheets.ts";
import { seeded } from "../random.ts";
import { SHOP } from "../shopPlan.ts";
import type { Cellar } from "./cellarPlan.ts";
import { CANS, canSpot } from "./leverPlan.ts";
import { MirrorSpots } from "./mirrorSpots.ts";
import { PARTY_COLORS } from "./partyColors.ts";
import { softBeam, softDisc } from "./softShapes.ts";

const POOL = { radius: 1.5, opacity: 0.62 } as const;
const BEAM = { spread: 0.95, clear: 0.035, inFog: 0.42 } as const;
const PUFFS = 30;
const PUFF = { radius: 1.5, opacity: 0.17, drift: 0.16 } as const;
const MIST = new THREE.Color(0xc4d2e4);

export interface Mood {
  readonly dark: number;
  readonly ball: number;
  readonly ballAt: number;
  readonly fog: number;
  readonly beat: number;
  readonly clock: number;
  readonly eye: THREE.Vector3;
  readonly people: readonly THREE.Vector3[];
}

export interface Pool {
  readonly x: number;
  readonly z: number;
  readonly color: number;
  readonly strength: number;
}

const matrix = new THREE.Matrix4();
const [tone, glow] = [new THREE.Color(), new THREE.Color()];
const [wide, face, axis, seenFrom] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

export function poolsAt({ halfWidth, back }: Cellar, { beat, dark }: Pick<Mood, "beat" | "dark">): Pool[] {
  const reach = { x: halfWidth - 1.2, z: (SHOP.front - back) / 2 - 1.2 };
  const pulse = 0.72 + 0.28 * Math.exp(-(beat % 1) * 3.5);
  return PARTY_COLORS.map((color, i) => ({
    x: Math.sin(beat * 0.61 + i * 1.7) * reach.x,
    z: (SHOP.front + back) / 2 + Math.cos(beat * 0.43 + i * 2.3) * reach.z,
    color,
    strength: dark * pulse,
  }));
}

export class PartyLights {
  readonly root = new THREE.Group();
  readonly #cellar: Cellar;
  readonly #material = createInstancedParticleMaterial(false);
  readonly #discs = new Sheets(softDisc(20, 4), this.#material, CANS.length + PUFFS);
  readonly #beams = new Sheets(softBeam(8, 8), this.#material, CANS.length);
  readonly #spots: MirrorSpots;
  readonly #puffs: readonly { readonly x: number; readonly z: number; readonly y: number; readonly phase: number; readonly size: number }[];

  constructor(cellar: Cellar) {
    this.#cellar = cellar;
    this.#material.blending = THREE.AdditiveBlending;
    this.#spots = new MirrorSpots(cellar, this.#material);
    const random = seeded(1978);
    this.#puffs = Array.from({ length: PUFFS }, (_, i) => ({ x: (random() * 2 - 1) * (cellar.halfWidth - 1), z: SHOP.front - 1 + (cellar.back - SHOP.front + 2) * random(), y: 0.04 + (i / PUFFS) * 0.42, phase: random() * Math.PI * 2, size: 0.6 + random() * 0.6 }));
    this.root.position.set(cellar.x, cellar.y, cellar.z);
    this.root.rotation.y = cellar.rotY;
    this.root.visible = false;
    this.root.add(this.#discs.mesh, this.#beams.mesh, this.#spots.mesh);
  }

  shine(mood: Mood): void {
    this.root.visible = mood.dark > 0 || mood.ball > 0 || mood.fog > 0;
    if (!this.root.visible) return;
    const pools = poolsAt(this.#cellar, mood);
    this.root.worldToLocal(seenFrom.copy(mood.eye));
    this.#layDiscs(pools, mood);
    this.#layBeams(pools, mood);
    this.#spots.scatter(mood.ball * (0.3 + 0.7 * mood.dark), mood.ballAt, mood.clock, seenFrom, mood.people.map((person) => this.root.worldToLocal(person.clone())));
  }

  dispose(): void {
    for (const lights of [this.#discs, this.#beams, this.#spots, this.#material]) lights.dispose();
  }

  #layDiscs(pools: readonly Pool[], { dark, fog, clock }: Mood): void {
    let shown = 0;
    if (dark > 0) {
      for (const [i, { x, z, color, strength }] of pools.entries()) {
        matrix.makeScale(POOL.radius, 1, POOL.radius).setPosition(x, 0.012 + i * 0.002, z);
        this.#discs.lay(shown++, matrix, tone.set(color), POOL.opacity * strength);
      }
    }
    if (fog > 0) {
      for (const { x, z, y, phase, size } of this.#puffs) {
        const spot = { x: x + Math.sin(clock * PUFF.drift + phase) * 0.6, z: z + Math.cos(clock * PUFF.drift * 0.8 + phase * 2) * 0.6 };
        tone.copy(MIST).multiplyScalar(1 - dark * 0.72);
        for (const { x: px, z: pz, color, strength } of pools) tone.add(glow.set(color).multiplyScalar((strength * 1.5) / (1 + 1.6 * ((px - spot.x) ** 2 + (pz - spot.z) ** 2))));
        const radius = PUFF.radius * size * fog;
        matrix.makeScale(radius, 1, radius).setPosition(spot.x, y + Math.sin(clock * 0.4 + phase) * 0.03, spot.z);
        this.#discs.lay(shown++, matrix, tone, PUFF.opacity * fog);
      }
    }
    this.#discs.show(shown);
  }

  #layBeams(pools: readonly Pool[], { dark, fog }: Mood): void {
    if (dark === 0) return this.#beams.show(0);
    for (const [i, { x, z, color, strength }] of pools.entries()) {
      const from = canSpot(this.#cellar, CANS[i]!);
      axis.set(x - from.x, -from.y, z - from.z);
      wide.copy(seenFrom).sub(from).cross(axis);
      const clearance = wide.length() / axis.length();
      const shown = THREE.MathUtils.smoothstep(clearance, BEAM.spread * 0.4, BEAM.spread * 1.6) * strength * THREE.MathUtils.lerp(BEAM.clear, BEAM.inFog, fog);
      wide.normalize();
      matrix.makeBasis(wide.multiplyScalar(BEAM.spread), face.crossVectors(axis, wide).normalize(), axis).setPosition(from.x, from.y, from.z);
      this.#beams.lay(i, matrix, tone.set(color), shown);
    }
    this.#beams.show(CANS.length);
  }
}
