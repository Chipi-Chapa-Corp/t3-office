import type { Placement } from "../../world/plan.ts";
import { above, type Choice, type Egg, type EggFrame, type Hud, isNear, type Offer, type Stage } from "../egg.ts";
import { ANGELIC_CHOIR, TICK, TUMBLER, WRONG } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const { reach: REACH, up: UP } = EGG_SPOTS.pulp_briefcase;
const CODE = [6, 6, 6] as const;
const TRIES = 3;
const SHINES_FOR = 60;
const LUCK = 2;
const GOLD = [0xffdd57, 0xfff4b8, 0xf59e0b] as const;

const shuffled = (): number[] => CODE.map((digit) => (digit + 1 + Math.floor(Math.random() * 9)) % 10);

export class Safe implements Egg {
  readonly #stage: Stage;
  readonly #case: Placement;
  readonly #setLuck: (luck: number) => void;
  #offers: readonly Offer[] = [];
  #wheels = shuffled();
  #tries = TRIES;
  #isHere = false;
  #opened = -Infinity;
  #clock = 0;

  constructor(stage: Stage, briefcase: Placement, setLuck: (luck: number) => void) {
    [this.#stage, this.#case, this.#setLuck] = [stage, briefcase, setLuck];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get choices(): readonly Choice[] {
    return this.#isHere && !this.#isOpen ? this.#wheels.map((_, wheel) => ({ digit: wheel + 1, press: () => this.#turn(wheel) })) : [];
  }

  get hud(): Hud | null {
    if (this.#isOpen) return { title: "Yeah, we happy", bars: [{ label: "Souls count double", share: 1 - (this.#clock - this.#opened) / SHINES_FOR, color: "#ffdd57" }] };
    return this.#isHere ? { title: this.#wheels.join("  "), lines: [...["Left", "Middle", "Right"].map((wheel, i) => ({ key: String(i + 1), text: `${wheel} wheel` })), { text: `${this.#tries} tries before it scrambles. Listen to the wheels` }] } : null;
  }

  get fx(): { readonly golden: number } {
    return { golden: Math.max(0, Math.min(1, 1 - (this.#clock - this.#opened - 4) / 2)) * (this.#isOpen ? 1 : 0) };
  }

  step({ clock, you }: EggFrame): void {
    this.#clock = clock;
    this.#isHere = isNear(you, this.#case, REACH);
    this.#setLuck(this.#isOpen ? LUCK : 1);
    this.#offers = this.#isHere && !this.#isOpen ? [{ at: above(this.#case, UP), reach: REACH, verb: "Try the latch", press: () => this.#try() }] : [];
  }

  get #isOpen(): boolean {
    return this.#clock - this.#opened < SHINES_FOR;
  }

  #turn(wheel: number): void {
    this.#wheels[wheel] = (this.#wheels[wheel]! + 1) % 10;
    this.#stage.play(this.#wheels[wheel] === CODE[wheel] ? TUMBLER : TICK, this.#case);
  }

  #try(): void {
    if (this.#wheels.every((digit, wheel) => digit === CODE[wheel])) {
      this.#opened = this.#clock;
      [this.#wheels, this.#tries] = [shuffled(), TRIES];
      this.#stage.play(ANGELIC_CHOIR, this.#case);
      this.#stage.burst(above(this.#case, 1), 28, GOLD);
      this.#stage.say("THE BRIEFCASE", "Vincent, we happy? Yeah, we happy.");
      return;
    }
    this.#tries -= 1;
    this.#stage.play(WRONG, this.#case);
    if (this.#tries > 0) return;
    [this.#wheels, this.#tries] = [shuffled(), TRIES];
    this.#stage.say("SCRAMBLED", "Whoever built this lock wanted it to be heard, not guessed");
  }
}
