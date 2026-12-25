import { type Collider, FLIGHT_STEP_MS, type Landing, type ThingFrame, type ThingPlace, type ThingSpot, type ThingState } from "@t3-office/protocol";
import * as THREE from "three";
import type { TuneName } from "../boombox/tunes.ts";
import { ColliderField } from "../colliderField.ts";
import type { Lamp } from "../world/beam.ts";
import { type KitBatch, UNCUT } from "../world/kitBatch.ts";
import type { Kit } from "../world/kitMesh.ts";
import type { Placement } from "../world/plan.ts";
import { moveSpot, type ThingAreas } from "./areas.ts";
import { KINDS, paintOf, specOf } from "./catalog.ts";
import { type Goal, goalAt } from "./goals.ts";
import { knowGoodsOf, type Shelves } from "./goods.ts";
import { homeSpot } from "./homes.ts";
import { otherEndOf } from "./kinds/tugRope.ts";
import { Nets } from "./nets.ts";
import { type Outline, outlineOf } from "./outline.ts";
import { collideThing, matrixOf, restingAs } from "./spots.ts";
import { KitMix } from "./kitMix.ts";
import { type Section, Stockroom, type Unknown } from "./stockroom.ts";
import { Surface } from "./surface.ts";
import { AT_REST, type Leaning, type Made, type Press, type ThingHome, type ThingMoment, type ThingMotion, type ThingSpec } from "./thing.ts";
import type { ThingStore } from "./thingStore.ts";
import { Usables } from "./usables.ts";
import type { SoundSpot } from "../soundEngine.ts";
import type { BenchStore } from "../benchStore.ts";

const HARDEST_KNOCK = 9;
const SOFTEST_KNOCK = 1.4;
const SLOWEST_SCRAPE = 1.6;
const FASTEST_SCRAPE = 8;
const LEVEL = 0.5;
const FORESEEN = 26;
const WITHIN_ARMS = { low: 0.25, high: 2.35 } as const;
const LAMP_DIPS = 0.16;
const LAMP_STRENGTH = 0.9;
const GLIDE_MS = 350;
const LONGEST_GLIDE = 3;
const NEAR = 3;
const SHINE = { full: 0.9, perSecond: 8 } as const;
const STEPS_PER_SECOND = 1000 / FLIGHT_STEP_MS;

export interface FoundThing {
  readonly id: string;
  readonly spec: ThingSpec;
  readonly spot: ThingSpot;
  readonly colliders: readonly Collider[];
  readonly isVacant: boolean;
  readonly press?: Press | undefined;
}

export interface PlayingThing {
  readonly id: string;
  readonly tune: TuneName;
  readonly matrix: THREE.Matrix4;
}

export interface Rope {
  readonly ids: readonly [string, string];
  readonly ends: readonly [THREE.Matrix4, THREE.Matrix4];
}

export interface ShownPhoto extends Pick<ThingState, "id" | "note" | "picture"> {
  readonly matrix: THREE.Matrix4;
  readonly isNew: boolean;
}

export interface CarriedThing {
  readonly id: string;
  readonly shown: THREE.Matrix4;
  readonly by: string;
  readonly spec: ThingSpec;
  readonly first: number;
}

interface RestingThing extends FoundThing {
  readonly first: number;
  readonly place: THREE.Matrix4;
  readonly motion: ThingMotion;
}

interface FlyingThing {
  readonly id: string;
  readonly spec: ThingSpec;
  readonly first: number;
  readonly path: readonly ThingSpot[];
  readonly spot: { at: [number, number, number]; turn: [number, number, number, number] };
  readonly end: ThingMotion;
  readonly isLeaving: boolean;
  heard: number;
  isSettled: boolean;
}

export interface IncomingThing {
  readonly id: string;
  readonly spec: ThingSpec;
  readonly spot: ThingSpot;
  readonly seconds: number;
  readonly gap: number;
}

