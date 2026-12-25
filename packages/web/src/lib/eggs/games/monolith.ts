import type { Placement } from "../../world/plan.ts";
import { above, type Egg, type EggFrame, type Hud, isNear, type Offer, type Stage } from "../egg.ts";
import { HUM, TAP, WRONG, ZARATHUSTRA } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const { reach: REACH, up: UP } = EGG_SPOTS.monolith_2001;
const SQUARES = [1, 4, 9] as const;
const PAUSE = 0.85;
const FLOATS_FOR = 75;
const LIGHT = 0.16;
const HUMS_EVERY = 14;
const NOTICED_WITHIN = 7;
const TRIP = 6;
const SOULS = 500;

export class Monolith implements Egg {
  readonly #stage: Stage;
  readonly #slab: Placement;
  #offers: readonly Offer[] = [];
  #taps = 0;
  #group = 0;
  #tappedAt = 0;
  #hummedAt = -Infinity;
  #openedAt = -Infinity;
  #clock = 0;
  #echoes: number[] = [];

  constructor(stage: Stage, slab: Placement) {
    [this.#stage, this.#slab] = [stage, slab];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get hud(): Hud | null {
    const left = FLOATS_FOR - (this.#clock - this.#openedAt);
    if (left > 0) return { title: "My God, it's full of stars", lines: [{ text: "Jump" }], bars: [{ label: "Weightless", share: left / FLOATS_FOR, color: "#99ccff" }] };
    return this.#group > 0 || this.#taps > 0 ? { title: SQUARES.slice(0, this.#group).join("  ") || " ", lines: [{ text: "It is listening" }] } : null;
  }

  get bearing(): { readonly gravity: number } {
    return { gravity: this.#clock - this.#openedAt < FLOATS_FOR ? LIGHT : 1 };
  }

  get fx(): { readonly chaos: number } {
    return { chaos: Math.max(0, 1 - (this.#clock - this.#openedAt) / TRIP) };
  }

  step({ clock, you }: EggFrame): void {
    this.#clock = clock;
    if (isNear(you, this.#slab, NOTICED_WITHIN) && clock - this.#hummedAt > HUMS_EVERY && this.#taps === 0) this.#hint(clock);
    for (const echo of this.#echoes.filter((at) => at <= clock)) {
      this.#stage.play(TAP, this.#slab);
      this.#echoes.splice(this.#echoes.indexOf(echo), 1);
    }
    this.#offers = isNear(you, this.#slab, REACH) ? [{ at: above(this.#slab, UP), reach: REACH, verb: "Touch", press: () => this.#tap(clock) }] : [];
    if (this.#taps > 0 && clock - this.#tappedAt > PAUSE) this.#count(clock);
  }

  #hint(clock: number): void {
    this.#hummedAt = clock;
    this.#stage.play(HUM, this.#slab);
    this.#echoes = SQUARES.slice(0, 2).flatMap((count, group) => Array.from({ length: count }, (_, i) => clock + 2.8 + group * 1.4 + i * 0.28));
  }

  #tap(clock: number): void {
    this.#echoes = [];
    this.#taps += 1;
    this.#tappedAt = clock;
    this.#stage.play(TAP, this.#slab);
    this.#stage.burst(above(this.#slab, 1.3), 2, [0x99ccff, 0xffffff]);
  }

  #count(clock: number): void {
    const isRight = this.#taps === SQUARES[this.#group];
    this.#taps = 0;
    if (!isRight) {
      this.#group = 0;
      this.#stage.play(WRONG, this.#slab);
      return;
    }
    this.#group += 1;
    if (this.#group < SQUARES.length) return;
    this.#group = 0;
    this.#openedAt = clock;
    this.#stage.play(ZARATHUSTRA, this.#slab);
    this.#stage.burst(above(this.#slab, 1.5), 34, [0xffffff, 0x99ccff, 0xffe48f]);
    this.#stage.purse.earn(SOULS, this.#slab);
    this.#stage.say("1 : 4 : 9", "And how naive to have imagined that the series ended at this point");
  }
}
