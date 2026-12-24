import * as THREE from "three";
import { Sheets } from "../../sheets.ts";
import { SHOP } from "../shopPlan.ts";
import { type Cellar, HATCH } from "./cellarPlan.ts";
import { CEILING, middleOf } from "./leverPlan.ts";
import { PARTY_COLORS } from "./partyColors.ts";
import { softDisc } from "./softShapes.ts";

const GOLDEN = 2.399963;
const RAYS = 230;
const OFF_WALL = 0.014;
const TURNS_PER_SECOND = 0.055;
const SPOT = { atBall: 0.026, perMetre: 0.018, longest: 3.2, opacity: 0.95 } as const;
const PERSON = { radius: 0.2, from: 0.68, to: 1.62, longest: 1.3 } as const;
const WHITE = new THREE.Color(0xffffff);

export interface Landing {
  readonly at: THREE.Vector3;
  readonly facing: THREE.Vector3;
  far: number;
  longest: number;
}

const [way, across, along] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const matrix = new THREE.Matrix4();
const tone = new THREE.Color();

function landOnRoom({ halfWidth, back }: Cellar, from: THREE.Vector3, along: THREE.Vector3, { at, facing }: Landing): number {
  const toWall = halfWidth / Math.abs(along.x);
  const toLevel = (along.y > 0 ? CEILING - from.y : from.y) / Math.abs(along.y);
  const far = Math.min(toWall, toLevel, (along.z > 0 ? SHOP.front - from.z : from.z - back) / Math.abs(along.z));
  const axis = far === toWall ? 0 : far === toLevel ? 1 : 2;
  facing.set(0, 0, 0).setComponent(axis, -Math.sign(along.getComponent(axis)));
  at.copy(from).addScaledVector(along, far).addScaledVector(facing, OFF_WALL);
  return far;
}

function landOnPerson(person: THREE.Vector3, from: THREE.Vector3, along: THREE.Vector3): number {
  const [x, z] = [person.x - from.x, person.z - from.z];
  const flat = Math.hypot(along.x, along.z);
  const nearest = (x * along.x + z * along.z) / flat;
  const beside = PERSON.radius ** 2 - (x * x + z * z - nearest * nearest);
  if (nearest < 0 || beside < 0) return Infinity;
  const far = (nearest - Math.sqrt(beside)) / flat;
  const up = from.y + along.y * far - person.y;
  return up > PERSON.from && up < PERSON.to ? far : Infinity;
}

export function castRay(cellar: Cellar, from: THREE.Vector3, along: THREE.Vector3, people: readonly THREE.Vector3[], landing: Landing): void {
  landing.far = landOnRoom(cellar, from, along, landing);
  landing.longest = SPOT.longest;
  for (const person of people) {
    const far = landOnPerson(person, from, along);
    if (far >= landing.far) continue;
    landing.far = far;
    landing.longest = PERSON.longest;
    landing.at.copy(from).addScaledVector(along, far);
    landing.facing.set(landing.at.x - person.x, 0, landing.at.z - person.z).normalize();
  }
}

function isInHatch({ halfWidth }: Cellar, { at }: Landing): boolean {
  return at.x > halfWidth - OFF_WALL * 2 && at.y < HATCH.height && Math.abs(at.z - HATCH.out) < HATCH.width / 2;
}

export class MirrorSpots {
  readonly #cellar: Cellar;
  readonly #sheets: Sheets;
  readonly #ball = new THREE.Vector3();
  readonly #landing: Landing = { at: new THREE.Vector3(), facing: new THREE.Vector3(), far: 0, longest: 1 };

  constructor(cellar: Cellar, material: THREE.Material) {
    this.#cellar = cellar;
    this.#sheets = new Sheets(softDisc(12, 3), material, RAYS);
  }

  get mesh(): THREE.Object3D {
    return this.#sheets.mesh;
  }

  scatter(share: number, ballAt: number, clock: number, eye: THREE.Vector3, people: readonly THREE.Vector3[]): void {
    let shown = 0;
    const { at, facing } = this.#landing;
    this.#ball.set(0, ballAt, middleOf(this.#cellar));
    const turned = clock * TURNS_PER_SECOND * Math.PI * 2;
    for (let i = 0; i < (share > 0 ? RAYS : 0); i += 1) {
      const lift = 1 - (2 * (i + 0.5)) / RAYS;
      const flat = Math.sqrt(1 - lift * lift);
      way.set(Math.cos(i * GOLDEN + turned) * flat, lift, Math.sin(i * GOLDEN + turned) * flat);
      castRay(this.#cellar, this.#ball, way, people, this.#landing);
      if (across.copy(eye).sub(at).dot(facing) < 0 || isInHatch(this.#cellar, this.#landing)) continue;
      const head = -way.dot(facing);
      along.copy(way).addScaledVector(facing, head).normalize();
      across.crossVectors(facing, along);
      const size = SPOT.atBall + this.#landing.far * SPOT.perMetre;
      matrix.makeBasis(across.multiplyScalar(size), facing, along.multiplyScalar(size * Math.min(this.#landing.longest, 1 / head))).setPosition(at);
      tone.set(PARTY_COLORS[i % PARTY_COLORS.length]!).lerp(WHITE, i % 3 === 0 ? 0.9 : 0.45);
      this.#sheets.lay(shown++, matrix, tone, SPOT.opacity * share);
    }
    this.#sheets.show(shown);
  }

  dispose(): void {
    this.#sheets.dispose();
  }
}