export type Bump = Extract<ThingMoment, "knock" | "scrape" | "vanish">;
export interface StageEvents {
  readonly heard: (at: ThingSpot["at"], sound: (sounds: SoundSpot) => void) => void;
  readonly splashed: (at: ThingSpot["at"]) => void;
  readonly bump: (thing: Pick<FoundThing, "id" | "spec" | "spot">, bump: Bump, strength: number) => void;
  readonly launch: (thing: Pick<FoundThing, "spec" | "spot">, strength: number) => void;
  readonly swish: (thing: Pick<FoundThing, "id" | "spot">) => void;
  readonly hits: (at: ThingSpot["at"], from: ThingSpot["at"]) => boolean;
  readonly score: (thing: Pick<FoundThing, "id" | "spec" | "spot">, goal: Goal, distance: number) => void;
}

export interface Carriage {
  readonly matrix: THREE.Matrix4;
  readonly motion: ThingMotion;
}

const pieceMatrix = new THREE.Matrix4();
const glided = new THREE.Matrix4();
const [fromAt, toAt, size] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const [from, to] = [new THREE.Quaternion(), new THREE.Quaternion()];

function landingOf(place: Extract<ThingPlace, { type: "left" | "gone" }>): Landing | null {
  if (place.type === "left") return place;
  return place.departure && { ...place.departure, spot: place.departure.flight.at(-1)! };
}

function lay(asset: string, id: string, spec: ThingSpec): Placement {
  return { asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1, tint: paintOf(id, spec) };
}

function follow({ path, spot }: FlyingThing, age: number): void {
  const last = path.length - 1;
  const before = Math.min(last - 1, Math.floor(age));
  const share = Math.min(1, age - before);
  const [a, b] = [path[before]!, path[before + 1]!];
  from.set(...a.turn).slerp(to.set(...b.turn), share);
  spot.at = [0, 1, 2].map((axis) => THREE.MathUtils.lerp(a.at[axis]!, b.at[axis]!, share)) as [number, number, number];
  spot.turn = [from.x, from.y, from.z, from.w];
}

function knockAt(path: readonly ThingSpot[], i: number): number {
  const [a, b, c] = [path[i - 1], path[i], path[i + 1]];
  if (!a || !b || !c) return 0;
  const change = [0, 1, 2].map((axis) => (c.at[axis]! - b.at[axis]! - (b.at[axis]! - a.at[axis]!)) * STEPS_PER_SECOND);
  return Math.hypot(...change);
}

export class ThingStage {
  readonly uses: Usables;
  readonly root = new THREE.Group();
  readonly #store: ThingStore;
  readonly #carriageOf: (avatarId: string, id: string) => Carriage | null;
  readonly #events: StageEvents;
  #homes: readonly ThingHome[] = [];
  #ropeIds: readonly Rope["ids"][] = [];
  #racked: readonly ThingHome[] = [];
  readonly #shining = new Map<string, number>();
  #areas: ThingAreas | null = null;
  #nets: Pick<Nets, "catch"> = new Nets([]);
  #goals: readonly Goal[] = [];
  readonly #shelves = new Map<string, { readonly batch: KitBatch; readonly index: number }>();
  readonly goods: Stockroom;
  #moved: KitMix | null = null;
  #resting: readonly FoundThing[] = [];
  #flying: readonly FlyingThing[] = [];
  #sunk: readonly FoundThing[] = [];
  #carried: readonly CarriedThing[] = [];
  readonly #caughtAt = new Map<string, THREE.Matrix4>();
  #settled: readonly RestingThing[] = [];
  readonly #glides = new Map<string, { readonly from: THREE.Matrix4; readonly since: number }>();
  #colliders = new ColliderField([]);
  #drawn: { readonly version: number; readonly kit: Kit | null; readonly models: number | undefined; readonly changesAt: number } | null = null;
  readonly #displayed = new Map<object, readonly ThingHome[]>();

  constructor(store: ThingStore, carriageOf: (avatarId: string, id: string) => Carriage | null, benches: BenchStore, events: StageEvents) {
    this.uses = new Usables(benches, events.heard, events.splashed);
    this.#store = store;
    this.goods = new Stockroom(store);
    this.#carriageOf = carriageOf;
    this.#events = events;
    this.root.userData.staticWorld = true;
  }

