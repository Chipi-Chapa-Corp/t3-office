import * as THREE from "three";
import type { Placement } from "../../world/plan.ts";
import { above, type Egg, type EggFrame, type Hud, isNear, type Offer, type Stage } from "../egg.ts";
import { CLANG, DEADLOCK_SOUL, WRONG } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const { reach: REACH, up: UP } = EGG_SPOTS.deadlock_trooper;
const RISES = 1.5;
const WIDEST = 0.24;
const NARROWEST = 0.07;
const TIGHTER = 0.016;
const FASTER = 0.94;
const FIRST_RING = 1.5;
const RECORD = "secured";
const GLOW = [0x3ef2e6, 0xff8c2b, 0xffe46b] as const;

export class Trooper implements Egg {
  readonly #stage: Stage;
  readonly #trooper: Placement;
  readonly #place = new THREE.Matrix4();
  #offers: readonly Offer[] = [];
  #struckAt: number | null = null;
  #streak = 0;

  constructor(stage: Stage, trooper: Placement) {
    [this.#stage, this.#trooper] = [stage, trooper];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get hud(): Hud | null {
    if (this.#streak === 0 && this.#struckAt === null) return null;
    return { title: `${this.#streak} souls in a row`, lines: [{ text: "Shoot when the ring closes on the orb" }, { text: `Your best is ${Number(this.#stage.memory.read(RECORD))}` }] };
  }

  step({ clock, you }: EggFrame): void {
    const { troupe } = this.#stage;
    const isHere = isNear(you, this.#trooper, REACH);
    if (!isHere) [this.#struckAt, this.#streak] = [null, 0];
    const up = above(this.#trooper, UP);
    this.#offers = !isHere ? [] : this.#struckAt === null ? [{ at: up, reach: REACH, verb: "Land the last hit", press: () => this.#strike(clock) }] : [{ at: above(up, 1), reach: REACH, verb: "Secure the soul", press: () => this.#shoot(clock) }];
    const flight = this.#flight;
    const share = this.#struckAt === null ? 0 : (clock - this.#struckAt) / flight;
    if (share > 1 + this.#window / flight) this.#lose("The other lane shot it first");
    if (this.#struckAt === null) {
      troupe.show("soul_orb", null);
      troupe.show("soul_ring", null);
      return;
    }
    const orb = above(this.#trooper, 0.9 + share * 1.1);
    const size = 0.13 + FIRST_RING * Math.max(0, 1 - share);
    troupe.show("soul_orb", this.#place.makeRotationY(clock * 3).setPosition(orb.x, orb.y, orb.z));
    troupe.show("soul_ring", this.#place.makeRotationY(this.#trooper.rotY).scale(new THREE.Vector3(size, size, size)).setPosition(orb.x, orb.y, orb.z));
  }

  get #flight(): number {
    return Math.max(0.55, RISES * FASTER ** this.#streak);
  }

  get #window(): number {
    return Math.max(NARROWEST, WIDEST - this.#streak * TIGHTER);
  }

  #strike(clock: number): void {
    this.#struckAt = clock;
    this.#stage.play(CLANG, this.#trooper);
  }

  #shoot(clock: number): void {
    if (Math.abs(clock - this.#struckAt! - this.#flight) > this.#window) return this.#lose("Denied. Too eager");
    this.#struckAt = null;
    this.#streak += 1;
    this.#stage.play(DEADLOCK_SOUL, this.#trooper);
    this.#stage.burst(above(this.#trooper, 2), 14, GLOW);
    this.#stage.purse.earn(10 * this.#streak, this.#trooper);
    if (this.#streak > Number(this.#stage.memory.read(RECORD))) this.#stage.memory.write(RECORD, String(this.#streak));
  }

  #lose(why: string): void {
    this.#stage.play(WRONG, this.#trooper);
    this.#stage.say("SOUL DENIED", `${why}. ${this.#streak} in a row`);
    [this.#struckAt, this.#streak] = [null, 0];
  }
}
