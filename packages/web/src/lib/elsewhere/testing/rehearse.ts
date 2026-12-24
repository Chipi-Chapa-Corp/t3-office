import { type Collider, type Deed as Told, WORLD_SCALE } from "@t3-office/protocol";
import { ColliderField } from "../../colliderField.ts";
import { resolveCircleCollisions } from "../../collisions.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import type { Deed, Piece } from "../../venues/venue.ts";
import { type FloorPiece, Floors, type Foothold } from "../../world/floors.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Arrival, Elsewhere, LiveElsewhere, Setting } from "../elsewhere.ts";
import { collideBlock, STANCE } from "../livingElsewhere.ts";

const DT = 1 / 30;
const PACE = 3.2;
const ARM = 1.3;
const ARRIVED = 0.12;
const YOU = "you";
const EVERYWHERE = { x0: -400, x1: 400, z0: -400, z1: 400 };

export class Rehearsal {
  readonly log: Told[] = [];
  readonly shown = new Map<string, boolean>();
  readonly pieces = new Map<string, Piece>();
  readonly sung = new Map<string, number>();
  clock = 1_000;
  isLeft = false;
  wentTo: string | null = null;
  readonly #setting: Setting;
  readonly #furniture: readonly Collider[];
  readonly #shut: Set<string>;
  readonly #footings: Map<string, FloorPiece | null>;
  readonly #floors = new Floors([], () => 0);
  readonly #running: ReturnType<Elsewhere["run"]>;
  #offered: Deed[] = [];
  #at: Foothold = { x: 0, z: 0, floor: 1 };
  #turn = 0;
  #speed = 0;

  constructor(plan: Elsewhere, copy: string, brief = "", furniture: readonly Collider[] = []) {
    const setting = plan.furnish(brief);
    this.#furniture = furniture;
    this.#setting = setting;
    this.#shut = new Set(Object.keys(setting.gates));
    this.#footings = new Map(Object.entries(setting.footings));
    this.#layFloors();
    const { log } = this;
    const tell = (what: string) => void log.push({ who: YOU, what, at: this.clock * 1000 });
    const live: LiveElsewhere = {
      copy,
      brief,
      log: { read: () => log, tell, restart: () => log.splice(0) },
      notes: { read: () => null, write: () => undefined },
      move: (name, piece) => void this.pieces.set(name, piece),
      show: (name, isShown) => void this.shown.set(name, isShown),
      pose: () => undefined,
      signal: () => undefined,
      shine: () => undefined,
      play: () => undefined,
      bend: () => undefined,
      cast: () => undefined,
      inRoom: ({ x, y, z }) => [x - STANCE.x, y - STANCE.y, z - STANCE.z],
      breathe: () => undefined,
      offer: (deed) => void this.#offered.push(deed),
      sing: (voice, loudness) => void this.sung.set(voice, loudness),
      bar: (gate, isShut) => void (isShut ? this.#shut.add(gate) : this.#shut.delete(gate)),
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
    this.#put(setting.arrivals.start!);
    this.#running = plan.run(live);
    this.wait(DT);
  }

  get at(): Vec {
    return [this.#at.x - STANCE.x, this.#floors.levelOf(this.#at, this.clock) - STANCE.y, this.#at.z - STANCE.z];
  }

  get verbs(): readonly string[] {
    return this.#within().map(({ verb }) => verb);
  }

  wait(seconds: number): void {
    for (let left = seconds; left > 0; left -= DT) this.#step();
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
      const [toX, toZ] = [this.#at.x + Math.sin(this.#turn) * stride, this.#at.z + Math.cos(this.#turn) * stride];
      const solids = this.#solids().around(toX / WORLD_SCALE, toZ / WORLD_SCALE);
      const free = resolveCircleCollisions(toX / WORLD_SCALE, toZ / WORLD_SCALE, PLAYER_COLLISION_RADIUS, solids, this.#floors.riseOf(this.#at, this.clock));
      this.#at = this.#floors.walk(this.#at, { x: free.x * WORLD_SCALE, z: free.y * WORLD_SCALE }, this.clock);
      this.#speed = PACE;
      this.#step();
    }
    this.#speed = 0;
    const [x, , z] = this.at;
    return Math.hypot(across - x, out - z) < ARRIVED;
  }

  #step(): void {
    this.clock += DT;
    this.#offered = [];
    const you = { id: YOU, name: YOU, at: this.at, turn: this.#turn, facing: this.#turn, speed: this.#speed, seat: null, isYou: true };
    this.#running.step({ dt: DT, clock: this.clock, hour: 0, day: 0, held: new Set(), beat: (this.clock * 96) / 60, overhead: [], upstairs: [], guests: [you] });
  }

  #within(): Deed[] {
    const [x, y, z] = this.at;
    return this.#offered.filter(({ at }) => Math.hypot(at[0] - x, at[2] - z) < ARM && Math.abs(at[1] - y) < 2.2);
  }

  #solids(): ColliderField {
    const { walls, gates } = this.#setting;
    return new ColliderField([...this.#furniture, ...[...walls, ...Object.entries(gates).flatMap(([name, gate]) => (this.#shut.has(name) ? [gate] : []))].map(collideBlock)]);
  }

  #layFloors(): void {
    this.#floors.stand({ ...STANCE, pits: [EVERYWHERE], pieces: [...this.#setting.floors, ...[...this.#footings.values()].filter((piece) => piece !== null)] });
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