  get loose(): readonly FoundThing[] {
    return [...this.#resting, ...this.#flying.flatMap(({ id, spec, spot, isLeaving }) => (isLeaving ? [] : [{ id, spec, spot, colliders: [], isVacant: false }]))];
  }

  get airborne(): readonly { readonly id: string; readonly x: number; readonly y: number; readonly z: number }[] {
    return this.#flying.map(({ id, spot: { at: [x, y, z] } }) => ({ id, x, y, z }));
  }

  get vacancies(): readonly FoundThing[] {
    return this.#onRacks.flatMap((home) => (this.#store.isHome(home.id) ? [] : [{ id: home.id, spec: specOf(home.id)!, spot: homeSpot(home), colliders: [], isVacant: true }]));
  }

  get #onRacks(): readonly ThingHome[] {
    return [...this.#racked, ...[...this.#displayed.values()].flat()];
  }

  gapOf(id: string): readonly FoundThing[] {
    const home = this.goods.homeOf(id);
    return home ? [{ id, spec: specOf(id)!, spot: home, colliders: [], isVacant: true }] : [];
  }

  isRacked(id: string): boolean {
    return this.#store.get(id) === null && this.#racked.some((home) => home.id === id);
  }

  bodiesNear(x: number, z: number): Collider[] {
    const isNear = ({ spot: { at } }: FoundThing) => Math.hypot(at[0] - x, at[2] - z) < NEAR;
    return this.loose.filter(isNear).flatMap(({ spec, spot }) => collideThing(spec, spot));
  }

  get eaten(): readonly ThingHome[] {
    return this.#homes.filter(({ id }) => this.#store.get(id)?.place.type === "gone");
  }

  get colliders(): ColliderField {
    return this.#colliders;
  }

  *outlineOf(spec: ThingSpec, way: Leaning): Generator<null, Outline | null> {
    const { kit } = this;
    const isCarved = spec.pieces(way.rest.motion).every(({ asset }) => kit?.idOf(asset) !== undefined);
    return kit && isCarved ? yield* outlineOf(kit, spec, way) : null;
  }

  surfaceIn(roots: readonly THREE.Object3D[], around: THREE.Box3): Surface {
    return new Surface(roots.filter((root) => root !== this.root), around, this.#drawn?.kit?.idsOf((name) => name.split("#")[0]! in KINDS) ?? new Set());
  }

  get goals(): readonly Goal[] {
    return this.#goals;
  }

  get sunk(): readonly FoundThing[] {
    return this.#sunk;
  }

  get kit(): Kit | null {
    return this.#drawn?.kit ?? null;
  }

  lamps(): Lamp[] {
    return this.#carried.flatMap(({ by, id, spec: { use }, shown }) => {
      const carriage = this.#carriageOf(by, id);
      if (use.type !== "ride" || use.on.type !== "bicycle" || !carriage || !this.#store.heldBy(by)?.isUsed) return [];
      const { steer } = carriage.motion;
      return [{ at: new THREE.Vector3(...use.on.lamp).applyMatrix4(shown), ahead: new THREE.Vector3(Math.sin(steer), -LAMP_DIPS, Math.cos(steer)).transformDirection(shown), strength: LAMP_STRENGTH }];
    });
  }

  settle(homes: readonly ThingHome[], areas: ThingAreas, goals: readonly Goal[], nets: Pick<Nets, "catch">): void {
    const kept = new Set(homes.map(({ id }) => id));
    for (const id of this.#shelves.keys()) if (!kept.has(id)) this.#shelves.delete(id);
    this.#homes = homes;
    this.#ropeIds = homes.flatMap(({ id }) => {
      const other = otherEndOf(id);
      return other ? [[id, other] as const] : [];
    });
    this.#areas = areas;
    this.#goals = goals;
    this.#nets = nets;
    this.#drawn = null;
  }

  furnish(racked: readonly ThingHome[]): void {
    this.#racked = racked;
    this.#drawn = null;
  }

