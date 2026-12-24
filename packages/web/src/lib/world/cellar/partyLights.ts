import * as THREE from "three";
import { createInstancedParticleMaterial } from "../../particlePool3d.ts";
import { Sheets } from "../../sheets.ts";
import { SHOP } from "../shopPlan.ts";
import { seeded } from "../random.ts";
import type { Cellar } from "./cellarPlan.ts";
import { CANS, canSpot, CEILING, middleOf } from "./leverPlan.ts";
import { PARTY_COLORS } from "./partyColors.ts";

const GOLDEN = 2.399963;
const OFF_WALL = 0.014;
const RAYS = 230;
const RAY = { size: 0.042, opacity: 0.85, turnsPerSecond: 0.055 } as const;
const SIDES = 20;
const DISC_RINGS = 4;
const POOL = { radius: 1.5, opacity: 0.62 } as const;
const CONE = { shells: [1, 0.55], spread: 1.05, opacity: 0.05, atFloor: 0.25, inFog: 2.4 } as const;
const PUFFS = 30;
const PUFF = { radius: 1.5, opacity: 0.17, drift: 0.16 } as const;
const WHITE = new THREE.Color(0xffffff);
const MIST = new THREE.Color(0xc4d2e4);

export interface Mood {
  readonly dark: number;
  readonly ball: number;
  readonly ballAt: number;
  readonly fog: number;
  readonly beat: number;
  readonly clock: number;
  readonly eye: THREE.Vector3;
}

export interface Pool {
  readonly x: number;
  readonly z: number;
  readonly color: number;
  readonly strength: number;
}

const matrix = new THREE.Matrix4();
const [tone, glow] = [new THREE.Color(), new THREE.Color()];
const [right, up, ahead, at, way, seenFrom] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

function fading(corners: readonly (readonly [x: number, y: number, z: number, opacity: number])[]): THREE.BufferGeometry {
  return new THREE.BufferGeometry()
    .setAttribute("position", new THREE.Float32BufferAttribute(corners.flatMap(([x, y, z]) => [x, y, z]), 3))
    .setAttribute("aOpacity", new THREE.Float32BufferAttribute(corners.map(([, , , opacity]) => opacity), 1));
}

const rimAt = (i: number): readonly [number, number] => [Math.cos((i / SIDES) * Math.PI * 2), Math.sin((i / SIDES) * Math.PI * 2)];

function softDisc(): THREE.BufferGeometry {
  const at = ([x, z]: readonly [number, number], radius: number) => [x * radius, 0, z * radius, (1 - radius * radius) ** 2] as const;
  return fading(Array.from({ length: SIDES * DISC_RINGS }, (_, i) => {
    const [a, b] = [rimAt(i % SIDES), rimAt((i % SIDES) + 1)];
    const [near, far] = [Math.floor(i / SIDES) / DISC_RINGS, (Math.floor(i / SIDES) + 1) / DISC_RINGS];
    return [at(a, near), at(b, far), at(a, far), at(a, near), at(b, near), at(b, far)];
  }).flat());
}

