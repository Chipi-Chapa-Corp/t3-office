import { type Bench, type Collider, type Deed as Told, WORLD_SCALE } from "@t3-office/protocol";
import type { Moment as CatMoment } from "../../cat/journey.ts";
import { ColliderField } from "../../colliderField.ts";
import { resolveCircleCollisions } from "../../collisions.ts";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../../people/skeleton.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { collidePieces } from "../../venues/livingVenue.ts";
import type { Deed, Piece, Ring, VenuePack } from "../../venues/venue.ts";
import { type FloorPiece, Floors, type Foothold } from "../../world/floors.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Air, Arrival, Elsewhere, LiveElsewhere, Setting } from "../elsewhere.ts";
import { collideBlock, NOWHERE, STANCE } from "../livingElsewhere.ts";

const DT = 1 / 30;
const PACE = 3.2;
const ARM = 1.3;
const ARRIVED = 0.12;
const YOU = "you";
const EVERYWHERE = { x0: -400, x1: 400, z0: -400, z1: 400 };

export class Rehearsal {
  readonly log: Told[] = [];
  readonly notes = new Map<string, Bench>();
  readonly shown = new Map<string, boolean>();
  readonly pieces = new Map<string, Piece>();
  readonly models = new Set<string>();
  readonly sung = new Map<string, number>();
  readonly lamps = new Map<number, number>();
  readonly played: Ring[] = [];
  air: Air | null = null;
  clock = 1_000;
  isLeft = false;
  cat: CatMoment | null = null;
  wentTo: string | null = null;
  watch: () => void = () => undefined;
  readonly #plan: Elsewhere;
  readonly #copy: string;
  readonly #solidsOf: VenuePack["solids"] | null;
  readonly #lentSolids: VenuePack["solids"];
  #setting!: Setting;
  #shut!: Set<string>;
  #footings!: Map<string, FloorPiece | null>;
  #furniture: readonly Collider[] = [];
  #solids!: ColliderField;
  readonly #body = createSkeleton("");
  readonly #floors = new Floors([], () => 0);
  #running!: ReturnType<Elsewhere["run"]>;
  #offered: Deed[] = [];
  #at: Foothold = { x: 0, z: 0, floor: 1 };
  #turn = 0;
  #speed = 0;
  #seat: string | null = null;
  #held = new Set<string>();

