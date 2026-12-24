import { type Collider, createCollider, ELSEWHERE_REACH, ELSEWHERE_X, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { Moment as CatMoment } from "../cat/journey.ts";
import type { BenchStore } from "../benchStore.ts";
import { ColliderField } from "../colliderField.ts";
import type { Crowd } from "../people/crowd.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { ThingHint } from "../things/thingHands.ts";
import { ARM, collidePieces, standPiece } from "../venues/livingVenue.ts";
import { glazeRoom } from "../venues/panes.ts";
import type { Deed, Piece, Ring } from "../venues/venue.ts";
import type { Opened } from "../venues/venuePackage.ts";
import { type FloorPiece, type FloorPlan, riseOn } from "../world/floors.ts";
import { type Fixture, KitBatch, UNCUT } from "../world/kitBatch.ts";
import { inQuad, type Quad, type Stance } from "../world/plan.ts";
import type { Vec } from "../world/sculptor.ts";
import { TownSeats } from "../world/seats.ts";
import type { Lamp } from "../render/lampVolume.ts";
import { blendAir } from "./air.ts";
import { Cast, type Original } from "./cast.ts";
import { Shafts } from "./shafts.ts";
import { type ElsewhereStore, noteOfPlace } from "./chronicle.ts";
import type { Air, Arrival, Block, Companion, Elsewhere, LiveElsewhere, Now, Setting } from "./elsewhere.ts";
import { Voices } from "./voices.ts";

export const STANCE: Stance = { x: ELSEWHERE_X * WORLD_SCALE, y: 0, z: 0, rotY: 0 };
const REACH = ELSEWHERE_REACH * WORLD_SCALE;
const EVERYWHERE: Quad = { x0: -REACH, x1: REACH, z0: -REACH, z1: REACH };
export const NOWHERE: FloorPiece = { quad: { x0: 1, x1: -1, z0: 1, z1: -1 }, rise: [0, 0, 0, 0] };
const IN_WORLD = new THREE.Matrix4().makeTranslation(STANCE.x, STANCE.y, STANCE.z);
const CARRIES = 26;
const REACHES = { down: 0.5, up: 2.2 } as const;
const PLAIN = 0xffffff;
const START = "start";
const WAY_OUT = ["⌫", "Back to the town"] as const;
const AJAR = 0.05;
const DECAY = 1.3;

export type Lent = Pick<Opened<unknown>, "kit" | "solids">;

export interface Passage {
  shift(by: Vec): void;
  become(copy: string, shift: Vec): void;
  go(place: string, arrival: string): void;
  leave(): void;
  wake(arrival: Arrival): void;
  rest(arrival: string): void;
}

export interface ElsewhereFrame extends Omit<Now, "held" | "guests"> {
  readonly guests: readonly Companion[];
  readonly sounds: OfficeSoundEngine;
  readonly crowd: Crowd;
  originalOf(guest: string): Original | undefined;
}

export function collideBlock({ from, to }: Block): Collider {
  const [x0, bottom, z0] = from;
  const [x1, top, z1] = to;
  const at = (across: number, out: number) => [(STANCE.x + across) / WORLD_SCALE, (STANCE.z + out) / WORLD_SCALE] as const;
  const [x, y] = at((x0 + x1) / 2, (z0 + z1) / 2);
  return { ...createCollider(x, y, (x1 - x0) / 2 / WORLD_SCALE, (z1 - z0) / 2 / WORLD_SCALE, top), bottom };
}

export class LivingElsewhere {
  readonly root = new THREE.Group();
  readonly seats: TownSeats;
  cat: CatMoment | null = null;
  readonly #setting: Setting;
  readonly #fixtures: Fixture[];
  readonly #shafts: Shafts;
  readonly #still: readonly Collider[];
  readonly #shut: Set<string>;
  readonly #footings: Map<string, FloorPiece>;
  readonly #voices: Voices;
  readonly #running: ReturnType<Elsewhere["run"]>;
  readonly #lamps: Lamp[];
  readonly #held = new Set<string>();
  readonly #cast = new Cast();
  #solids: ColliderField;
  #plan: FloorPlan;
  #deeds: Deed[] = [];
  #rung: { readonly ring: Ring; readonly at: Vec }[] = [];
  #bends = new Map<string, (skeleton: Skeleton, bearer: BearerBody) => void>();
  #breath: { readonly from: Air; readonly to: Air; readonly seconds: number; passed: number };

  constructor({ plan, kit, solids }: Opened<Elsewhere>, borrowed: Lent, store: ElsewhereStore, benches: BenchStore, passage: Passage) {
    const setting = plan.furnish(store.brief!);
    const { pieces, moving, panes, lights, voices, air } = setting;
    this.#setting = setting;
    const props = [...pieces, ...Object.values(moving)];
    const batch = new KitBatch(kit, props.map((piece) => standPiece(STANCE, piece)), "street");
    for (const [index, { tint = PLAIN, isWhole }] of props.entries()) if (isWhole) batch.signal(index, tint, UNCUT);
    const lent = setting.borrowed.length > 0 ? [new KitBatch(borrowed.kit, setting.borrowed.map((piece) => standPiece(STANCE, piece)), "street")] : [];
    this.#fixtures = [batch, ...lent, glazeRoom(STANCE, panes)];
    this.#shafts = new Shafts(setting.shafts, IN_WORLD);
    this.root.add(...this.#fixtures.map(({ root }) => root), this.#shafts.root);
    this.root.updateMatrixWorld(true);
    this.#still = [...setting.walls.map(collideBlock), ...collidePieces(STANCE, pieces, solids), ...collidePieces(STANCE, setting.borrowed, borrowed.solids)];
    this.#shut = new Set(Object.keys(setting.gates));
    this.#solids = this.#collide();
    this.#footings = new Map(Object.entries(setting.footings));
    this.#plan = this.#lay();
    this.#lamps = lights.map(({ at, ...lamp }) => ({ ...lamp, ...this.#toWorld(at), decay: DECAY }));
    this.#voices = new Voices(voices);
    this.#breath = { from: air, to: air, seconds: 1, passed: 1 };
    this.seats = new TownSeats(pieces.map((piece) => standPiece(STANCE, piece)), setting.seats);
    this.#running = plan.run(this.#open(batch, store, benches, passage));
  }

  get floors(): FloorPlan {
    return this.#plan;
  }

  get colliders(): ColliderField {
    return this.#solids;
  }

  get lamps(): readonly Lamp[] {
    return this.#lamps;
  }

  get air(): Air {
    const { from, to, seconds, passed } = this.#breath;
    return blendAir(from, to, passed / seconds);
  }

  arrival(name: string): Arrival {
    return this.#setting.arrivals[name] ?? this.#setting.arrivals[START]!;
  }

  floorAt([across, up, out]: Vec): number {
    const heights = this.#plan.pieces.map((piece) => (inQuad(piece.quad, across, out) ? Math.abs(riseOn(piece, across, out, 0) - up) : Infinity));
    return heights.indexOf(Math.min(...heights)) + 1;
  }

  spaceAt({ x, y, z }: THREE.Vector3): Block | null {
    const at = this.toLocal(x, y, z);
    const space = this.#setting.spaces.find(({ from, to }) => at.every((value, axis) => value >= from[axis]! - AJAR && value <= to[axis]! + AJAR));
    if (!space) return null;
    const inWorld = ([across, up, out]: Vec): Vec => [across + STANCE.x, up + STANCE.y, out + STANCE.z];
    return { from: inWorld(space.from), to: inWorld(space.to) };
  }

  toLocal(x: number, y: number, z: number): Vec {
    return [x - STANCE.x, y - STANCE.y, z - STANCE.z];
  }

  step({ sounds, crowd, originalOf, ...now }: ElsewhereFrame): void {
    [this.#deeds, this.#bends] = [[], new Map()];
    this.#breath.passed = Math.min(this.#breath.seconds, this.#breath.passed + now.dt);
    this.#running.step({ ...now, held: this.#held });
    for (const { ring, at: [across, up, out] } of this.#rung) sounds.at({ x: across + STANCE.x, y: up + STANCE.y, z: out + STANCE.z }, CARRIES).play(ring);
    this.#rung = [];
    this.#voices.step(sounds, now.clock);
    this.#shafts.step(now.clock % 86_400);
    this.#cast.step(crowd, IN_WORLD, originalOf);
  }

  deedNear(feet: THREE.Vector3, facing: number): (Deed & { readonly hint: ThingHint; readonly away: number }) | null {
    const [across, up, out] = this.toLocal(feet.x, feet.y, feet.z);
    const away = ({ at }: Deed) => Math.hypot(at[0] - across, at[2] - out);
    const effort = (deed: Deed) => away(deed) - 0.3 * Math.cos(Math.atan2(deed.at[0] - across, deed.at[2] - out) - facing);
    const [nearest] = this.#deeds.filter((deed) => away(deed) < ARM && deed.at[1] > up - REACHES.down && deed.at[1] < up + REACHES.up).toSorted((a, b) => effort(a) - effort(b));
    if (!nearest) return null;
    const { x, y, z } = this.#toWorld(nearest.at);
    return { ...nearest, away: away(nearest), hint: { at: [x, y, z], keys: [["E", nearest.verb], WAY_OUT] } };
  }

  press(code: string): void {
    this.#held.add(code);
  }

  release(code: string): void {
    this.#held.delete(code);
  }

  bend(guest: string, skeleton: Skeleton, bearer: BearerBody): void {
    this.#bends.get(guest)?.(skeleton, bearer);
  }

  dispose(): void {
    this.#voices.dispose();
    this.#cast.dispose();
    for (const fixture of this.#fixtures) fixture.dispose();
    this.#shafts.dispose();
  }

  #open(batch: KitBatch, store: ElsewhereStore, benches: BenchStore, passage: Passage): LiveElsewhere {
    const { pieces, moving, gates } = this.#setting;
    const movers = new Map(Object.entries(moving).map(([name, piece], i) => [name, { index: pieces.length + i, piece }]));
    const place = new THREE.Matrix4();
    const indexOf = (name: string) => movers.get(name)!.index;
    const noteOf = (name: string) => noteOfPlace(store.where!.place, store.where!.copy, name);
    const arrival = (name: string) => this.arrival(name);
    return {
      get copy() {
        return store.where!.copy;
      },
      get brief() {
        return store.brief ?? "";
      },
      log: store,
      notes: { read: (name) => benches.get(noteOf(name)), write: (name, note) => benches.work(noteOf(name), note) },
      move: (name, piece: Piece) => {
        const { index, piece: before } = movers.get(name)!;
        if (piece.asset !== before.asset) batch.reshape(index, piece.asset);
        if (piece.tint !== before.tint) batch.signal(index, piece.tint ?? PLAIN, moving[name]!.isWhole ? UNCUT : 0);
        batch.move(index, standPiece(STANCE, piece));
        movers.set(name, { index, piece });
      },
      pose: (name, spot) => batch.pose(indexOf(name), place.multiplyMatrices(IN_WORLD, spot)),
      signal: (name, color, state) => batch.signal(indexOf(name), color, state),
      show: (name, isShown) => batch.setVisible(indexOf(name), isShown),
      shine: (light, strength) => {
        this.#lamps[light] = { ...this.#lamps[light]!, strength };
      },
      play: (ring, at) => this.#rung.push({ ring, at }),
      offer: (deed) => this.#deeds.push(deed),
      bend: ({ id }, bend) => this.#bends.set(id, bend),
      bar: (gate, isShut) => {
        if (this.#shut.has(gate) === isShut || !gates[gate]) return;
        if (isShut) this.#shut.add(gate);
        else this.#shut.delete(gate);
        this.#solids = this.#collide();
      },
      lay: (footing, piece) => {
        if (this.#footings.get(footing) === (piece ?? NOWHERE)) return;
        this.#footings.set(footing, piece ?? NOWHERE);
        this.#plan = this.#lay();
      },
      sing: (voice, loudness) => this.#voices.sing(voice, loudness),
      breathe: (air, seconds) => {
        if (this.#breath.to !== air) this.#breath = { from: this.air, to: air, seconds, passed: 0 };
      },
      wake: (name) => passage.wake(arrival(name)),
      rest: (name) => passage.rest(name),
      hang: (fixture) => {
        const hook = new THREE.Group().add(fixture.root);
        hook.position.set(STANCE.x, STANCE.y, STANCE.z);
        this.#fixtures.push(fixture);
        this.root.add(hook);
      },
      cast: (key, figure) => this.#cast.set(key, figure),
      inRoom: ({ x, y, z }) => this.toLocal(x, y, z),
      lead: (cat) => (this.cat = cat && { ...cat, ...this.#toWorld([cat.x, cat.y, cat.z]) }),
      shift: passage.shift,
      become: passage.become,
      go: passage.go,
      leave: passage.leave,
    };
  }

  #collide(): ColliderField {
    return new ColliderField([...this.#still, ...Object.entries(this.#setting.gates).flatMap(([name, gate]) => (this.#shut.has(name) ? [collideBlock(gate)] : []))]);
  }

  #lay(): FloorPlan {
    return { ...STANCE, pits: [EVERYWHERE], pieces: [...this.#setting.floors, ...this.#footings.values()] };
  }

  #toWorld([across, up, out]: Vec): { readonly x: number; readonly y: number; readonly z: number } {
    return { x: STANCE.x + across, y: STANCE.y + up, z: STANCE.z + out };
  }
}
