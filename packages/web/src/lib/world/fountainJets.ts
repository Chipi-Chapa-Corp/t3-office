import * as THREE from "three";
import { createInstancedParticleMaterial } from "../particlePool3d.ts";
import { Sheets } from "../sheets.ts";
import { composeMatrix, kitUniforms } from "./kitBatch.ts";
import type { Placement } from "./plan.ts";
import { seeded } from "./random.ts";

const TAU = Math.PI * 2;
const JETS = 10;
const GRAVITY = 9.8;
const SPOUT = { out: 1.14, up: 1.6 } as const;
const WATER = { out: 1.88, up: 0.45 } as const;
const RISE = 0.2;
const LIFT = Math.sqrt(2 * GRAVITY * RISE);
const FALL_SECONDS = LIFT / GRAVITY + Math.sqrt((2 * (SPOUT.up + RISE - WATER.up)) / GRAVITY);
const DRIFT = (WATER.out - SPOUT.out) / FALL_SECONDS;
const SEGMENTS = 13;
const STREAM = { half: 0.03, end: 0.55, tip: 6, breaksAt: 0.84, wavers: 0.06, waverSpeed: 3.3 } as const;
const PULSE = { speed: 26, depth: 0.32 } as const;
const SNAKE = { speed: 9, reach: 0.022 } as const;
const DROPS = { each: 2, from: 0.66, size: 0.014, length: 2.6 } as const;
const SPLASH = { each: 2, seconds: 0.3, lift: 1.35, spread: 0.6, size: 0.011, length: 1.6 } as const;
const TONE = 0xd3f1fd;
const OPACITY = 0.74;
const DARKEST = 0.42;
const SEEN_WITHIN = 95;
const CORNERS = JETS * (SEGMENTS + DROPS.each + SPLASH.each) * 6;

interface Fountain {
  readonly place: THREE.Matrix4;
  readonly toLocal: THREE.Matrix4;
  readonly corners: THREE.BufferAttribute;
  readonly sheet: Sheets;
}