  display(owner: object, homes: readonly ThingHome[]): void {
    if (homes.length > 0) this.#displayed.set(owner, homes);
    else this.#displayed.delete(owner);
    this.#drawn = null;
  }

  shine(noticed: string | null, dt: number): void {
    if (noticed && !this.#shining.has(noticed)) {
      this.#shining.set(noticed, 0);
      this.#layGoods();
    }
    for (const [id, strength] of this.#shining) {
      const next = id === noticed ? Math.min(SHINE.full, strength + dt * SHINE.perSecond) : Math.max(0, strength - dt * SHINE.perSecond);
      this.#light(id, next);
      if (next === 0 && id !== noticed) {
        this.#shining.delete(id);
        this.#layGoods();
      } else this.#shining.set(id, next);
    }
  }

  #layGoods(): void {
    this.goods.lay(this.#drawn?.kit ?? null, this.#shining.keys());
  }

  attachHomes(homes: readonly ThingHome[], batch: KitBatch, first: number): void {
    homes.forEach(({ id }, i) => this.#shelves.set(id, { batch, index: first + i }));
    this.#drawn = null;
  }

  stock(section: Section, shelves: Shelves): void {
    this.goods.stock(section, shelves);
    this.#drawn = null;
  }

  clearOut(section: Section, shelves: Shelves): void {
    this.goods.clearOut(section, shelves);
    this.#drawn = null;
  }

  openPack(pack: string, kit: Kit): void {
    this.goods.open(pack, kit);
    this.#drawn = null;
  }

  showHome(id: string, isShown: boolean): void {
    const { batch, index } = this.#shelves.get(id)!;
    batch.setVisible(index, isShown && this.#store.get(id) === null);
  }

  get carried(): readonly CarriedThing[] {
    return this.#carried;
  }

  incomingTo({ x, y, z }: THREE.Vector3): IncomingThing | null {
    let best: IncomingThing | null = null;
    for (const { id, spec, path, spot, isLeaving } of this.#flying) {
      if (isLeaving || spec.use.type !== "throw") continue;
      const age = this.#store.flightAge(id);
      const last = Math.min(path.length - 1, Math.ceil(age) + FORESEEN);
      for (let i = Math.min(last, Math.floor(age)); i <= last; i += 1) {
        const { at } = path[i]!;
        const gap = Math.hypot(at[0] - x, at[2] - z);
        if (at[1] - y < WITHIN_ARMS.low || at[1] - y > WITHIN_ARMS.high || (best && gap >= best.gap)) continue;
        best = { id, spec, spot, gap, seconds: Math.max(0, (i - age) / STEPS_PER_SECOND) };
      }
    }
    return best;
  }

  get #shown(): readonly { readonly id: string; readonly spec: ThingSpec; readonly matrix: THREE.Matrix4 }[] {
    return [
      ...this.#carried.map(({ id, spec, shown }) => ({ id, spec, matrix: shown })),
      ...this.#settled.map(({ id, spec, place }) => ({ id, spec, matrix: place })),
      ...this.#flying.map(({ id, spec, spot }) => ({ id, spec, matrix: matrixOf(spot) })),
    ];
  }

  get ropes(): readonly Rope[] {
    return this.#ropeIds.flatMap((ids) => {
      const [from, to] = ids.map((id) => this.#whereIs(id));
      return from && to ? [{ ids, ends: [from, to] as const }] : [];
    });
  }

  get photos(): readonly ShownPhoto[] {
    return this.#shown.flatMap(({ id, spec, matrix }) => {
      const known = spec.isPinned && this.#store.get(id);
      return known ? [{ id, matrix, note: known.note, picture: known.picture, isNew: this.#store.isAirborne(id) }] : [];
    });
  }

  get playing(): readonly PlayingThing[] {
    return this.#shown.flatMap(({ id, spec: { use }, matrix }) => {
      const tune = use.type === "tune" && use.tunes[(this.#store.get(id)?.step ?? 0) - 1];
      return tune ? [{ id, tune, matrix }] : [];
    });
  }

