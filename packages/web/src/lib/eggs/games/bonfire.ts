import * as THREE from "three";
import type { Placement } from "../../world/plan.ts";
import { above, awayFrom, type Choice, type Egg, type EggFrame, type Hud, isNear, type Offer, type Spot, type Stage, type You } from "../egg.ts";
import { BONFIRE_LIT, SOUL_GAINED, WRONG } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const NOTE = "bonfire";
const STRIDES = "strides";
const BURNS_FOR = 1800;
const FLAMES = [0xff8b2e, 0xffdc6b, 0xff4518, 0xfff5d6] as const;
const FLAME_EVERY = 0.09;
const { reach: REACH, up: UP } = EGG_SPOTS.dark_souls_bonfire;
const LONGEST_STRIDE = 5;
const FIRST_STRIDE = 400;
const PER_STRIDE = 0.05;
const LIES_FOR = 2.6;
const TOUCHES = 1.1;
const BESIDE = 1.5;

interface Stain {
  readonly at: Spot;
  readonly souls: number;
  isLeft: boolean;
}

export class Bonfire implements Egg {
  readonly #stage: Stage;
  readonly #fire: Placement;
  #offers: readonly Offer[] = [];
  #isBurning = false;
  #sinceFlame = 0;
  #isResting = false;
  #hasRested = false;
  #wakesAt: number | null = null;
  #stain: Stain | null = null;
  #frame: EggFrame | null = null;
  readonly #mark = new THREE.Matrix4();

  constructor(stage: Stage, fire: Placement) {
    [this.#stage, this.#fire] = [stage, fire];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get choices(): readonly Choice[] {
    return this.#isResting && this.#strides < LONGEST_STRIDE ? [{ digit: 1, press: () => this.#lengthen() }] : [];
  }

  get hud(): Hud | null {
    if (this.#isResting) {
      const strides = this.#strides;
      return {
        title: `${this.#stage.purse.souls} souls`,
        lines: [
          strides < LONGEST_STRIDE ? { key: "1", text: `Longer stride for ${this.#price} souls` } : { text: "Your stride cannot grow any longer", isDone: true },
          { text: "Whoever rests here wakes up here", isDone: true },
        ],
        bars: [{ label: "Stride", share: strides / LONGEST_STRIDE, color: "#f8d47c" }],
      };
    }
    return this.#stain ? { title: `${this.#stain.souls} souls lie where you fell`, lines: [{ text: "Touch the mark before you fall again" }] } : null;
  }

  get bearing(): { readonly pace: number } {
    return { pace: 1 + this.#strides * PER_STRIDE };
  }

  step(frame: EggFrame): void {
    this.#frame = frame;
    const { clock, dt, you } = frame;
    const lit = this.#stage.notes.read(NOTE);
    this.#isBurning = lit !== null && clock - lit.at / 1000 < BURNS_FOR;
    this.#sinceFlame += dt;
    if (this.#isBurning && this.#sinceFlame > FLAME_EVERY && awayFrom(frame.focus, this.#fire) < 30) {
      this.#sinceFlame = 0;
      this.#stage.burst(above(this.#fire, 0.25), 1, FLAMES);
    }
    const isHere = isNear(you, this.#fire, REACH);
    this.#isResting &&= isHere;
    this.#offers = isHere && !this.#isResting ? [{ at: above(this.#fire, UP), reach: REACH, verb: this.#isBurning ? "Rest" : "Kindle", press: () => (this.#isBurning ? this.#rest() : this.#kindle()) }] : [];
    if (this.#wakesAt !== null && clock > this.#wakesAt) this.#wake();
    if (this.#stain) this.#mourn(this.#stain, you);
    this.#stage.troupe.show("blood_stain", this.#stain ? this.#mark.makeRotationY(clock * 0.4).setPosition(this.#stain.at.x, this.#stain.at.y + 0.02, this.#stain.at.z) : null);
  }

  fell(): void {
    const { purse, say } = this.#stage;
    const you = this.#frame?.you;
    if (!you || this.#wakesAt !== null) return;
    const lost = purse.souls;
    purse.spend(lost);
    this.#stain = lost > 0 ? { at: { x: you.x, y: you.y, z: you.z }, souls: lost, isLeft: false } : null;
    if (!this.#hasRested) return;
    this.#wakesAt = this.#frame!.clock + LIES_FOR;
    say("YOU DIED", lost > 0 ? `${lost} souls stay where you fell` : "There was nothing left to lose", "wasted");
  }

  get #strides(): number {
    return Number(this.#stage.memory.read(STRIDES));
  }

  get #price(): number {
    return FIRST_STRIDE * 2 ** this.#strides;
  }

  #kindle(): void {
    this.#stage.notes.write(NOTE, "lit");
    this.#stage.play(BONFIRE_LIT, this.#fire);
    this.#stage.burst(above(this.#fire, 0.5), 32, FLAMES);
    this.#stage.say("BONFIRE LIT", "It burns for everybody, for a while", "bonfire");
  }

  #rest(): void {
    [this.#isResting, this.#hasRested] = [true, true];
    this.#stage.play(SOUL_GAINED, this.#fire);
  }

  #lengthen(): void {
    const strides = this.#strides;
    if (!this.#stage.purse.spend(this.#price)) {
      this.#stage.play(WRONG, this.#fire);
      return;
    }
    this.#stage.memory.write(STRIDES, String(strides + 1));
    this.#stage.play(BONFIRE_LIT, this.#fire);
    this.#stage.burst(above(this.#fire, 0.8), 24, FLAMES);
  }

  #mourn(stain: Stain, you: You | null): void {
    const isThere = isNear(you, stain.at, TOUCHES);
    stain.isLeft ||= !isThere;
    if (!isThere || !stain.isLeft) return;
    this.#stain = null;
    this.#stage.purse.refund(stain.souls, stain.at);
    this.#stage.say("SOULS RETRIEVED", `${stain.souls} of your own came back to you`, "bonfire");
  }

  #wake(): void {
    this.#wakesAt = null;
    this.#stage.put({ x: this.#fire.x + Math.sin(this.#fire.rotY) * BESIDE, z: this.#fire.z + Math.cos(this.#fire.rotY) * BESIDE });
    this.#stage.play(BONFIRE_LIT, this.#fire);
  }
}
