import type { Collider } from "@t3-office/protocol";
import * as THREE from "three";
import { createInstancedParticleMaterial } from "../../particlePool3d.ts";
import { kitUniforms } from "../../world/kitBatch.ts";
import { seeded } from "../../world/random.ts";
import { nearbyColliders, shelfUnder } from "../flight.ts";
import type { PlacingWorld } from "../placing.ts";
import { Sheets } from "../../sheets.ts";

const PER_POP = { flakes: 120, curls: 12 } as const;
const MOST_POPS = 4;
const TONES = [0xf2603c, 0xf7c948, 0x3aa7a0, 0xf07fa5, 0x6d8fe0, 0x9ccc3c, 0xfff1d6] as const;
const GRAVITY = 6.2;
const DRAG = { flakes: 4.6, curls: 3.6 } as const;
const PACE = { least: 7, more: 13 } as const;
const SPREAD = 0.55;
const REACH = 7;
const LIES_FOR = 45;
const SHRINKS_IN = 1.5;
const ABOVE_GROUND = 0.016;
const DARKEST = 0.38;
const STEP = 1 / 30;
const UP = new THREE.Vector3(0, 1, 0);

const SORTS = ["flakes", "curls"] as const;
type Sort = (typeof SORTS)[number];

interface Piece {
  readonly sort: Sort;
  readonly at: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  readonly turn: THREE.Quaternion;
  readonly axis: THREE.Vector3;
  readonly spin: number;
  readonly phase: number;
  readonly size: THREE.Vector3;
  readonly tone: THREE.Color;
  readonly near: readonly Collider[];
  readonly bornAt: number;
  landedAt: number;
}

export interface Pop {
  readonly seed: number;
  readonly mouth: THREE.Vector3;
  readonly ahead: THREE.Vector3;
  readonly world: PlacingWorld;
}

const spun = new THREE.Quaternion();
const matrix = new THREE.Matrix4();
const facing = new THREE.Vector3();
const shade = new THREE.Color();
const size = new THREE.Vector3();

