import * as THREE from "three";
import { markPassable } from "../../physics/passable.ts";
import type { Placement } from "../../world/plan.ts";
import { above, awayFrom, type Egg, type EggFrame, type Hud, isNear, type Lot, type Offer, type Passer, type Spot, type Stage } from "../egg.ts";
import { CLANG, DEADLOCK_SOUL, WIN } from "../sounds.ts";

const NOTE = "urn";
const RECORD = "urn-record";
const ROUND = 420;
const RESTS_AT = ["telescope", "bandstand", "monolith_2001", "forrest_gump_case", "sad_keanu_snack"] as const;
const REACH = 1.7;
const CARRIED_UP = 2.15;
const CRADLE = 1;
const PUNCHES = 1.6;
const BEHIND = 0.5;
const HEAVY = 0.78;
const SOULS = 350;
const LIES_FOR = 25;
const GLOW = [0x3ef2e6, 0xf4c430, 0xffa834, 0xffffff] as const;

type Where = { readonly type: "resting"; readonly at: Spot } | { readonly type: "carried"; readonly by: Passer; readonly since: number } | { readonly type: "home" };

export class Urn implements Egg {
  readonly #stage: Stage;
  readonly #altar: Placement;
  readonly #lot: Lot;
  readonly #beam = markPassable(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 26, 10, 1, true), new THREE.MeshBasicMaterial({ color: GLOW[0], transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })), "light");
  readonly #place = new THREE.Matrix4();
  #offers: readonly Offer[] = [];
  #hud: Hud | null = null;
  #isYours = false;
  #at: Spot | null = null;

  constructor(stage: Stage, altar: Placement, lot: Lot) {
    [this.#stage, this.#altar, this.#lot] = [stage, altar, lot];
    stage.root.add(this.#beam);
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get hud(): Hud | null {
    return this.#hud;
  }

  get bearing(): { readonly pace: number } {
    return { pace: this.#isYours ? HEAVY : 1 };
  }

  step(frame: EggFrame): void {
    const { clock, you, others } = frame;
    const round = Math.floor(clock / ROUND);
    const people = you ? [you, ...others] : others;
    const where = this.#read(round, clock, people);
    this.#isYours = where.type === "carried" && where.by.id === you?.id;
    this.#at = where.type === "carried" ? above(where.by, CARRIED_UP) : where.type === "home" ? above(this.#altar, CRADLE) : where.at;
    const bob = where.type === "resting" ? 0.25 + Math.sin(clock * 2) * 0.06 : 0;
    this.#stage.troupe.show("soul_urn", this.#place.makeRotationY(clock * (where.type === "home" ? 0.2 : 0.9)).setPosition(this.#at.x, this.#at.y + bob, this.#at.z));
    this.#beam.visible = where.type !== "home";
    this.#beam.position.set(this.#at.x, this.#at.y + 13.4, this.#at.z);
    this.#offers = [];
    this.#hud = null;
    if (!you || where.type === "home") return;
    if (where.type === "resting") {
      if (isNear(you, where.at, REACH)) this.#offers = [{ at: above(where.at, 1), reach: REACH, verb: "Lift the urn", press: () => this.#write(round, `up:${Math.round(clock)}`) }];
      return;
    }
    if (!this.#isYours) {
      const { by } = where;
      if (isNear(you, by, PUNCHES)) this.#offers = [{ at: above(by, 1.4), reach: PUNCHES, verb: "Knock it out of their hands", press: () => this.#drop(round, by) }];
      return;
    }
    const left = awayFrom(you, this.#altar);
    this.#hud = { title: "Bring the urn to its altar", lines: [{ text: `${Math.round(left)} m to go, anybody may knock it out of your hands` }], bars: [{ label: "Way", share: Math.max(0, 1 - left / 90), color: "#3ef2e6" }] };
    if (isNear(you, this.#altar, REACH + 0.7)) this.#offers = [{ at: above(this.#altar, 2), reach: REACH + 0.7, verb: "Give it to the patron", press: () => this.#deliver(round, clock - where.since, you.name) }];
  }

  fell(): void {
    if (this.#isYours && this.#at) this.#drop(this.#round, this.#at);
  }

  #round = 0;

  #read(round: number, clock: number, people: readonly Passer[]): Where {
    this.#round = round;
    const start = this.#startOf(round);
    const bench = this.#stage.notes.read(NOTE);
    const [when, what, a, b] = bench?.work.split(":") ?? [];
    if (!bench || Number(when) !== round) return { type: "resting", at: start };
    if (what === "home") return { type: "home" };
    if (what === "up") {
      const by = people.find(({ id }) => id === bench.by);
      return by ? { type: "carried", by, since: Number(a) } : { type: "resting", at: start };
    }
    if (clock - bench.at / 1000 > LIES_FOR) return { type: "resting", at: start };
    const [x, z] = [this.#altar.x + Number(a), this.#altar.z + Number(b)];
    return { type: "resting", at: { x, y: this.#lot.groundAt(x, z), z } };
  }

  #startOf(round: number): Spot {
    const rests = RESTS_AT.flatMap((asset) => this.#lot.find(asset) ?? []);
    const { x, y, z, rotY } = rests[round % rests.length]!;
    return { x: x + Math.sin(rotY) * 1.6, y, z: z + Math.cos(rotY) * 1.6 };
  }

  #write(round: number, what: string): void {
    this.#stage.notes.write(NOTE, `${round}:${what}`);
    this.#stage.play(DEADLOCK_SOUL, this.#at!);
    this.#stage.burst(this.#at!, 24, GLOW);
  }

  #drop(round: number, from: Pick<Spot, "x" | "z">): void {
    this.#write(round, `down:${(from.x - this.#altar.x + BEHIND).toFixed(1)}:${(from.z - this.#altar.z + BEHIND).toFixed(1)}`);
    this.#stage.play(CLANG, this.#at!);
  }

  #deliver(round: number, seconds: number, name: string): void {
    const record = Number(this.#stage.notes.read(RECORD)?.work || Infinity);
    if (seconds < record) this.#stage.notes.write(RECORD, seconds.toFixed(1));
    this.#write(round, "home");
    this.#stage.play(WIN, this.#altar);
    this.#stage.purse.earn(SOULS, this.#altar);
    this.#stage.say("SOUL URN DELIVERED", seconds < record ? `${seconds.toFixed(1)} s, the fastest delivery so far, ${name}` : `${seconds.toFixed(1)} s, the record is ${record} s`);
  }

  dispose(): void {
    this.#beam.geometry.dispose();
    this.#beam.material.dispose();
  }
}