  get soaring(): readonly ThingSpot["at"][] {
    return this.#flying.flatMap(({ spec, spot, isSettled }) => (spec.body.type === "plane" && !isSettled ? [spot.at] : []));
  }

  caughtAt(id: string): THREE.Matrix4 | null {
    const flying = this.#flying.find((thing) => thing.id === id);
    return flying ? matrixOf(flying.spot) : (this.#caughtAt.get(id) ?? null);
  }

  refresh(kit: Kit | null): boolean {
    const { version } = this.#store;
    const models = kit?.ranges.length;
    if (!this.#areas || (this.#drawn?.version === version && this.#drawn.kit === kit && this.#drawn.models === models && this.#store.now < this.#drawn.changesAt)) return false;
    this.#drawn = { version, kit, models, changesAt: Infinity };
    let changesAt = Infinity;
    const dress = (id: string, spec: ThingSpec, motion: ThingMotion, made: Made = []): Placement[] => {
      const look = spec.looks?.(id, made, this.#store.now);
      if (look) changesAt = Math.min(changesAt, look.changesAt);
      return spec.pieces(motion).map(({ asset }) => lay(look?.asset ?? asset, id, spec));
    };
    const resting: FoundThing[] = [];
    const sunk: FoundThing[] = [];
    const flying: FlyingThing[] = [];
    const landed: FoundThing[] = [];
    const carried: CarriedThing[] = [];
    const placements: Placement[] = [];
    const settled: RestingThing[] = [];
    this.#noticeGlides();
    if (kit) knowGoodsOf(kit);
    for (const home of this.#homes) {
      const isHome = this.#store.isHome(home.id);
      const shelf = this.#shelves.get(home.id);
      shelf?.batch.setVisible(shelf.index, isHome);
      if (isHome) resting.push(this.#rest(home.id, specOf(home.id)!, homeSpot(home)));
    }
    for (const home of this.#onRacks) {
      if (!this.#store.isHome(home.id)) continue;
      const [spec, spot, first] = [specOf(home.id)!, homeSpot(home), placements.length];
      placements.push(...dress(home.id, spec, AT_REST, this.#store.get(home.id)?.made));
      const found = { ...this.#rest(home.id, spec, spot), press: home.press };
      resting.push(found);
      settled.push({ ...found, first, place: matrixOf(spot), motion: AT_REST });
    }
    this.#layGoods();
    for (const { id, spot, path } of this.#flying) if (this.#store.flightAge(id) < path.length) this.#caughtAt.set(id, matrixOf(spot));
    for (const [id, { place, step, made }] of this.#store.entries()) {
      const spec = specOf(id);
      if (!spec || place.type === "home") continue;
      const first = placements.length;
      const lie = (motion: ThingMotion) => placements.push(...dress(id, spec, motion, made));
      if (place.type === "held" || place.type === "worn") {
        carried.push({ id, by: place.by, spec, first, shown: new THREE.Matrix4() });
        lie(AT_REST);
        continue;
      }
      this.#caughtAt.delete(id);
      const landing = landingOf(place);
      const spot = landing && this.#locate(landing.frame, landing.spot);
      if (!landing || !spot) continue;
      const { frame, flight } = landing;
      const isLeaving = place.type === "gone";
      const motion = { ...restingAs(spot, spec).motion, step };
      const age = flight ? this.#store.flightAge(id) : Infinity;
      const landsAt = (flight?.length ?? 1) - 1;
      if (flight && age < landsAt + spec.afloat.seconds * STEPS_PER_SECOND) {
        const path = flight.map((point) => this.#locate(frame, point)!);
        const isSettled = age >= landsAt;
        flying.push({ id, spec, first, path, spot: { at: [...spot.at], turn: [...spot.turn] }, end: isLeaving ? AT_REST : motion, isLeaving, heard: this.#heardUntil(id, age), isSettled });
        if (isSettled) landed.push(this.#rest(id, spec, spot));
        lie(AT_REST);
        continue;
      }
      if (isLeaving) continue;
      const found = this.#rest(id, spec, spot);
      (goalAt(this.#goals, spot) ? sunk : resting).push(found);
      settled.push({ ...found, first, place: matrixOf(spot), motion });
      lie(motion);
    }
    this.#drawn = { version, kit, models, changesAt };
    this.goods.seek([...this.#unknown()]);
    this.#resting = resting;
    this.#sunk = sunk;
    this.#flying = flying;
    this.#carried = carried;
    this.#settled = settled;
    this.#colliders = new ColliderField([...[...resting, ...landed].flatMap(({ colliders }) => colliders), ...this.goods.bodies]);
    this.#draw(placements);
    for (const { spec, first } of carried) spec.pieces(AT_REST).forEach((_, i) => this.#moved?.shine(first + i, UNCUT));
    for (const { spec, first, place, motion } of settled) this.#pose(spec, first, place, motion);
    this.animate();
    return true;
  }

  animate(): boolean {
    for (const { id, by, spec, first, shown } of this.#carried) {
      const carriage = this.#carriageOf(by, id);
      if (carriage) shown.copy(this.#glide(id, carriage.matrix));
      this.#pose(spec, first, carriage && shown, carriage?.motion ?? AT_REST);
    }
    for (const { id, spec, first, place, motion } of this.#settled) if (this.#glides.has(id)) this.#pose(spec, first, this.#glide(id, place), motion);
    for (const thing of this.#flying) {
      const age = this.#store.flightAge(thing.id);
      const landsAt = thing.path.length - 1;
      const { seconds, motion } = thing.spec.afloat;
      follow(thing, Math.min(age, landsAt));
      this.#pose(thing.spec, thing.first, matrixOf(thing.spot), motion(age / STEPS_PER_SECOND, thing.end));
      this.#hearBumps(thing, age);
      if (thing.spec.body.type === "fragile" && age < landsAt && this.#events.hits(thing.spot.at, thing.path[0]!.at)) {
        this.#store.land(thing.id);
        this.#events.bump(thing, "vanish", 1);
        this.#drawn = null;
        continue;
      }
      if (age < landsAt + (thing.isSettled ? seconds * STEPS_PER_SECOND : 0)) continue;
      const goal = goalAt(this.#goals, thing.spot);
      const [from, to] = [thing.path[0]!.at, thing.spot.at];
      if (goal) this.#events.score(thing, goal, Math.hypot(to[0] - from[0], to[2] - from[2]));
      else if (thing.isLeaving) this.#events.bump(thing, "vanish", 1);
      this.#drawn = null;
    }
    return this.#carried.length + this.#flying.length > 0 || this.#settled.some(({ id }) => this.#glides.has(id));
  }

  dispose(): void {
    this.#moved?.dispose();
    this.goods.dispose();
  }

  #noticeGlides(): void {
    const since = performance.now();
    const isPut = (id: string) => this.#store.isHome(id) || this.#store.get(id)!.place.type === "left";
    for (const { id, spot } of this.#resting) if (!isPut(id)) this.#glides.set(id, { from: matrixOf(spot), since });
    for (const { id, shown } of this.#carried) if (isPut(id)) this.#glides.set(id, { from: shown, since });
    const known = new Set([...this.#resting, ...this.#carried, ...this.#flying].map(({ id }) => id));
    for (const [id, { place }] of this.#store.entries()) {
      if (place.type !== "held" || known.has(id)) continue;
      const home = this.goods.homeOf(id);
      if (home) this.#glides.set(id, { from: matrixOf(home), since });
    }
  }

  #glide(id: string, place: THREE.Matrix4): THREE.Matrix4 {
    const glide = this.#glides.get(id);
    if (!glide) return place;
    const share = Math.min(1, (performance.now() - glide.since) / GLIDE_MS);
    glide.from.decompose(fromAt, from, size);
    place.decompose(toAt, to, size);
    if (share === 1 || fromAt.distanceTo(toAt) > LONGEST_GLIDE) {
      this.#glides.delete(id);
      return place;
    }
    const eased = share * share * (3 - 2 * share);
    return glided.compose(fromAt.lerp(toAt, eased), from.slerp(to, eased), size);
  }

  #heardUntil(id: string, age: number): number {
    const known = this.#flying.find((thing) => thing.id === id)?.heard ?? 0;
    return known > Math.ceil(age) ? 0 : Math.max(known, Math.floor(age));
  }

  #hearBumps(thing: FlyingThing, age: number): void {
    const { path, spec } = thing;
    for (; thing.heard < Math.min(age, path.length); thing.heard += 1) {
      const strength = knockAt(path, thing.heard);
      if (strength > SOFTEST_KNOCK && strength > knockAt(path, thing.heard + 1)) this.#events.bump(thing, "knock", Math.min(1, strength / HARDEST_KNOCK));
      const [now, next] = [path[thing.heard], path[thing.heard + 1]];
      if (!now || !next) continue;
      if (thing.heard === 0) this.#events.launch(thing, Math.min(1, (Math.hypot(...[0, 1, 2].map((axis) => next.at[axis]! - now.at[axis]!)) * STEPS_PER_SECOND) / HARDEST_KNOCK));
      if (spec.body.type === "round" && this.#nets.catch(now.at, next.at)) this.#events.swish(thing);
      if (spec.body.type !== "rigid" || !spec.body.sparks) continue;
      const slide = Math.hypot(next.at[0] - now.at[0], next.at[2] - now.at[2]) * STEPS_PER_SECOND;
      const rise = Math.abs(next.at[1] - now.at[1]) * STEPS_PER_SECOND;
      if (slide > SLOWEST_SCRAPE && rise < LEVEL) this.#events.bump(thing, "scrape", Math.min(1, slide / FASTEST_SCRAPE));
    }
  }

  #light(id: string, strength: number): void {
    if (this.goods.shine(id, strength)) return;
    const shelf = this.#store.get(id) === null && this.#shelves.get(id);
    if (shelf) return shelf.batch.shine(shelf.index, strength);
    const settled = this.#settled.find((thing) => thing.id === id);
    if (!settled) return this.uses.shine(id, strength);
    settled.spec.pieces(settled.motion).forEach((_, i) => this.#moved?.shine(settled.first + i, strength));
  }

  #pose(spec: ThingSpec, first: number, place: THREE.Matrix4 | null, motion: ThingMotion): void {
    spec.pieces(motion).forEach(({ matrix }, i) => {
      this.#moved?.setVisible(first + i, place !== null && matrix !== null);
      if (place && matrix) this.#moved?.pose(first + i, pieceMatrix.multiplyMatrices(place, matrix));
    });
  }

  #whereIs(id: string): THREE.Matrix4 | null {
    const shown = this.#shown.find((thing) => thing.id === id)?.matrix;
    const resting = shown ? null : this.#resting.find((thing) => thing.id === id);
    return shown ?? (resting ? matrixOf(resting.spot) : null);
  }

  #rest(id: string, spec: ThingSpec, spot: ThingSpot): FoundThing {
    return { id, spec, spot, isVacant: false, colliders: spec.isSolid ? collideThing(spec, spot) : [] };
  }

  *#unknown(): Generator<Unknown> {
    for (const [id, { place }] of this.#store.entries()) {
      if (specOf(id)) continue;
      const spot = place.type === "left" && this.#locate(place.frame, place.spot);
      if (spot) yield { id, at: spot.at };
      else if (place.type === "held" || place.type === "worn") yield { id, at: null };
    }
  }

  #locate(frame: ThingFrame, spot: ThingSpot): ThingSpot | null {
    const origin = this.#areas!.originOf(frame);
    return origin && moveSpot(spot, origin, 1);
  }

  #draw(placements: readonly Placement[]): void {
    this.#moved?.dispose();
    this.root.clear();
    this.root.add(this.goods.root);
    this.#moved = new KitMix(this.goods.kitOf, placements, "sheltered");
    this.root.add(this.#moved.root);
    this.root.updateMatrixWorld(true);
  }
}
