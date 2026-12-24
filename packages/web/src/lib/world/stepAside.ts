import * as THREE from "three";
import { CLOSE_UP } from "./cutaway.ts";
import { type KitBatch, UNCUT } from "./kitBatch.ts";
import { KIT_UNIT, LEVEL_SUFFIXES } from "./kitFormat.ts";
import type { Kit } from "./kitMesh.ts";
import { type Placement, SHRUBS, type Stance, toWorldSpot } from "./plan.ts";
import { SOFT_PROPS } from "./solids.ts";

const WIDE_FROM: ReadonlyMap<string, number> = new Map([["lamp", 0.78], ["parasol", 0.72], ["bird_house", 0.78], ["light_pole", 0.78], ["lantern", 0.6]]);
const STAYS_PUT: ReadonlySet<string> = new Set(["cafe_set", "bench", "deck_chair", "log_seat", "picnic_table", "bollard", "traffic_light"]);
const HAS_LOOSE_PARTS: ReadonlySet<string> = new Set(["hoop", "balloon_basket", "valheim_portal"]);
const POTTED = "topiary";
const UNPAINTED = 0xffffff;
const WIDEST = 2.5;
const LOW = 0.5;
const POLE = [0.06, 0.06] as const;
const PERSON = { height: 1.75, halfWidth: 0.3 } as const;
const MARGIN = 0.3;
const LINGER = 0.4;
const CLOSEST = 0.15;
const SECONDS = 0.16;
const RESTING = 0.2;

type Pair = readonly [number, number];

export class Bystander {
  readonly #stance: Stance;
  readonly #half: Pair;
  readonly #height: number;
  readonly #wideFrom: number;
  #sinceHiding = Infinity;
  #size = 1;

  constructor(stance: Stance, half: Pair, height: number, wideFrom = 0) {
    this.#stance = stance;
    this.#half = half;
    this.#height = height;
    this.#wideFrom = wideFrom * height;
  }

  get size(): number {
    return this.#size * this.#size * (3 - 2 * this.#size);
  }

  get #isAside(): boolean {
    return this.#sinceHiding < LINGER;
  }

  carries({ x, y, z }: Stance): boolean {
    const [across, out] = this.#turn(x - this.#stance.x, z - this.#stance.z);
    return y > this.#stance.y + RESTING && Math.hypot(across / this.#half[0], out / this.#half[1]) < 1;
  }

  react(eye: THREE.Vector3, focus: THREE.Vector3, dt: number): boolean {
    const isHiding = eye.distanceTo(focus) >= CLOSE_UP && this.#isHiding(eye, focus, this.#isAside ? MARGIN : 0);
    this.#sinceHiding = isHiding ? 0 : this.#sinceHiding + dt;
    const before = this.#size;
    this.#size = THREE.MathUtils.clamp(before + ((this.#isAside ? -1 : 1) * dt) / SECONDS, 0, 1);
    return this.#size !== before;
  }

  #turn(dx: number, dz: number): Pair {
    const [cos, sin] = [Math.cos(this.#stance.rotY), Math.sin(this.#stance.rotY)];
    return [dx * cos - dz * sin, dx * sin + dz * cos];
  }

  #isHiding(eye: THREE.Vector3, focus: THREE.Vector3, margin: number): boolean {
    const reach = Math.hypot(focus.x - eye.x, focus.z - eye.z);
    const from = this.#turn(eye.x - this.#stance.x, eye.z - this.#stance.z);
    const sight = this.#turn(focus.x - eye.x, focus.z - eye.z);
    const covers = (half: Pair, bottom: number) => {
      const [wide, deep] = [half[0] + PERSON.halfWidth + margin, half[1] + PERSON.halfWidth + margin];
      const [ex, ez, dx, dz] = [from[0] / wide, from[1] / deep, sight[0] / wide, sight[1] / deep];
      const [a, b] = [dx * dx + dz * dz, ex * dx + ez * dz];
      const inside = b * b - a * (ex * ex + ez * ez - 1);
      if (inside < 0 || b > 0) return false;
      const share = Math.max(0, (-b - Math.sqrt(inside)) / a);
      if (share * reach > reach - CLOSEST) return false;
      const surface = Math.min(1, share + PERSON.halfWidth / reach);
      const feet = THREE.MathUtils.lerp(eye.y, focus.y, surface) - this.#stance.y;
      return feet < this.#height + margin && feet + PERSON.height * surface > bottom - margin;
    };
    return covers(this.#half, this.#wideFrom) || (this.#wideFrom > 0 && covers(POLE, 0));
  }
}

interface Party {
  readonly bystander: Bystander;
  readonly members: { readonly index: number; readonly placement: Placement }[];
}

export class Bystanders {
  readonly #street: KitBatch;
  readonly #parties: Party[] = [];

  constructor(kit: Kit, street: KitBatch, props: readonly Placement[], things: readonly Placement[]) {
    this.#street = street;
    props.forEach((placement, index) => this.#place(kit, placement, index));
    things.forEach((placement, i) => {
      const party = this.#parties.find(({ bystander }) => bystander.carries(placement));
      if (!party) return;
      party.members.push({ index: props.length + i, placement });
      this.#leaveWhole(props.length + i, placement);
    });
  }

  react(eye: THREE.Vector3, focus: THREE.Vector3, dt: number): void {
    for (const { bystander, members } of this.#parties) {
      if (!bystander.react(eye, focus, dt)) continue;
      for (const { index, placement } of members) this.#street.move(index, placement, bystander.size);
    }
  }

  #place(kit: Kit, placement: Placement, index: number): void {
    const { asset, y, rotY, scale } = placement;
    const isPlant = SOFT_PROPS.has(asset) || SHRUBS.has(asset) || kit.idOf(asset + LEVEL_SUFFIXES[0]) !== undefined;
    if (HAS_LOOSE_PARTS.has(asset) || (isPlant && asset !== POTTED)) return;
    const { min, max } = kit.ranges[kit.idOf(asset)!]!.boundingBox;
    const [wide, high, deep] = (typeof scale === "number" ? [scale, scale, scale] : scale).map((factor) => factor * KIT_UNIT) as [number, number, number];
    const half = [((max.x - min.x) * wide) / 2, ((max.z - min.z) * deep) / 2] as const;
    const wideFrom = WIDE_FROM.get(asset);
    if (wideFrom === undefined && Math.max(...half) * 2 > WIDEST) return;
    if (!isPlant) this.#leaveWhole(index, placement);
    if (STAYS_PUT.has(asset) || max.y * high < LOW) return;
    const middle = wideFrom === undefined ? toWorldSpot(placement, ((min.x + max.x) * wide) / 2, ((min.z + max.z) * deep) / 2) : placement;
    this.#parties.push({ bystander: new Bystander({ x: middle.x, y, z: middle.z, rotY }, half, max.y * high, wideFrom), members: [{ index, placement }] });
  }

  #leaveWhole(index: number, { tint = UNPAINTED }: Placement): void {
    this.#street.signal(index, tint, UNCUT);
  }
}
