import * as THREE from "three";
import { coverOf, type Crown, crownOf } from "./crownCover.ts";
import { composeMatrix, type KitBatch } from "./kitBatch.ts";
import { LEVEL_SUFFIXES } from "./kitFormat.ts";
import type { Kit } from "./kitMesh.ts";
import type { Footprint } from "./place.ts";
import { type Placement, toWorldSpot } from "./plan.ts";
import type { Vec } from "./sculptor.ts";
import type { Canopy } from "../weather/rainfall.ts";

const FLOCKS = 9;
const HOME_REACH = 62;
export const BIRDS_PER_FLOCK = 6;
const PARTS = 3;
const SIZE = 2;
const SCARED_WITHIN = 3.4;
const SAFE_BEYOND = 9;
const COMES_BEYOND = 5;
const PECKS = { deep: 0.7, pace: 3.4 } as const;
const RAINS = 0.3;
const FLIGHT = { shortest: 12, longest: 55, speed: 7.5, rise: 0.07, highest: 2.5 } as const;
const DASH = { every: 7, reach: 9, speed: 2.6, hops: 5, hop: 0.05 } as const;
const CHECK_EVERY = 0.25;
const SEEN_WITHIN = 75;
const SEEN_EATING = 30;
const OPENED = 0.35;
const FLAPS = 26;
const GOLDEN = 2.39996;
const FLAT = 0.01;
const PERCHES: ReadonlySet<string> = new Set(["grand_oak", "oak_a", "maple", "linden", "plane", "cherry", "birch", "robinia"]);

interface Bird {
  readonly first: number;
  readonly turn: number;
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  leavesAt: number;
  lasts: number;
  isFlying: boolean;
  isDashing: boolean;
}

interface Company {
  readonly birds: readonly Bird[];
  perch: Crown;
  isOpened: boolean;
}

const spot = new THREE.Vector3();
const ahead = new THREE.Vector3();
const sight = new THREE.Vector3();
const size = new THREE.Vector3(SIZE, SIZE, SIZE);
const heading = new THREE.Quaternion();
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const body = new THREE.Matrix4();
const limb = new THREE.Matrix4();
const flap = new THREE.Matrix4();

function seat({ center, radius }: Crown, order: number, into: THREE.Vector3): THREE.Vector3 {
  const angle = order * GOLDEN + center.x;
  return into.set(center.x + Math.cos(angle) * radius.x * 0.84, center.y + radius.y * (0.1 - (order % 3) * 0.16), center.z + Math.sin(angle) * radius.z * 0.84);
}

const lay = (asset: string): Placement => ({ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1, isShadowless: true });
const distanceOnGround = (a: THREE.Vector3, b: THREE.Vector3) => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);

const roostUnder = ({ x, z, radius, floor }: Canopy): Crown => ({ center: new THREE.Vector3(x, floor, z), radius: new THREE.Vector3(radius, FLAT, radius), foot: new THREE.Vector3(x, floor, z) });

const TABLES: Readonly<Record<string, readonly Vec[]>> = {
  bird_bath: Array.from({ length: BIRDS_PER_FLOCK }, (_, k): Vec => [Math.cos((k / BIRDS_PER_FLOCK) * Math.PI * 2) * 0.45, 0.87, Math.sin((k / BIRDS_PER_FLOCK) * Math.PI * 2) * 0.45]),
  bird_house: [[0, 2.11, 0.3], [0, 2.55, 0], [0.6, 0, 0.45], [-0.45, 0, 0.7], [0.1, 0, 1.05], [-0.85, 0, 0.1]],
};

interface Table {
  readonly placement: Placement;
  readonly seats: readonly THREE.Vector3[];
}

const layTable = (placement: Placement): readonly [Crown, Table] => {
  const seats = TABLES[placement.asset]!.map(([across, up, out]) => {
    const { x, z } = toWorldSpot(placement, across, out);
    return new THREE.Vector3(x, placement.y + up, z);
  });
  return [roostUnder({ x: placement.x, z: placement.z, radius: 1, rim: placement.y, floor: placement.y }), { placement, seats }];
};

interface Seated {
  readonly kit: KitBatch;
  readonly own: number;
}

export class Songbirds {
  readonly placements: readonly Placement[];
  readonly #perches: readonly Crown[];
  readonly #roosts: readonly Crown[];
  readonly #tables: ReadonlyMap<Crown, Table>;
  readonly #isInviting: (table: Placement) => boolean;
  readonly #companies: readonly Company[];
  #seated: Seated | null = null;
  #time = 0;
  #checksAt = 0;
  #dashesAt = 0;
  #daring: Company | null = null;