function twoFaced(rows: readonly (readonly [THREE.Vector3, THREE.Vector3])[]): THREE.BufferGeometry {
  const corners: number[] = [];
  for (let i = 1; i < rows.length; i += 1) {
    const [[a, b], [c, d]] = [rows[i - 1]!, rows[i]!];
    for (const corner of [a, b, c, b, d, c, a, c, b, b, c, d]) corners.push(corner.x, corner.y, corner.z);
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
}

const flake = () => twoFaced([[new THREE.Vector3(-1, 0, -0.6), new THREE.Vector3(1, 0, -0.6)], [new THREE.Vector3(-1, 0, 0.6), new THREE.Vector3(1, 0, 0.6)]]);
const curl = () =>
  twoFaced(
    Array.from({ length: 25 }, (_, i) => {
      const [angle, along] = [i * 0.72, i / 12 - 1];
      const [y, z] = [Math.cos(angle) * 0.13 + 0.13, Math.sin(angle) * 0.13];
      return [new THREE.Vector3(along - 0.035, y, z), new THREE.Vector3(along + 0.035, y, z)] as const;
    }),
  );

export class Confetti {
  readonly root = new THREE.Group();
  readonly #material = createInstancedParticleMaterial(false);
  readonly #sheets: Readonly<Record<Sort, Sheets>> = {
    flakes: new Sheets(flake(), this.#material, PER_POP.flakes * MOST_POPS),
    curls: new Sheets(curl(), this.#material, PER_POP.curls * MOST_POPS),
  };
  #pieces: readonly Piece[] = [];
  #isStill = true;
  #light = -1;

  constructor() {
    this.root.visible = false;
    this.root.add(this.#sheets.flakes.mesh, this.#sheets.curls.mesh);
  }

  get pieces(): readonly Pick<Piece, "at" | "landedAt">[] {
    return this.#pieces;
  }

  pop({ seed, mouth, ahead, world }: Pop, now: number): void {
    const random = seeded(seed);
    const near = nearbyColliders(world, mouth, REACH);
    this.#pieces = SORTS.flatMap((sort) => {
      const popped = Array.from({ length: PER_POP[sort] }, (): Piece => {
        const push = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(SPREAD * 2).add(ahead).normalize();
        const width = 0.02 + random() * 0.018;
        return {
          sort, near,
          at: mouth.clone(),
          velocity: push.multiplyScalar(PACE.least + random() ** 1.5 * PACE.more),
          turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(random() * 6, random() * 6, random() * 6)),
          axis: new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(),
          spin: 5 + random() * 11,
          phase: random() * 6,
          size: sort === "curls" ? new THREE.Vector3().setScalar(0.09 + random() * 0.07) : new THREE.Vector3(width, 1, width * (0.8 + random() * 0.8)),
          tone: new THREE.Color(TONES[Math.floor(random() * TONES.length)]!),
          bornAt: now,
          landedAt: Infinity,
        };
      });
      return [...this.#pieces.filter((piece) => piece.sort === sort), ...popped].slice(-PER_POP[sort] * MOST_POPS);
    });
    this.#isStill = false;
  }

  update(now: number, dt: number, world: PlacingWorld): void {
    if (this.#pieces.length === 0) return;
    const light = THREE.MathUtils.lerp(1, DARKEST, kitUniforms.uNight.value);
    const isFading = this.#pieces.some(({ landedAt }) => now > landedAt + LIES_FOR);
    if (this.#isStill && !isFading && light === this.#light) return;
    this.#light = light;
    this.#pieces = this.#pieces.filter(({ landedAt }) => now < landedAt + LIES_FOR + SHRINKS_IN);
    this.#isStill = true;
    for (const piece of this.#pieces) {
      if (piece.landedAt < Infinity) continue;
      this.#isStill = false;
      for (let left = dt; left > 0; left -= STEP) this.#fall(piece, Math.min(left, STEP), now, world);
    }
    this.#draw(now, light);
  }

  dispose(): void {
    for (const sheets of Object.values(this.#sheets)) sheets.dispose();
    this.#material.dispose();
  }

  #fall(piece: Piece, dt: number, now: number, world: PlacingWorld): void {
    const { at, velocity, turn, axis, spin, phase, sort, near, bornAt } = piece;
    const age = now - bornAt;
    velocity.multiplyScalar(Math.exp(-DRAG[sort] * dt));
    velocity.y -= GRAVITY * dt;
    velocity.x += Math.sin(age * 3.1 + phase) * 1.6 * dt;
    velocity.z += Math.cos(age * 2.7 + phase * 2) * 1.6 * dt;
    const [x, z] = [at.x + velocity.x * dt, at.z + velocity.z * dt];
    if (shelfUnder(near, x, z, Infinity) > at.y) [velocity.x, velocity.z] = [0, 0];
    else [at.x, at.z] = [x, z];
    at.y += velocity.y * dt;
    turn.premultiply(spun.setFromAxisAngle(axis, spin * dt));
    const floor = Math.max(world.groundAt(at.x, at.z, at.y), shelfUnder(near, at.x, at.z, at.y + 0.1)) + ABOVE_GROUND + phase * 0.001;
    if (at.y > floor) return;
    at.y = floor;
    turn.setFromAxisAngle(UP, phase * 5);
    piece.landedAt = now + phase * 0.6;
  }

  #draw(now: number, light: number): void {
    const shown = { flakes: 0, curls: 0 };
    for (const { sort, at, turn, size: own, tone, landedAt } of this.#pieces) {
      const left = Math.min(1, 1 - (now - landedAt - LIES_FOR) / SHRINKS_IN);
      matrix.makeRotationFromQuaternion(turn).scale(size.copy(own).multiplyScalar(left)).setPosition(at);
      const lit = 0.68 + 0.32 * Math.abs(facing.set(0, 1, 0).applyQuaternion(turn).y);
      this.#sheets[sort].lay(shown[sort], matrix, shade.copy(tone).multiplyScalar(lit * light), 1);
      shown[sort] += 1;
    }
    for (const sort of SORTS) this.#sheets[sort].show(shown[sort]);
    this.root.visible = this.#pieces.length > 0;
  }
}
