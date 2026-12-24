import { type Collider, distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { PlacingWorld } from "../things/placing.ts";
import { seeded } from "../world/random.ts";

export const CRUMBS_PER_TOSS = 7;
export const MOST_CRUMBS = CRUMBS_PER_TOSS * 6;
const CRUMB = { flies: 0.5, lies: 90, rises: 0.35, nearest: 0.7, more: 1.5, spread: 0.55 } as const;
const HEARS_WITHIN = 130;
const WALKS_WITHIN = 5;
const PACE = { stroll: 0.42, hurry: 1.5 } as const;
const PECK_SECONDS = 0.42;
const AT_CRUMB = 0.19;
const WINGS = { metresPerSecond: 8.5, takeOff: 0.55, highest: 7, perMetre: 0.16, least: 0.5 } as const;
const SCARED = { atOnce: 0.42, ofRunner: 1.7, runs: 3, walks: 0.7, minds: 1.05 } as const;
const TELEPORT = 3;
const HOMESICK = 0.12;
const ELBOW_ROOM = 0.29;
const SHOVES = 7;
const RIVAL_COSTS = 0.6;
const BODY = 0.16;
const LOW = 0.12;

interface Home {
  readonly at: THREE.Vector3;
  readonly nearest: number;
  readonly furthest: number;
}

interface Flight {
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  readonly seconds: number;
  readonly height: number;
}

type Mood =
  | { readonly type: "stand" }
  | { readonly type: "peck"; readonly crumb: Crumb | null }
  | { readonly type: "walk"; readonly to: THREE.Vector3; readonly pace: number }
  | ({ readonly type: "fly" } & Flight);

export interface Pigeon {
  readonly at: THREE.Vector3;
  yaw: number;
  mood: Mood;
  spent: number;
  lasts: number;
  walked: number;
  readonly nerve: number;
}

export interface Crumb {
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  readonly bornAt: number;
}

export interface FlockEvents {
  readonly flutter: (at: THREE.Vector3) => void;
  readonly peck: (at: THREE.Vector3) => void;
}

const flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
const turnTo = (from: number, to: number, share: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * share;

export function crumbAt({ from, to, bornAt }: Crumb, now: number, target: THREE.Vector3): THREE.Vector3 {
  const share = Math.min(1, (now - bornAt) / CRUMB.flies);
  target.lerpVectors(from, to, share);
  target.y += Math.sin(share * Math.PI) * CRUMB.rises;
  return target;
}

export class Flock {
  readonly pigeons: readonly Pigeon[];
  readonly #home: Home;
  readonly #events: FlockEvents;
  readonly #random: () => number;
  readonly #lastSeen = new Map<string, THREE.Vector3>();
  #crumbs: readonly Crumb[] = [];
  #now = 0;

  constructor(count: number, home: Home, world: PlacingWorld, events: FlockEvents, seed = 77) {
    this.#home = home;
    this.#events = events;
    this.#random = seeded(seed);
    const around = this.#blocks(world, [home.at]);
    this.pigeons = Array.from({ length: count }, (): Pigeon => {
      const at = this.#freeSpot(home.at, home.nearest, home.furthest, around, world) ?? home.at.clone();
      return { at, yaw: this.#random() * 6, mood: { type: "stand" }, spent: 0, lasts: this.#random() * 3, walked: 0, nerve: 0.8 + this.#random() * 0.5 };
    });
  }

  get crumbs(): readonly Crumb[] {
    return this.#crumbs;
  }

  get now(): number {
    return this.#now;
  }

  scatter(seed: number, hand: THREE.Vector3, yaw: number, world: PlacingWorld): void {
    const random = seeded(seed);
    const blocks = this.#blocks(world, [hand]);
    const tossed = Array.from({ length: CRUMBS_PER_TOSS }, (): Crumb => {
      const [turn, away] = [yaw + (random() - 0.5) * 2 * CRUMB.spread, CRUMB.nearest + random() * CRUMB.more];
      const to = new THREE.Vector3(hand.x + Math.sin(turn) * away, 0, hand.z + Math.cos(turn) * away);
      return { from: hand.clone(), to: to.setY(world.groundAt(to.x, to.z)), bornAt: this.#now + random() * 0.12 };
    }).filter(({ to }) => this.#isFree(to.x, to.z, blocks, world));
    this.#crumbs = [...this.#crumbs, ...tossed].slice(-MOST_CRUMBS);
  }

  update(dt: number, people: Iterable<readonly [id: string, at: THREE.Vector3]>, world: PlacingWorld): void {
    this.#now += dt;
    this.#crumbs = this.#crumbs.filter(({ bornAt }) => this.#now - bornAt < CRUMB.lies);
    const crowd = [...people].map(([id, at]) => {
      const before = this.#lastSeen.get(id) ?? at.clone();
      const step = flat(before, at);
      this.#lastSeen.set(id, before.copy(at));
      return { at, speed: step > TELEPORT ? 0 : step / Math.max(dt, 1e-3) };
    });
    let blocks: readonly Collider[] | null = null;
    const around = () => (blocks ??= this.#blocks(world, [this.#home.at, ...this.#crumbs.slice(-1).map(({ to }) => to)]));
    for (const pigeon of this.pigeons) {
      pigeon.spent += dt;
      if (pigeon.mood.type === "fly") {
        this.#fly(pigeon, pigeon.mood, dt);
        continue;
      }
      const threat = crowd.find(({ at, speed }) => {
        const gap = flat(at, pigeon.at) * pigeon.nerve;
        return Math.abs(at.y - pigeon.at.y) < 1.5 && (gap < SCARED.atOnce || (speed > SCARED.runs && gap < SCARED.ofRunner));
      });
      if (threat) {
        this.#flee(pigeon, threat.at, around(), world);
        continue;
      }
      const passer = crowd.find(({ at, speed }) => speed > SCARED.walks && flat(at, pigeon.at) < SCARED.minds);
      if (passer && pigeon.mood.type !== "walk") {
        const away = pigeon.at.clone().sub(passer.at).setY(0).normalize().multiplyScalar(1.4).add(pigeon.at);
        this.#walkTo(pigeon, away, PACE.hurry, around(), world);
      }
      if (pigeon.mood.type === "walk") this.#walk(pigeon, pigeon.mood, dt, world);
      this.#makeRoom(pigeon, dt);
      if (pigeon.spent >= pigeon.lasts) this.#decide(pigeon, around(), world);
    }
  }

  #blocks({ colliders }: PlacingWorld, spots: readonly THREE.Vector3[]): readonly Collider[] {
    return colliders.filter((collider) => spots.some(({ x, z }) => Math.hypot(collider.x - x / WORLD_SCALE, collider.y - z / WORLD_SCALE) * WORLD_SCALE < 26));
  }

  #isFree(x: number, z: number, blocks: readonly Collider[], world: PlacingWorld): boolean {
    const ground = world.groundAt(x, z);
    return blocks.every((collider) => collider.top < ground + LOW || distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE > BODY);
  }

  #freeSpot(centre: THREE.Vector3, nearest: number, furthest: number, blocks: readonly Collider[], world: PlacingWorld): THREE.Vector3 | null {
    for (let i = 0; i < 12; i += 1) {
      const [turn, away] = [this.#random() * Math.PI * 2, nearest + this.#random() * (furthest - nearest)];
      const [x, z] = [centre.x + Math.sin(turn) * away, centre.z + Math.cos(turn) * away];
      if (this.#isFree(x, z, blocks, world)) return new THREE.Vector3(x, world.groundAt(x, z), z);
    }
    return null;
  }

  #enter(pigeon: Pigeon, mood: Mood, lasts: number): void {
    pigeon.mood = mood;
    pigeon.spent = 0;
    pigeon.lasts = lasts;
  }

  #takeOff(pigeon: Pigeon, to: THREE.Vector3): void {
    const distance = flat(pigeon.at, to);
    const seconds = WINGS.takeOff + distance / WINGS.metresPerSecond;
    this.#enter(pigeon, { type: "fly", from: pigeon.at.clone(), to, seconds, height: Math.min(WINGS.highest, WINGS.least + distance * WINGS.perMetre) * pigeon.nerve }, seconds);
    this.#events.flutter(pigeon.at);
  }

  #flee(pigeon: Pigeon, from: THREE.Vector3, blocks: readonly Collider[], world: PlacingWorld): void {
    const away = pigeon.at.clone().sub(from).setY(0).normalize().multiplyScalar(5 + this.#random() * 3).add(pigeon.at);
    this.#takeOff(pigeon, this.#freeSpot(away, 0, 2.5, blocks, world) ?? this.#home.at.clone().setY(world.groundAt(this.#home.at.x, this.#home.at.z)));
  }

  #walkTo(pigeon: Pigeon, to: THREE.Vector3, pace: number, blocks: readonly Collider[], world: PlacingWorld): boolean {
    const steps = Math.ceil(flat(pigeon.at, to) / 0.2);
    for (let i = 1; i <= steps; i += 1) if (!this.#isFree(THREE.MathUtils.lerp(pigeon.at.x, to.x, i / steps), THREE.MathUtils.lerp(pigeon.at.z, to.z, i / steps), blocks, world)) return false;
    this.#enter(pigeon, { type: "walk", to, pace }, flat(pigeon.at, to) / pace);
    return true;
  }

  #decide(pigeon: Pigeon, blocks: readonly Collider[], world: PlacingWorld): void {
    if (pigeon.mood.type === "peck" && pigeon.mood.crumb) {
      const { crumb } = pigeon.mood;
      this.#crumbs = this.#crumbs.filter((other) => other !== crumb);
    }
    const crumb = this.#findCrumb(pigeon);
    if (crumb) return this.#goFor(pigeon, crumb, blocks, world);
    const { at, nearest, furthest } = this.#home;
    const isAstray = flat(pigeon.at, at) > furthest;
    if (isAstray && this.#random() < HOMESICK) return this.#takeOff(pigeon, this.#freeSpot(at, nearest, furthest, blocks, world) ?? at.clone());
    const chance = this.#random();
    if (chance < 0.35) return this.#enter(pigeon, { type: "peck", crumb: null }, PECK_SECONDS * (1 + Math.floor(this.#random() * 3)));
    if (chance < 0.72) {
      const to = this.#freeSpot(pigeon.at, 0.4, 2.2, blocks, world);
      if (to && (isAstray || flat(to, at) < furthest) && this.#walkTo(pigeon, to, PACE.stroll, blocks, world)) return;
    }
    this.#enter(pigeon, { type: "stand" }, 0.4 + this.#random() * 2.4);
  }

  #findCrumb(pigeon: Pigeon): Crumb | null {
    const wanted = new Set(this.pigeons.flatMap(({ mood }) => (mood.type === "peck" && mood.crumb ? [mood.crumb] : [])));
    let best: Crumb | null = null;
    let least = HEARS_WITHIN;
    for (const crumb of this.#crumbs) {
      if (this.#now - crumb.bornAt < CRUMB.flies || wanted.has(crumb)) continue;
      const rivals = this.pigeons.filter((other) => other !== pigeon && flat(other.at, crumb.to) < flat(pigeon.at, crumb.to)).length;
      const cost = flat(pigeon.at, crumb.to) + rivals * RIVAL_COSTS;
      if (cost < least) [best, least] = [crumb, cost];
    }
    return best;
  }

  #goFor(pigeon: Pigeon, crumb: Crumb, blocks: readonly Collider[], world: PlacingWorld): void {
    const distance = flat(pigeon.at, crumb.to);
    if (distance <= AT_CRUMB + 0.03) {
      pigeon.yaw = Math.atan2(crumb.to.x - pigeon.at.x, crumb.to.z - pigeon.at.z);
      this.#events.peck(pigeon.at);
      return this.#enter(pigeon, { type: "peck", crumb }, PECK_SECONDS * 2);
    }
    const beside = pigeon.at.clone().sub(crumb.to).setY(0).normalize().multiplyScalar(AT_CRUMB).add(crumb.to);
    const near = Math.min(distance - AT_CRUMB, 0.8) / (distance - AT_CRUMB);
    if (distance < WALKS_WITHIN && this.#walkTo(pigeon, pigeon.at.clone().lerp(beside, near), PACE.hurry, blocks, world)) return;
    const spot = this.#freeSpot(crumb.to, 0.5, 1.7, blocks, world);
    if (spot) this.#takeOff(pigeon, spot);
    else this.#enter(pigeon, { type: "stand" }, 0.5 + this.#random());
  }

  #walk(pigeon: Pigeon, { to, pace }: Extract<Mood, { type: "walk" }>, dt: number, { groundAt }: PlacingWorld): void {
    const { at } = pigeon;
    const left = flat(at, to);
    if (left < 0.01) return;
    const step = Math.min(left, pace * dt);
    pigeon.yaw = turnTo(pigeon.yaw, Math.atan2(to.x - at.x, to.z - at.z), 1 - Math.exp(-dt * 12));
    at.x += ((to.x - at.x) / left) * step;
    at.z += ((to.z - at.z) / left) * step;
    at.y = groundAt(at.x, at.z);
    pigeon.walked += step;
  }

  #makeRoom(pigeon: Pigeon, dt: number): void {
    const { at } = pigeon;
    for (const other of this.pigeons) {
      const gap = flat(other.at, at);
      if (other === pigeon || other.mood.type === "fly" || gap >= ELBOW_ROOM || gap === 0) continue;
      const shove = ((ELBOW_ROOM - gap) / gap) * (1 - Math.exp(-dt * SHOVES));
      at.x += (at.x - other.at.x) * shove;
      at.z += (at.z - other.at.z) * shove;
    }
  }

  #fly(pigeon: Pigeon, { from, to, seconds, height }: Flight, dt: number): void {
    const share = Math.min(1, pigeon.spent / seconds);
    const along = share * share * (3 - 2 * share);
    pigeon.at.lerpVectors(from, to, along);
    pigeon.at.y += Math.sin(Math.min(1, share * 1.08) * Math.PI) ** 0.8 * height;
    pigeon.yaw = turnTo(pigeon.yaw, Math.atan2(to.x - from.x, to.z - from.z), 1 - Math.exp(-dt * 9));
    if (share < 1) return;
    pigeon.at.copy(to);
    this.#enter(pigeon, { type: "stand" }, 0.15 + this.#random() * 0.3);
  }
}
