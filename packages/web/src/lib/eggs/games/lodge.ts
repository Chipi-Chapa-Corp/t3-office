import type { Placement } from "../../world/plan.ts";
import { above, type Choice, type Egg, type EggFrame, type Hud, isNear, type Offer, type Stage } from "../egg.ts";
import { LOG_NOTES, WIN, WRONG } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const [log, shrine, sign] = [EGG_SPOTS.twin_peaks_log, EGG_SPOTS.twin_peaks_shrine, EGG_SPOTS.twin_peaks_sign];
const THINGS = ["Coffee", "Cherry pie", "Fire", "The owl"] as const;
const FIRST = 3;
const LAST = 6;
const BETWEEN = 0.75;
const DEPTH = "lodge-depth";
const POPULATION = 51_201;
const NOTE = "population";
const STAYS_RED = 20;
const SOULS = 700;
const DAY = 86_400;

export function songOf(day: number, length: number): readonly number[] {
  let state = (day * 2_654_435_761 + length * 40_503) >>> 0;
  return Array.from({ length }, () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return (state >>> 27) % THINGS.length;
  });
}

export class Lodge implements Egg {
  readonly #stage: Stage;
  readonly #log: Placement | undefined;
  readonly #shrine: Placement | undefined;
  readonly #sign: Placement;
  #offers: readonly Offer[] = [];
  #played: number[] = [];
  #singing: { readonly notes: readonly number[]; readonly from: number; sung: number } | null = null;
  #isAtShrine = false;
  #redUntil = -Infinity;
  #clock = 0;

  constructor(stage: Stage, townSign: Placement, talkingLog: Placement | undefined, coffee: Placement | undefined) {
    [this.#stage, this.#sign, this.#log, this.#shrine] = [stage, townSign, talkingLog, coffee];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get choices(): readonly Choice[] {
    return this.#isAtShrine ? THINGS.map((_, i) => ({ digit: i + 1, press: () => this.#offerUp(i) })) : [];
  }

  get hud(): Hud | null {
    if (this.#singing) return { title: "The log is speaking", lines: [{ text: this.#singing.sung > 0 ? THINGS[this.#singing.notes[this.#singing.sung - 1]!]! : "..." }] };
    return this.#isAtShrine ? { title: "That gum you like is going to come back in style", lines: THINGS.map((name, i) => ({ key: String(i + 1), text: name })), bars: [{ label: "Offered", share: this.#played.length / this.#length, color: "#d8444f" }] } : null;
  }

  get fx(): { readonly wasted: number; readonly chaos: number } {
    const share = Math.max(0, Math.min(1, (this.#redUntil - this.#clock) / 2));
    return { wasted: share * 0.6, chaos: share * 0.35 };
  }

  step({ clock, you }: EggFrame): void {
    this.#clock = clock;
    this.#isAtShrine = this.#shrine !== undefined && isNear(you, this.#shrine, shrine.reach);
    if (!this.#isAtShrine) this.#played = [];
    this.#offers = [
      ...(this.#log && isNear(you, this.#log, log.reach) && !this.#singing ? [{ at: above(this.#log, log.up), reach: log.reach, verb: "Ask the log", press: () => this.#ask() }] : []),
      ...(isNear(you, this.#sign, sign.reach) ? [{ at: above(this.#sign, sign.up), reach: sign.reach, verb: "Read the small print", press: () => this.#count() }] : []),
    ];
    const { notes, from, sung } = this.#singing ?? { notes: [], from: 0, sung: 0 };
    if (!this.#singing || clock < from + sung * BETWEEN) return;
    if (sung === notes.length) {
      this.#singing = null;
      return;
    }
    this.#stage.play(LOG_NOTES[notes[sung]!]!, this.#log!);
    this.#singing.sung += 1;
  }

  get #length(): number {
    return FIRST + Number(this.#stage.memory.read(DEPTH));
  }

  get #song(): readonly number[] {
    return songOf(Math.floor(this.#clock / DAY), this.#length);
  }

  #ask(): void {
    this.#singing = { notes: this.#song.toReversed(), from: this.#clock + 0.6, sung: 0 };
    this.#stage.say("THE LOG LADY", "My log heard it that night. It remembers from the end");
  }

  #offerUp(thing: number): void {
    const song = this.#song;
    this.#stage.play(LOG_NOTES[thing]!, this.#shrine!);
    if (song[this.#played.length] !== thing) {
      this.#played = [];
      this.#stage.play(WRONG, this.#shrine!);
      return this.#stage.say("THE OWLS ARE NOT WHAT THEY SEEM", "And neither is the order. Ask the log once more");
    }
    this.#played.push(thing);
    if (this.#played.length < song.length) return;
    this.#played = [];
    this.#stage.play(WIN, this.#shrine!);
    const isThrough = song.length === LAST;
    this.#stage.memory.write(DEPTH, String(isThrough ? 0 : song.length + 1 - FIRST));
    this.#stage.purse.earn(isThrough ? SOULS : 60 * song.length, this.#shrine!);
    if (!isThrough) return this.#stage.say("DAMN FINE COFFEE", "The log has more to say now, and it is longer");
    this.#redUntil = this.#clock + STAYS_RED;
    this.#stage.notes.write(NOTE, String(this.#visitors + 1));
    this.#stage.say("I'LL SEE YOU AGAIN IN 25 YEARS", "Somebody will have to correct the sign of the town", "wasted");
  }

  get #visitors(): number {
    return Number(this.#stage.notes.read(NOTE)?.work ?? 0);
  }

  #count(): void {
    const visitors = this.#visitors;
    this.#stage.play(LOG_NOTES[0]!, this.#sign);
    this.#stage.say(`POPULATION ${(POPULATION - visitors).toLocaleString("en-US")}`, visitors === 0 ? "Diane, nobody has gone missing here yet" : `Diane, ${visitors} went into the red room and somebody else came out`);
  }
}