  constructor(kit: Kit, planted: readonly Placement[], { centerX, centerZ }: Pick<Footprint, "centerX" | "centerZ">, canopies: readonly Canopy[], isInviting: (table: Placement) => boolean) {
    this.#isInviting = isInviting;
    this.#tables = new Map(planted.filter(({ asset }) => asset in TABLES).map(layTable));
    this.#roosts = canopies.map(roostUnder);
    this.#perches = planted.filter((p) => PERCHES.has(p.asset) && Math.hypot(p.x - centerX, p.z - centerZ) < HOME_REACH).map((p) => {
      const { low, high } = kit.modelOf(p.asset + LEVEL_SUFFIXES[1]);
      return crownOf(new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high)), composeMatrix(p));
    });
    this.#companies = Array.from({ length: Math.min(FLOCKS, this.#perches.length) }, (_, i): Company => {
      const perch = this.#perches[Math.floor(((i + 0.5) / FLOCKS) * this.#perches.length)]!;
      const birds = Array.from({ length: BIRDS_PER_FLOCK }, (_bird, k): Bird => {
        const at = seat(perch, k, new THREE.Vector3());
        return { first: (i * BIRDS_PER_FLOCK + k) * PARTS, turn: k * GOLDEN + i, from: at.clone(), to: at, leavesAt: 0, lasts: 0, isFlying: false, isDashing: false };
      });
      return { birds, perch, isOpened: false };
    });
    this.placements = this.#companies.flatMap(({ birds }) => birds.flatMap(() => [lay("sparrow"), lay("sparrow_wing"), lay("sparrow_wing")]));
  }

  attach(kit: KitBatch, own: number): void {
    const seated = { kit, own };
    this.#seated = seated;
    for (const company of this.#companies) for (const bird of company.birds) this.#sit(seated, bird, company);
  }

  update(walkers: readonly THREE.Vector3[], camera: THREE.Camera, focus: THREE.Vector3, rain: number, dt: number): void {
    this.#time += dt;
    if (this.#time >= this.#checksAt) {
      this.#checksAt = this.#time + CHECK_EVERY;
      const laid = rain > RAINS ? [] : [...this.#tables].filter(([, { placement }]) => this.#isInviting(placement)).map(([crown]) => crown);
      this.#invite(laid, walkers);
      for (const company of this.#companies) {
        const isSettled = company.birds.every(({ isFlying }) => !isFlying);
        const refuges = rain > RAINS ? this.#roosts : laid.includes(company.perch) ? [...this.#perches, company.perch] : this.#perches;
        if (isSettled && (!refuges.includes(company.perch) || walkers.some((walker) => distanceOnGround(walker, company.perch.foot) < SCARED_WITHIN))) this.#scatter(company, refuges, walkers);
      }
      if (this.#time >= this.#dashesAt) this.#dash(focus, walkers);
    }
    if (!this.#seated) return;
    for (const company of this.#companies) {
      const isOpened = coverOf(company.perch, camera.position, focus) > OPENED;
      const isChanged = isOpened !== company.isOpened;
      company.isOpened = isOpened;
      const isEating = this.#tables.has(company.perch) && company.perch.foot.distanceTo(focus) < SEEN_EATING;
      for (const bird of company.birds) {
        if (bird.isFlying) this.#fly(this.#seated, bird, company, camera);
        else if (isChanged || isEating) this.#sit(this.#seated, bird, company);
      }
    }
  }

  #dash(focus: THREE.Vector3, walkers: readonly THREE.Vector3[]): void {
    this.#dashesAt = this.#time + DASH.every;
    const isWaiting = ({ perch, birds }: Company) => this.#roosts.includes(perch) && birds.every(({ isFlying }) => !isFlying);
    const isCalm = ({ foot }: Crown) => walkers.every((walker) => distanceOnGround(walker, foot) >= SCARED_WITHIN);
    const isBack = this.#daring !== null && isWaiting(this.#daring);
    const away = (crown: Crown, from: THREE.Vector3) => distanceOnGround(crown.foot, from);
    const nextTo = (home: Crown) => this.#roosts.filter((roost) => roost !== home && away(roost, home.foot) < DASH.reach && isCalm(roost)).sort((a, b) => away(a, home.foot) - away(b, home.foot))[0];
    const company = isBack ? this.#daring! : this.#companies.filter((one) => isWaiting(one) && nextTo(one.perch)).sort((a, b) => away(a.perch, focus) - away(b.perch, focus))[0];
    this.#daring = isBack || !company ? null : company;
    if (!company) return;
    const bird = company.birds[0]!;
    bird.from.copy(bird.to);
    seat(isBack ? company.perch : nextTo(company.perch)!, 0, bird.to);
    if (bird.from.distanceTo(bird.to) < FLAT) return;
    bird.leavesAt = this.#time;
    bird.lasts = bird.from.distanceTo(bird.to) / DASH.speed;
    [bird.isFlying, bird.isDashing] = [true, true];
  }

  #invite(laid: readonly Crown[], walkers: readonly THREE.Vector3[]): void {
    for (const table of laid) {
      if (this.#companies.some(({ perch }) => perch === table) || walkers.some((walker) => distanceOnGround(walker, table.foot) < COMES_BEYOND)) continue;
      const away = ({ perch }: Company) => distanceOnGround(perch.foot, table.foot);
      const guests = this.#companies.filter((company) => this.#perches.includes(company.perch) && away(company) < FLIGHT.longest && company.birds.every(({ isFlying }) => !isFlying)).sort((a, b) => away(a) - away(b))[0];
      if (guests) this.#send(guests, table);
    }
  }

  #scatter(company: Company, refuges: readonly Crown[], walkers: readonly THREE.Vector3[]): void {
    const taken = new Set(this.#companies.map(({ perch }) => perch));
    const least = refuges.includes(company.perch) ? FLIGHT.shortest : 0;
    let refuge: Crown | null = null;
    let nearest: number = FLIGHT.longest;
    for (const perch of refuges) {
      const away = distanceOnGround(perch.foot, company.perch.foot);
      if (away < least || away > nearest || taken.has(perch) || walkers.some((walker) => distanceOnGround(walker, perch.foot) < SAFE_BEYOND)) continue;
      refuge = perch;
      nearest = away;
    }
    if (refuge) this.#send(company, refuge);
  }

  #send(company: Company, refuge: Crown): void {
    company.perch = refuge;
    const seats = this.#tables.get(refuge)?.seats;
    for (const [k, bird] of company.birds.entries()) {
      bird.from.copy(bird.to);
      if (seats) bird.to.copy(seats[k]!);
      else seat(refuge, k, bird.to);
      bird.leavesAt = this.#time + k * 0.09;
      bird.lasts = bird.from.distanceTo(bird.to) / (FLIGHT.speed * (1 + k * 0.06));
      [bird.isFlying, bird.isDashing] = [true, false];
    }
  }

  #fly({ kit, own }: Seated, bird: Bird, company: Company, camera: THREE.Camera): void {
    const t = (this.#time - bird.leavesAt) / bird.lasts;
    if (t < 0) return;
    if (t >= 1) return this.#sit({ kit, own }, bird, company);
    const length = bird.from.distanceTo(bird.to);
    const height = bird.isDashing ? 0 : Math.min(FLIGHT.highest, length * FLIGHT.rise);
    spot.lerpVectors(bird.from, bird.to, t);
    spot.y += bird.isDashing ? Math.abs(Math.sin(Math.PI * t * Math.ceil(length * DASH.hops))) * DASH.hop : Math.sin(Math.PI * t) * height;
    camera.getWorldDirection(ahead);
    sight.subVectors(spot, camera.position);
    if (ahead.dot(sight) < 0 || sight.length() > SEEN_WITHIN) return;
    const climb = Math.atan2(bird.to.y - bird.from.y + Math.PI * Math.cos(Math.PI * t) * height, length);
    turn.set(-climb * 0.8, Math.atan2(bird.to.x - bird.from.x, bird.to.z - bird.from.z), 0);
    body.compose(spot, heading.setFromEuler(turn), size);
    kit.setVisible(own + bird.first, true);
    kit.pose(own + bird.first, body);
    if (bird.isDashing) return;
    const beat = Math.sin((this.#time - bird.leavesAt) * FLAPS + bird.turn) * 0.95 + 0.15;
    for (const [i, side] of ([1, -1] as const).entries()) {
      limb.makeTranslation(side * 0.035, 0.11, 0.01);
      kit.setVisible(own + bird.first + 1 + i, true);
      kit.pose(own + bird.first + 1 + i, limb.premultiply(body).multiply(flap.makeRotationZ(side > 0 ? beat : Math.PI - beat)));
    }
  }

  #sit({ kit, own }: Seated, bird: Bird, { isOpened, perch }: Company): void {
    bird.isFlying = false;
    const pecking = this.#tables.has(perch) ? Math.max(0, Math.sin(this.#time * PECKS.pace + bird.turn * 2) - 0.35) * PECKS.deep : 0;
    const facing = this.#tables.has(perch) ? Math.atan2(perch.center.x - bird.to.x, perch.center.z - bird.to.z) : bird.turn;
    body.compose(bird.to, heading.setFromEuler(turn.set(pecking, facing, 0)), size);
    kit.setVisible(own + bird.first, !isOpened);
    kit.pose(own + bird.first, body);
    for (const wing of [1, 2]) kit.setVisible(own + bird.first + wing, false);
  }
}