function softCone(): THREE.BufferGeometry {
  return fading(Array.from({ length: SIDES }, (_, i) => {
    const [tip, a, b] = [[0, 0, 0, 1], [...rimAt(i), 1, CONE.atFloor], [...rimAt(i + 1), 1, CONE.atFloor]] as const;
    return [tip, a, b, tip, b, a];
  }).flat());
}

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
  readonly #discs = new Sheets(softDisc(), this.#material, CANS.length + PUFFS);
  readonly #cones = new Sheets(softCone(), this.#material, CANS.length * CONE.shells.length);
  readonly #rays = new Sheets(new THREE.PlaneGeometry(1, 1), this.#material, RAYS);
  readonly #puffs: readonly { readonly x: number; readonly z: number; readonly y: number; readonly phase: number; readonly size: number }[];

  constructor(cellar: Cellar) {
    this.#cellar = cellar;
    this.#material.blending = THREE.AdditiveBlending;
    const random = seeded(1978);
    this.#puffs = Array.from({ length: PUFFS }, (_, i) => ({ x: (random() * 2 - 1) * (cellar.halfWidth - 1), z: SHOP.front - 1 + (cellar.back - SHOP.front + 2) * random(), y: 0.04 + (i / PUFFS) * 0.42, phase: random() * Math.PI * 2, size: 0.6 + random() * 0.6 }));
    this.root.position.set(cellar.x, cellar.y, cellar.z);
    this.root.rotation.y = cellar.rotY;
    this.root.visible = false;
    this.root.add(this.#discs.mesh, this.#cones.mesh, this.#rays.mesh);
  }

  shine(mood: Mood): void {
    this.root.visible = mood.dark > 0 || mood.ball > 0 || mood.fog > 0;
    if (!this.root.visible) return;
    const pools = poolsAt(this.#cellar, mood);
    this.#layDiscs(pools, mood);
    this.#layCones(pools, mood);
    this.#layRays(mood);
  }

  dispose(): void {
    for (const sheets of [this.#discs, this.#cones, this.#rays]) sheets.dispose();
    this.#material.dispose();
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

  #layCones(pools: readonly Pool[], { dark, fog }: Mood): void {
    if (dark === 0) return this.#cones.show(0);
    for (const [i, { x, z, color, strength }] of pools.entries()) {
      const from = canSpot(this.#cellar, CANS[i]!);
      for (const [shell, share] of CONE.shells.entries()) {
        const radius = CONE.spread * share;
        matrix.makeBasis(right.set(radius, 0, 0), up.set(0, 0, radius), ahead.set(x - from.x, -from.y, z - from.z)).setPosition(from.x, from.y, from.z);
        this.#cones.lay(i * CONE.shells.length + shell, matrix, tone.set(color), CONE.opacity * strength * (1 + fog * (CONE.inFog - 1)));
      }
    }
    this.#cones.show(CANS.length * CONE.shells.length);
  }

  #layRays({ dark, ball, ballAt, clock, eye }: Mood): void {
    if (ball === 0) return this.#rays.show(0);
    const { halfWidth, back } = this.#cellar;
    const middle = middleOf(this.#cellar);
    const [front, high] = [SHOP.front - middle, CEILING - ballAt];
    this.root.worldToLocal(seenFrom.copy(eye));
    let shown = 0;
    const turned = clock * RAY.turnsPerSecond * Math.PI * 2;
    for (let i = 0; i < RAYS; i += 1) {
      const lift = 1 - (2 * (i + 0.5)) / RAYS;
      const flat = Math.sqrt(1 - lift * lift);
      way.set(Math.cos(i * GOLDEN + turned) * flat, lift, Math.sin(i * GOLDEN + turned) * flat);
      const aside = halfWidth / Math.abs(way.x);
      const upright = (way.y > 0 ? high : ballAt) / Math.abs(way.y);
      const far = Math.min(aside, upright, (way.z > 0 ? front : middle - back) / Math.abs(way.z));
      const axis = far === aside ? 0 : far === upright ? 1 : 2;
      const facing = -Math.sign(way.getComponent(axis));
      at.set(0, ballAt, middle).addScaledVector(way, far);
      at.setComponent(axis, at.getComponent(axis) + facing * OFF_WALL);
      if ((seenFrom.getComponent(axis) - at.getComponent(axis)) * facing < 0) continue;
      ahead.set(0, 0, 0).setComponent(axis, facing);
      up.copy(way).setComponent(axis, 0).normalize();
      right.crossVectors(up, ahead);
      const size = RAY.size * (0.6 + far * 0.32);
      const slant = 1 / Math.max(0.35, Math.abs(way.getComponent(axis)));
      matrix.makeBasis(right.multiplyScalar(size), up.multiplyScalar(size * slant), ahead).setPosition(at);
      tone.set(PARTY_COLORS[i % PARTY_COLORS.length]!).lerp(WHITE, i % 3 === 0 ? 0.9 : 0.45);
      this.#rays.lay(shown++, matrix, tone, RAY.opacity * ball * (0.3 + 0.7 * dark));
    }
    this.#rays.show(shown);
  }
}
