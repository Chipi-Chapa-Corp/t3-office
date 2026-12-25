import type { Placement } from "../../world/plan.ts";
import { above, type Choice, type Egg, type EggFrame, type Hud, isNear, type Offer, type Stage } from "../egg.ts";
import { PAT, TILL, WRONG } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const SHARES = "shares";
const PUMP = "doge";
const { reach: REACH, up: UP } = EGG_SPOTS.stonks_board;
const BASE = 100;
const FEE = 0.03;
const HISTORY = 90;
const FORESEES = 45;
const WAVES = [[97, 0.24], [41, 0.17], [13.7, 0.09], [5.3, 0.035]] as const;
const PUMPED = { most: 0.5, per: 0.025, fades: 45 } as const;
const PAT_EVERY = 0.62;
const PATS_WITHIN = 0.15;
const WOWS = ["wow", "much rhythm", "very pat", "such paw", "so currency", "many good", "to the moon"] as const;

export const ALMANAC = "almanac-until";

export function priceAt(clock: number, pumps: number, pumpedAt: number): number {
  const drift = WAVES.reduce((sum, [period, size], i) => sum + Math.sin((clock / period) * Math.PI * 2 + i * 1.9) * size, 0);
  const age = clock - pumpedAt;
  const pump = age < 0 ? 0 : Math.min(PUMPED.most, pumps * PUMPED.per) * Math.exp(-age / PUMPED.fades);
  return BASE * Math.exp(drift + pump);
}

export class Exchange implements Egg {
  readonly #stage: Stage;
  readonly #board: Placement | undefined;
  readonly #shrine: Placement | undefined;
  #offers: readonly Offer[] = [];
  #isTrading = false;
  #isPatting = false;
  #clock = 0;
  #combo = 0;
  #wow: string = WOWS[0];
  #lastPat = 0;

  constructor(stage: Stage, board: Placement | undefined, shrine: Placement | undefined) {
    [this.#stage, this.#board, this.#shrine] = [stage, board, shrine];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get choices(): readonly Choice[] {
    return this.#isTrading ? [{ digit: 1, press: () => this.#buy() }, { digit: 2, press: () => this.#sell() }] : [];
  }

  get hud(): Hud | null {
    if (this.#isPatting) return { title: this.#combo === 0 ? "Pat with the tail" : `${this.#combo} ${this.#wow}`, lines: [{ text: "Every good pat pumps the exchange next time somebody looks" }], beats: [0, 1, 2, 3].map((beat) => (beat + 1 - ((this.#clock / PAT_EVERY) % 1)) / 4) };
    if (!this.#isTrading) return null;
    const { price, shares } = this;
    const foresees = Number(this.#stage.memory.read(ALMANAC)) > this.#clock ? FORESEES : 0;
    return {
      title: `${price.toFixed(1)} souls a share`,
      chart: Array.from({ length: HISTORY }, (_, i) => this.#priceAt(this.#clock - HISTORY + foresees + i)),
      lines: [
        { key: "1", text: `Buy for all ${this.#stage.purse.souls} souls` },
        { key: "2", text: `Sell ${shares.toFixed(2)} shares, worth ${Math.floor(shares * price * (1 - FEE))}` },
        ...(foresees ? [{ text: `The almanac shows the next ${FORESEES} s`, isDone: true }] : []),
      ],
    };
  }

  step({ clock, you }: EggFrame): void {
    this.#clock = clock;
    this.#isTrading = this.#board !== undefined && isNear(you, this.#board, REACH);
    this.#isPatting = this.#shrine !== undefined && isNear(you, this.#shrine, REACH);
    if (this.#combo > 0 && clock - this.#lastPat > PAT_EVERY * 1.6) this.#bank();
    this.#offers = this.#shrine && this.#isPatting ? [{ at: above(this.#shrine, UP), reach: REACH, verb: "Pat", press: () => this.#pat() }] : [];
  }

  get price(): number {
    return this.#priceAt(this.#clock);
  }

  get shares(): number {
    return Number(this.#stage.memory.read(SHARES));
  }

  #priceAt(clock: number): number {
    const pump = this.#stage.notes.read(PUMP);
    return pump ? priceAt(clock, Number(pump.work), pump.at / 1000) : priceAt(clock, 0, 0);
  }

  #buy(): void {
    const { souls } = this.#stage.purse;
    if (!this.#stage.purse.spend(souls) || souls === 0) return this.#stage.play(WRONG, this.#board!);
    this.#stage.memory.write(SHARES, String(this.shares + souls / this.price));
    this.#stage.play(TILL, this.#board!);
  }

  #sell(): void {
    const worth = Math.floor(this.shares * this.price * (1 - FEE));
    if (worth === 0) return this.#stage.play(WRONG, this.#board!);
    this.#stage.memory.write(SHARES, "0");
    this.#stage.play(TILL, this.#board!);
    this.#stage.purse.refund(worth, this.#board!);
  }

  #pat(): void {
    const off = Math.abs(this.#clock / PAT_EVERY - Math.round(this.#clock / PAT_EVERY)) * PAT_EVERY;
    this.#stage.play(PAT, this.#shrine!);
    if (off > PATS_WITHIN) return this.#bank();
    this.#combo += 1;
    this.#lastPat = this.#clock;
    this.#wow = WOWS[this.#combo % WOWS.length]!;
    this.#stage.burst(above(this.#shrine!, 1.1), 3, [0xe5b75a, 0x5ce1ff]);
  }

  #bank(): void {
    if (this.#combo >= 4) {
      this.#stage.notes.write(PUMP, String(this.#combo));
      this.#stage.say("MUCH WOW", `${this.#combo} pats in time. Somewhere a chart is going up`);
    }
    this.#combo = 0;
  }
}
