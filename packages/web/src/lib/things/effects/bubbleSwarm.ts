import { type Collider, distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { createInstancedParticleMaterial } from "../../particlePool3d.ts";
import { kitUniforms } from "../../world/kitBatch.ts";
import { seeded } from "../../world/random.ts";

const MOST = 160;
const PER_BREATH = 20;
const BREATH_SECONDS = 0.75;
const SLOWS_IN = 0.55;
const WIND = { x: -0.2, z: 0.09 } as const;
const LIFT = 0.13;
const TOUCH = 0.34;
const LOOK_AHEAD = 0.05;
const TALLEST = 1.85;

interface Bubble {
  readonly from: THREE.Vector3;
  readonly push: THREE.Vector3;
  readonly radius: number;
  readonly phase: number;
  readonly bornAt: number;
  readonly popsAt: number;
}

export interface Breath {
  readonly seed: number;
  readonly mouth: THREE.Vector3;
  readonly ahead: THREE.Vector3;
  readonly colliders: readonly Collider[];
}

const spot = new THREE.Vector3();
const instance = new THREE.Matrix4();
const spun = new THREE.Matrix4();
const size = new THREE.Vector3();
const paint = new THREE.Color();

const RAINBOW = [0xffb8dc, 0xffe0a8, 0xe4f7b0, 0xa8f3d8, 0xa8deff, 0xd4bfff] as const;
const ARC = Math.PI / 3;
const FILM = { color: 0xeaf6ff, opacity: 0.13 } as const;
const RIM_OPACITY = 0.7;
const GLINTS = [{ turn: 1.75, size: 0.8, opacity: 0.95 }, { turn: 5, size: 0.72, opacity: 0.5 }] as const;
const ARCS = RAINBOW.length + GLINTS.length;
const SWIRLS = 6;
const SWIRL_SPEED = 0.8;
const DARKEST = 0.4;

class Sheets {
  readonly mesh: THREE.InstancedMesh;
  readonly #opacity: THREE.InstancedBufferAttribute;

  constructor(shape: THREE.BufferGeometry, material: THREE.Material, most: number) {
    this.#opacity = new THREE.InstancedBufferAttribute(new Float32Array(most), 1);
    this.mesh = new THREE.InstancedMesh(shape.setAttribute("aOpacity", this.#opacity), material, most);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  lay(i: number, matrix: THREE.Matrix4, color: THREE.Color, opacity: number): void {
    this.mesh.setMatrixAt(i, matrix);
    this.mesh.setColorAt(i, color);
    this.#opacity.setX(i, opacity);
  }

  show(count: number): void {
    this.mesh.count = count;
    for (const buffer of [this.mesh.instanceMatrix, this.mesh.instanceColor!, this.#opacity]) buffer.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

function isBlocked(at: THREE.Vector3, colliders: readonly Collider[]): boolean {
  return colliders.some((collider) => at.y < collider.top && distanceToCollider(collider, at.x / WORLD_SCALE, at.z / WORLD_SCALE) <= 0);
}

function driftOf({ from, push, phase, bornAt }: Omit<Bubble, "popsAt">, now: number, target: THREE.Vector3): THREE.Vector3 {
  const age = now - bornAt;
  const carried = SLOWS_IN * (1 - Math.exp(-age / SLOWS_IN));
  return target.set(
    from.x + push.x * carried + WIND.x * age + Math.sin(age * 1.7 + phase * 9) * 0.05,
    from.y + push.y * carried + LIFT * age + Math.sin(age * 2.3 + phase * 17) * 0.04,
    from.z + push.z * carried + WIND.z * age + Math.cos(age * 1.3 + phase * 11) * 0.05,
  );
}

export class BubbleSwarm {
  readonly root = new THREE.Group();
  readonly films: Sheets;
  readonly #arcs: Sheets;
  readonly #material = createInstancedParticleMaterial(false);
  readonly #onPop: (at: THREE.Vector3) => void;
  #bubbles: readonly Bubble[] = [];

  constructor(onPop: (at: THREE.Vector3) => void) {
    this.#onPop = onPop;
    this.films = new Sheets(new THREE.CircleGeometry(1, 20), this.#material, MOST);
    this.#arcs = new Sheets(new THREE.RingGeometry(0.9, 1, 5, 1, 0, ARC), this.#material, MOST * ARCS);
    this.root.visible = false;
    this.root.add(this.films.mesh, this.#arcs.mesh);
  }

  blow({ seed, mouth, ahead, colliders }: Breath, now: number): void {
    const random = seeded(seed);
    const near = colliders.filter(({ x, y }) => Math.hypot(x * WORLD_SCALE - mouth.x, y * WORLD_SCALE - mouth.z) < 8);
    const blown = Array.from({ length: PER_BREATH }, (_, i): Bubble => {
      const pace = 1.1 + random() * 1.5;
      const push = ahead.clone().multiplyScalar(pace).add(spot.set(random() - 0.5, random() * 0.6 - 0.1, random() - 0.5).multiplyScalar(0.7));
      const bubble = { from: mouth.clone(), push, radius: 0.032 + random() ** 2 * 0.088, phase: random(), bornAt: now + (i / PER_BREATH) * BREATH_SECONDS };
      const longest = bubble.bornAt + 4 + random() * 5;
      let popsAt = bubble.bornAt;
      while (popsAt < longest && !isBlocked(driftOf(bubble, popsAt + LOOK_AHEAD, spot), near)) popsAt += LOOK_AHEAD;
      return { ...bubble, popsAt };
    });
    this.#bubbles = [...this.#bubbles, ...blown].slice(-MOST);
  }

  update(now: number, people: Iterable<THREE.Vector3>, facing: THREE.Quaternion): void {
    if (this.#bubbles.length === 0) {
      this.root.visible = false;
      return;
    }
    const crowd = [...people];
    const light = THREE.MathUtils.lerp(1, DARKEST, kitUniforms.uNight.value);
    let shown = 0;
    this.#bubbles = this.#bubbles.filter((bubble) => {
      if (now < bubble.bornAt) return true;
      driftOf(bubble, now, spot);
      const isTouched = now - bubble.bornAt > SLOWS_IN && crowd.some(({ x, y, z }) => Math.hypot(spot.x - x, spot.z - z) < TOUCH && spot.y < y + TALLEST);
      if (now > bubble.popsAt || isTouched) {
        this.#onPop(spot);
        return false;
      }
      this.#draw(shown, bubble, now - bubble.bornAt, facing, light);
      shown += 1;
      return true;
    });
    this.films.show(shown);
    this.#arcs.show(shown * ARCS);
    this.root.visible = shown > 0;
  }

  dispose(): void {
    this.films.dispose();
    this.#arcs.dispose();
    this.#material.dispose();
  }

  #draw(i: number, { radius, phase }: Bubble, age: number, facing: THREE.Quaternion, light: number): void {
    const grown = radius * Math.min(1, age / 0.12);
    instance.makeRotationFromQuaternion(facing).scale(size.setScalar(grown)).setPosition(spot);
    this.films.lay(i, instance, paint.set(FILM.color).multiplyScalar(light), FILM.opacity);
    const turnedBy = (turn: number, share: number) => spun.makeRotationZ(turn).scale(size.setScalar(share)).premultiply(instance);
    RAINBOW.forEach((color, arc) => this.#arcs.lay(i * ARCS + arc, turnedBy(phase * SWIRLS + age * SWIRL_SPEED + arc * ARC, 1), paint.set(color).multiplyScalar(light), RIM_OPACITY));
    GLINTS.forEach(({ turn, size: share, opacity }, glint) => this.#arcs.lay(i * ARCS + RAINBOW.length + glint, turnedBy(turn, share), paint.setScalar(light), opacity));
  }
}
