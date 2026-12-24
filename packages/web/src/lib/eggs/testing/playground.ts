import type { Bench, Whereabouts } from "@t3-office/protocol";
import * as THREE from "three";
import type { Crowd } from "../../people/crowd.ts";
import { createSkeleton } from "../../people/skeleton.ts";
import type { Placement } from "../../world/plan.ts";
import type { Car, Egg, EggFrame, Flyer, Lot, Passer, Spot, Stage, You } from "../egg.ts";
import { SoulPurse } from "../purse.ts";

const DT = 1 / 60;
const START = 10_000;

export const place = (asset: string, x = 0, z = 0, rotY = 0): Placement => ({ asset, x, y: 0, z, rotY, scale: 1 });

export class Playground {
  readonly said: string[] = [];
  readonly notes = new Map<string, Bench>();
  readonly kept = new Map<string, string>();
  readonly shown = new Map<string, THREE.Vector3>();
  readonly flung: Spot[] = [];
  readonly usedUp: string[] = [];
  faded = 0;
  prepared: string | null = null;
  entered: string | null = null;
  farewell: string | null = null;
  readonly stage: Stage;
  readonly lot: Lot;
  readonly purse: SoulPurse;
  readonly you: { -readonly [Key in keyof You]: You[Key] } = { id: "me", name: "Me", x: 0, y: 0, z: 0, vx: 0, vz: 0, turn: 0, isUp: false, isSeated: false, holding: null };
  others: readonly Passer[] = [];
  flying: readonly Flyer[] = [];
  cars: readonly Car[] = [];
  walls: (x: number, z: number) => boolean = () => false;
  air = { night: 0, rain: 0, clockMinute: 0 };
  clock = START;
  egg!: Egg;
  #writer = "me";
  #rise = 0;

  constructor(placements: readonly Placement[]) {
    this.lot = {
      find: (asset) => placements.find((each) => each.asset === asset),
      all: (asset) => placements.filter((each) => each.asset === asset),
      isFree: (x, z) => !this.walls(x, z),
      groundAt: () => 0,
    };
    const memory = { read: (name: string) => this.kept.get(name) ?? null, write: (name: string, what: string) => void this.kept.set(name, what) };
    const outside = {
      play: () => undefined,
      burst: () => undefined,
      put: ({ x, z }: Pick<Spot, "x" | "z">) => void Object.assign(this.you, { x, z }),
      leap: ({ y }: Spot) => void (this.#rise = y),
      fling: (push: Spot) => {
        this.flung.push(push);
        this.egg.fell?.();
      },
      useUp: (thing: string) => {
        this.usedUp.push(thing);
        this.you.holding = null;
      },
      fade: (_: Placement, gone: number) => void (this.faded = gone),
      beyond: {
        prepare: (place: string) => void (this.prepared = place),
        enter: (place: string, copy: string) => void (this.entered = `${place}:${copy}`),
        takeFarewell: () => {
          const word = this.farewell;
          this.farewell = null;
          return word;
        },
        readNote: ({ place, copy }: Whereabouts, name: string) => this.notes.get(`${place}-${copy}-${name}`) ?? null,
      },
      crowd: { enter: (look: string) => ({ skeleton: createSkeleton(look), leave: () => undefined }) } as unknown as Crowd,
    };
    this.purse = new SoulPurse(memory, () => outside);
    this.stage = {
      ...outside,
      memory,
      purse: this.purse,
      root: new THREE.Group(),
      notes: { read: (name) => this.notes.get(name) ?? null, write: (name, work) => void this.notes.set(name, { id: name, work, by: this.#writer, at: this.clock * 1000 }) },
      troupe: { show: (piece, at) => void (at ? this.shown.set(piece, new THREE.Vector3().setFromMatrixPosition(at)) : this.shown.delete(piece)) },
      say: (title) => void this.said.push(title),
    };
  }

  open<Kind extends Egg>(egg: Kind): Kind {
    this.egg = egg;
    this.wait(DT);
    return egg;
  }

  get verbs(): readonly string[] {
    return this.#near.map(({ verb }) => verb);
  }

  wait(seconds: number, live: (seconds: number) => void = () => undefined): void {
    const until = this.clock + seconds;
    while (this.clock < until - DT / 2) {
      this.clock += DT;
      live(this.clock);
      this.you.x += this.you.vx * DT;
      this.you.z += this.you.vz * DT;
      this.#rise -= 20.5 * (this.egg.bearing?.gravity ?? 1) * DT;
      this.you.y = Math.max(0, this.you.y + this.#rise * DT);
      this.you.isUp = this.you.y > 0;
      if (!this.you.isUp) this.#rise = 0;
      this.egg.step(this.#frame);
    }
  }

  waitUntil(isTrue: () => boolean, most = 200): void {
    const until = this.clock + most;
    while (!isTrue()) {
      if (this.clock > until) throw new Error(`Nothing happened in ${most} s, offered: ${JSON.stringify(this.verbs)}, said: ${this.said.join(" / ")}`);
      this.wait(DT);
    }
  }

  stand(x: number, z: number, turn = this.you.turn): void {
    Object.assign(this.you, { x, z, turn, vx: 0, vz: 0 });
    this.wait(DT);
  }

  press(verb: string): void {
    const offer = this.#near.find((each) => each.verb === verb);
    if (!offer) throw new Error(`Nobody offers "${verb}", only ${JSON.stringify(this.verbs)}`);
    offer.press();
    this.wait(DT);
  }

  choose(digit: number): void {
    const choice = this.egg.choices?.find((each) => each.digit === digit);
    if (!choice) throw new Error(`There is no choice ${digit}`);
    choice.press();
    this.wait(DT);
  }

  as(id: string, act: () => void): void {
    this.#writer = id;
    act();
    this.#writer = "me";
    this.wait(DT);
  }

  get #near() {
    return this.egg.offers.filter(({ at, reach }) => Math.hypot(at.x - this.you.x, at.z - this.you.z) < reach);
  }

  get #frame(): EggFrame {
    return { dt: DT, clock: this.clock, ...this.air, eye: new THREE.Vector3(0, 10, 10), focus: new THREE.Vector3(this.you.x, 0, this.you.z), you: { ...this.you }, others: this.others, flying: this.flying, cars: this.cars };
  }
}
