import * as THREE from "three";
import type { Placement } from "../../world/plan.ts";
import { above, awayFrom, type Egg, type EggFrame, headingTo, type Hud, isNear, type Lot, type Offer, type Spot, type Stage, type You } from "../egg.ts";
import { turnBetween } from "../../gait3d.ts";
import { GIGGLE, POP, SHRIEK, WIN } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const { reach: REACH, up: UP } = EGG_SPOTS.red_balloon_grate;
const BALLOONS = 3;
const COMES_AT = 11;
const CREEPS = [2.6, 3.4, 4.4] as const;
const SEEN_WITHIN = 1.25;
const POPS = 1.5;
const CATCHES = 0.95;
const GIGGLES_EVERY = 3.2;
const SOULS = 400;
const REDS = [0xd92626, 0xff6b6b] as const;

export class Drain implements Egg {
  readonly #stage: Stage;
  readonly #lot: Lot;
  readonly #grate: Placement;
  #offers: readonly Offer[] = [];
  #balloon: Spot | null = null;
  #popped = 0;
  #giggledAt = 0;

  constructor(stage: Stage, grate: Placement, lot: Lot) {
    [this.#stage, this.#grate, this.#lot] = [stage, grate, lot];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get hud(): Hud | null {
    return this.#balloon && { title: "Do not turn your back", lines: [{ text: "It moves when you do not face it" }, { text: `Walk up to it and pop it, ${this.#popped} of ${BALLOONS}` }] };
  }

  get fx(): { readonly wasted: number } {
    return { wasted: this.#balloon ? 0.25 : 0 };
  }

  step({ clock, dt, you }: EggFrame): void {
    this.#offers = [];
    if (!this.#balloon) {
      if (isNear(you, this.#grate, REACH)) this.#offers = [{ at: above(this.#grate, UP), reach: REACH, verb: "Look inside", press: () => this.#look(you) }];
      this.#stage.troupe.show("red_balloon", null);
      return;
    }
    if (!you) return;
    const isFaced = Math.abs(turnBetween(you.turn, headingTo(you, this.#balloon))) < SEEN_WITHIN;
    if (!isFaced) {
      const heading = headingTo(this.#balloon, you);
      const pace = CREEPS[this.#popped]! * dt;
      const [x, z] = [this.#balloon.x + Math.sin(heading) * pace, this.#balloon.z + Math.cos(heading) * pace];
      this.#balloon = { x, y: this.#lot.groundAt(x, z), z };
    }
    if (clock - this.#giggledAt > GIGGLES_EVERY) {
      this.#giggledAt = clock;
      this.#stage.play(GIGGLE, above(this.#balloon, 1), 30);
    }
    const { x, y, z } = this.#balloon;
    const sway = isFaced ? 0.02 : 0.12;
    this.#stage.troupe.show("red_balloon", new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.sin(clock * 1.7) * sway, clock * 0.3, Math.cos(clock * 1.3) * sway)).setPosition(x, y + 0.25, z));
    if (isFaced && isNear(you, this.#balloon, POPS)) this.#offers = [{ at: above(this.#balloon, 1.8), reach: POPS, verb: "Pop it", press: () => this.#pop(you) }];
    else if (!isFaced && awayFrom(you, this.#balloon) < CATCHES) this.#catch(you);
  }

  fell(): void {
    [this.#balloon, this.#popped] = [null, 0];
  }

  #look(you: You): void {
    this.#popped = 0;
    this.#stage.play(GIGGLE, this.#grate);
    this.#stage.say("HIYA, GEORGIE", "Do you want your balloon?");
    this.#float(you);
  }

  #float(you: You): void {
    const behind = you.turn + Math.PI;
    const [x, z] = [you.x + Math.sin(behind) * COMES_AT, you.z + Math.cos(behind) * COMES_AT];
    this.#balloon = { x, y: this.#lot.groundAt(x, z), z };
  }

  #pop(you: You): void {
    this.#stage.play(POP, above(this.#balloon!, 1.4));
    this.#stage.burst(above(this.#balloon!, 1.4), 22, REDS);
    this.#popped += 1;
    if (this.#popped < BALLOONS) return this.#float(you);
    this.fell();
    this.#stage.play(WIN, you);
    this.#stage.purse.earn(SOULS, you);
    this.#stage.say("THE LOSERS CLUB", "It is only a clown if you are afraid of it");
  }

  #catch(you: You): void {
    const heading = headingTo(this.#balloon!, you);
    this.#stage.play(SHRIEK, you);
    this.#stage.burst(above(you, 1), 26, REDS);
    this.#stage.fling({ x: Math.sin(heading) * 6, y: 3.8, z: Math.cos(heading) * 6 });
    this.#stage.say("WE ALL FLOAT DOWN HERE", "You looked away", "wasted");
    this.fell();
  }
}