const eyeAt = new THREE.Vector3();
const at = new THREE.Vector3();
const flow = new THREE.Vector3();
const across = new THREE.Vector3();
const shade = new THREE.Color();
const [left, right, wasLeft, wasRight] = Array.from({ length: 4 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

class Ribbon {
  readonly #corners: THREE.BufferAttribute;
  #next = 0;

  constructor(corners: THREE.BufferAttribute) {
    this.#corners = corners;
  }

  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3): void {
    for (const { x, y, z } of [a, b, c, a, c, d]) this.#corners.setXYZ(this.#next++, x, y, z);
  }

  drop(size: number, length: number): void {
    flow.normalize();
    this.quad(right.copy(at).addScaledVector(across, size), wasRight.copy(at).addScaledVector(flow, size), left.copy(at).addScaledVector(across, -size), wasLeft.copy(at).addScaledVector(flow, -size * length));
  }
}

function follow(turn: number, age: number, snake: number, eye: THREE.Vector3): void {
  const out = SPOUT.out + DRIFT * age + snake;
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  at.set(cos * out, SPOUT.up + LIFT * age - (GRAVITY / 2) * age ** 2, sin * out);
  flow.set(cos * DRIFT, LIFT - GRAVITY * age, sin * DRIFT);
  face(eye);
}

function face(eye: THREE.Vector3): void {
  across.copy(eye).sub(at).cross(flow).normalize().negate();
}

function pour(ribbon: Ribbon, jet: number, seconds: number, eye: THREE.Vector3): void {
  const turn = (jet / JETS) * TAU;
  const longest = FALL_SECONDS * (STREAM.breaksAt + STREAM.wavers * Math.sin(seconds * STREAM.waverSpeed + jet * 2.4));
  for (let i = 0; i <= SEGMENTS; i += 1) {
    const share = i / SEGMENTS;
    const age = share * longest;
    const leftSpoutAt = seconds - age;
    follow(turn, age, Math.sin(leftSpoutAt * SNAKE.speed + jet * 2) * SNAKE.reach * share, eye);
    const pulse = 1 + PULSE.depth * share * Math.sin(leftSpoutAt * PULSE.speed + jet * 1.7);
    const width = STREAM.half * THREE.MathUtils.lerp(1, STREAM.end, share) * Math.min(1, (1 - share) * STREAM.tip) * pulse;
    left.copy(at).addScaledVector(across, -width);
    right.copy(at).addScaledVector(across, width);
    if (i > 0) ribbon.quad(wasLeft, wasRight, right, left);
    wasLeft.copy(left);
    wasRight.copy(right);
  }
}

function breakUp(ribbon: Ribbon, jet: number, seconds: number, eye: THREE.Vector3): void {
  const turn = (jet / JETS) * TAU;
  const window = (1 - DROPS.from) * FALL_SECONDS;
  for (let i = 0; i < DROPS.each; i += 1) {
    const age = DROPS.from * FALL_SECONDS + THREE.MathUtils.euclideanModulo(seconds + (i / DROPS.each + jet * 0.37) * window, window);
    follow(turn, age, 0, eye);
    ribbon.drop(DROPS.size, DROPS.length);
  }
}

function splash(ribbon: Ribbon, jet: number, seconds: number, eye: THREE.Vector3): void {
  const turn = (jet / JETS) * TAU;
  for (let i = 0; i < SPLASH.each; i += 1) {
    const beat = seconds / SPLASH.seconds + jet * 0.41 + i / SPLASH.each;
    const random = seeded(Math.floor(beat) * 40 + jet * SPLASH.each + i + 1);
    const age = (beat % 1) * SPLASH.seconds;
    const heading = random() * TAU;
    const [side, ahead, lift] = [Math.cos(heading) * SPLASH.spread, Math.sin(heading) * SPLASH.spread, SPLASH.lift * (0.7 + random() * 0.3)];
    at.set(Math.cos(turn) * WATER.out + side * age, Math.max(WATER.up, WATER.up + lift * age - (GRAVITY / 2) * age ** 2), Math.sin(turn) * WATER.out + ahead * age);
    flow.set(side, lift - GRAVITY * age, ahead);
    face(eye);
    ribbon.drop(SPLASH.size, SPLASH.length);
  }
}

export class FountainJets {
  readonly root = new THREE.Group();
  readonly #material = createInstancedParticleMaterial(false);
  readonly #fountains: readonly Fountain[];

  constructor(placements: readonly Placement[]) {
    this.#fountains = placements.filter(({ asset }) => asset === "fountain").map((placement) => {
      const corners = new THREE.BufferAttribute(new Float32Array(CORNERS * 3), 3).setUsage(THREE.DynamicDrawUsage);
      const place = composeMatrix(placement, 1).clone();
      return { place, toLocal: place.clone().invert(), corners, sheet: new Sheets(new THREE.BufferGeometry().setAttribute("position", corners), this.#material, 1) };
    });
    for (const { sheet } of this.#fountains) this.root.add(sheet.mesh);
  }

  update(eye: THREE.Vector3, seconds: number): void {
    shade.set(TONE).multiplyScalar(THREE.MathUtils.lerp(1, DARKEST, kitUniforms.uNight.value));
    for (const { place, toLocal, corners, sheet } of this.#fountains) {
      sheet.mesh.visible = eyeAt.setFromMatrixPosition(place).distanceTo(eye) < SEEN_WITHIN;
      if (!sheet.mesh.visible) continue;
      eyeAt.copy(eye).applyMatrix4(toLocal);
      const ribbon = new Ribbon(corners);
      for (let jet = 0; jet < JETS; jet += 1) for (const part of [pour, breakUp, splash]) part(ribbon, jet, seconds, eyeAt);
      corners.needsUpdate = true;
      sheet.lay(0, place, shade, OPACITY);
      sheet.show(1);
    }
  }

  dispose(): void {
    for (const { sheet } of this.#fountains) sheet.dispose();
    this.#material.dispose();
  }
}