  constructor(plan: Elsewhere, copy: string, brief = "", solidsOf: VenuePack["solids"] | null = null, lentSolids: VenuePack["solids"] = {}) {
    [this.#plan, this.#copy, this.#solidsOf, this.#lentSolids] = [plan, copy, solidsOf, lentSolids];
    this.#raise(brief);
    this.#put(this.#setting.arrivals.start!);
    this.wait(DT);
  }

  #raise(brief: string): void {
    const setting = this.#plan.furnish(brief);
    this.#setting = setting;
    for (const { asset } of [...setting.pieces, ...Object.values(setting.moving)]) this.models.add(asset);
    this.#furniture = this.#solidsOf ? [...collidePieces(STANCE, setting.pieces, this.#solidsOf), ...collidePieces(STANCE, setting.borrowed, this.#lentSolids)] : [];
    this.#shut = new Set(Object.keys(setting.gates));
    this.#footings = new Map(Object.entries(setting.footings));
    this.#collide();
    this.#layFloors();
    const { log } = this;
    const tell = (what: string) => void log.push({ who: YOU, what, at: this.clock * 1000 });
    const live: LiveElsewhere = {
      copy: this.#copy,
      brief,
      log: {
        read: () => log,
        tell,
        restart: (next) => {
          log.splice(0);
          this.#raise(next);
        },
      },
      notes: { read: (name) => this.notes.get(name) ?? null, write: (name, work) => void this.notes.set(name, { id: name, work, by: YOU, at: this.clock * 1000 }) },
      move: (name, piece) => {
        this.pieces.set(name, piece);
        this.models.add(piece.asset);
      },
      show: (name, isShown) => void this.shown.set(name, isShown),
      pose: () => undefined,
      signal: () => undefined,
      shine: (light, strength) => void this.lamps.set(light, strength),
      play: (ring) => void this.played.push(ring),
      bend: (_, bend) => bend(this.#body, bearerBodyOf(gaitBodyOf(this.#body.root, this.#body), this.#body)),
      cast: () => undefined,
      hang: () => undefined,
      inRoom: ({ x, y, z }) => [x - STANCE.x, y - STANCE.y, z - STANCE.z],
      lead: (cat) => void (this.cat = cat),
      breathe: (air) => void (this.air = air),
      offer: (deed) => void this.#offered.push(deed),
      sing: (voice, loudness) => void this.sung.set(voice, loudness),
      bar: (gate, isShut) => {
        if (this.#shut.has(gate) === isShut) return;
        if (isShut) this.#shut.add(gate);
        else this.#shut.delete(gate);
        this.#collide();
      },
      lay: (footing, piece) => {
        this.#footings.set(footing, piece);
        this.#layFloors();
      },
      wake: (arrival) => this.#put(setting.arrivals[arrival]!),
      rest: () => undefined,
      shift: (by) => this.#shift(by),
      become: (_, by) => this.#shift(by),
      go: (place) => void (this.wentTo = place),
      leave: () => void (this.isLeft = true),
    };
    this.#running = this.#plan.run(live);
  }

  get at(): Vec {
    return [this.#at.x - STANCE.x, this.#floors.levelOf(this.#at, this.clock) - STANCE.y, this.#at.z - STANCE.z];
  }

  get verbs(): readonly string[] {
    return this.#within().map(({ verb }) => verb);
  }

  stand(at: Vec): void {
    this.#put({ at, turn: 0 });
    this.#step();
  }

  wait(seconds: number): void {
    for (let left = seconds; left > 0; left -= DT) {
      this.#move(0, 0);
      this.#step();
    }
  }

  sit(seat: string | null): void {
    this.#seat = seat;
    this.#step();
  }

  tap(code: string): void {
    this.#held = new Set([code]);
    this.#step();
    this.#held = new Set();
    this.#step();
  }

  press(verb: string): void {
    const deed = this.#within().find((offered) => offered.verb === verb);
    if (!deed) throw new Error(`Nobody offers "${verb}" at ${this.at.map((part) => part.toFixed(2)).join(", ")}, only ${JSON.stringify(this.verbs)}`);
    deed.press();
    this.#step();
  }

  walk(across: number, out: number, until: () => boolean = () => false): boolean {
    for (let left = 40 / DT; left > 0; left -= 1) {
      const [x, , z] = this.at;
      const away = Math.hypot(across - x, out - z);
      if (until() || away < ARRIVED) break;
      const stride = Math.min(away, PACE * DT);
      this.#turn = Math.atan2(across - x, out - z);
      this.#move(Math.sin(this.#turn) * stride, Math.cos(this.#turn) * stride);
      this.#speed = PACE;
      this.#step();
    }
    this.#speed = 0;
    const [x, , z] = this.at;
    return Math.hypot(across - x, out - z) < ARRIVED;
  }

  #move(across: number, out: number): void {
    const drift = this.#floors.driftOf(this.#at, this.clock);
    const [x, z] = [(this.#at.x + across + drift.x * DT) / WORLD_SCALE, (this.#at.z + out + drift.z * DT) / WORLD_SCALE];
    if (x * WORLD_SCALE === this.#at.x && z * WORLD_SCALE === this.#at.z) return;
    const free = resolveCircleCollisions(x, z, PLAYER_COLLISION_RADIUS, this.#solids.around(x, z), this.#floors.riseOf(this.#at, this.clock));
    this.#at = this.#floors.walk(this.#at, { x: free.x * WORLD_SCALE, z: free.y * WORLD_SCALE }, this.clock);
  }

  #step(): void {
    this.clock += DT;
    this.#offered = [];
    const you = { id: YOU, name: YOU, at: this.at, turn: this.#turn, facing: this.#turn - Math.PI, speed: this.#speed, seat: this.#seat, isYou: true, isSeen: true };
    this.#running.step({ dt: DT, clock: this.clock, hour: 0, day: 0, held: this.#held, beat: (this.clock * 96) / 60, overhead: [], upstairs: [], guests: [you] });
    this.watch();
  }

  #within(): Deed[] {
    const [x, y, z] = this.at;
    const away = ({ at }: Deed) => Math.hypot(at[0] - x, at[2] - z);
    return this.#offered.filter((deed) => away(deed) < ARM && Math.abs(deed.at[1] - y) < 2.2).toSorted((a, b) => away(a) - away(b));
  }

  #collide(): void {
    const { walls, gates } = this.#setting;
    this.#solids = new ColliderField([...this.#furniture, ...[...walls, ...Object.entries(gates).flatMap(([name, gate]) => (this.#shut.has(name) ? [gate] : []))].map(collideBlock)]);
  }

  #layFloors(): void {
    this.#floors.stand({ ...STANCE, pits: [EVERYWHERE], pieces: [...this.#setting.floors, ...[...this.#footings.values()].map((piece) => piece ?? NOWHERE)] });
  }

  #put({ at: [across, up, out], turn }: Arrival): void {
    const [x, z] = [STANCE.x + across, STANCE.z + out];
    this.#at = { x, z, floor: this.#floors.under(x, STANCE.y + up + 0.1, z, this.clock).floor };
    this.#turn = turn;
  }

  #shift([across, up, out]: Vec): void {
    const [x, y, z] = this.at;
    this.#put({ at: [x + across, y + up, z + out], turn: this.#turn });
  }
}
