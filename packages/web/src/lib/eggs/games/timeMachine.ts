import * as THREE from "three";
import type { Placement } from "../../world/plan.ts";
import { above, type Choice, type Egg, type EggFrame, type Hud, isNear, type Lot, type Offer, type Spot, type Stage } from "../egg.ts";
import { MUNCH, SHOT, TIME_JUMP, WIN, WRONG } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";
import { ALMANAC } from "./exchange.ts";

const { reach: REACH, up: UP } = EGG_SPOTS.delorean;
const ERAS = [
  { year: 1955, hours: 0.5, says: "Great Scott! The night of the storm" },
  { year: 2015, hours: 0.25, says: "Where we're going, we don't need roads" },
  { year: 1885, hours: 0.8, says: "No petrol for a hundred years in any direction" },
] as const;
const HIDES_AT = ["telescope", "bandstand", "poster_column", "forrest_gump_case", "monolith_2001", "headstone"] as const;
const LASTS = 100;
const TAKES = 1.5;
const FORETELLS_FOR = 420;
const SOULS = 450;
const STRIKES = new Set([10 * 60 + 4, 22 * 60 + 4]);
const STORM = 0.6;
const BLUE = [0x4df4ff, 0xff8c2b, 0xffe46b, 0xffffff] as const;
const FADES_IN = 25;

interface Trip {
  readonly era: number;
  readonly endsAt: number;
  readonly hidden: Spot;
  hasBook: boolean;
}

export class TimeMachine implements Egg {
  readonly #stage: Stage;
  readonly #car: Placement;
  readonly #lot: Lot;
  #offers: readonly Offer[] = [];
  #isFuelled = false;
  #isHere = false;
  #trip: Trip | null = null;
  #clock = 0;

  constructor(stage: Stage, car: Placement, lot: Lot) {
    [this.#stage, this.#car, this.#lot] = [stage, car, lot];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get choices(): readonly Choice[] {
    return this.#isHere && this.#isFuelled && !this.#trip ? ERAS.map((_, i) => ({ digit: i + 1, press: () => this.#jump(i) })) : [];
  }

  get hud(): Hud | null {
    if (this.#trip) {
      const { era, endsAt, hasBook } = this.#trip;
      return { title: String(ERAS[era]!.year), lines: [{ text: "Find the sports almanac", isDone: hasBook }, { text: "Be back at the car in time" }], bars: [{ label: "Before you are erased", share: (endsAt - this.#clock) / LASTS, color: "#4df4ff" }] };
    }
    if (!this.#isHere) return null;
    if (this.#isFuelled) return { title: "1.21 gigawatts. Set the date", lines: ERAS.map(({ year }, i) => ({ key: String(i + 1), text: String(year) })) };
    return { title: "Mr. Fusion is empty", lines: [{ text: "Feed it anything you hold, or bring it lightning" }] };
  }

  get bearing(): { readonly hours: number; readonly head: number } {
    const left = this.#trip ? this.#trip.endsAt - this.#clock : Infinity;
    return { hours: this.#trip ? ERAS[this.#trip.era]!.hours : 0, head: left < FADES_IN ? 0.35 + (0.65 * left) / FADES_IN : 1 };
  }

  get fx(): { readonly golden: number } {
    return { golden: this.#trip?.era === 2 ? 0.45 : 0 };
  }

  step({ clock, clockMinute, rain, you }: EggFrame): void {
    this.#clock = clock;
    this.#isHere = isNear(you, this.#car, REACH);
    this.#offers = [];
    const offer = (verb: string, press: () => void) => (this.#offers = [{ at: above(this.#car, UP), reach: REACH, verb, press }]);
    const trip = this.#trip;
    this.#stage.troupe.show("almanac", trip && !trip.hasBook ? new THREE.Matrix4().makeRotationY(clock).setPosition(trip.hidden.x, trip.hidden.y + 0.9 + Math.sin(clock * 2) * 0.08, trip.hidden.z) : null);
    if (trip) {
      if (!you || clock > trip.endsAt) return this.#erase();
      if (!trip.hasBook && isNear(you, trip.hidden, TAKES)) this.#offers = [{ at: above(trip.hidden, 1.5), reach: TAKES, verb: "Take the almanac", press: () => this.#take(trip) }];
      else if (this.#isHere) offer("Back to the future", () => this.#comeBack(trip));
      return;
    }
    if (!you || !this.#isHere || this.#isFuelled) return;
    const holding = you.holding;
    if (STRIKES.has(clockMinute) || rain > STORM) offer("Hook up the cable", () => this.#fuel(SHOT, "THE LIGHTNING STRIKES", "One point twenty-one gigawatts!"));
    else if (holding) this.#offers = [{ at: above(this.#car, UP), reach: REACH, verb: "Feed Mr. Fusion", isGift: true, press: () => this.#feed(holding) }];
  }

  fell(): void {
    if (this.#trip) this.#trip.hasBook = false;
  }

  #feed(thing: string): void {
    this.#stage.useUp(thing);
    this.#fuel(MUNCH, "MR. FUSION BURPS", "Garbage in, gigawatts out");
  }

  #fuel(sound: typeof SHOT, title: string, subtitle: string): void {
    this.#isFuelled = true;
    this.#stage.play(sound, this.#car);
    this.#stage.burst(above(this.#car, 1.1), 24, BLUE);
    this.#stage.say(title, subtitle);
  }

  #jump(era: number): void {
    const hides = HIDES_AT.flatMap((asset) => this.#lot.find(asset) ?? []);
    const hide = hides[Math.floor(Math.random() * hides.length)]!;
    const turn = Array.from({ length: 8 }, (_, i) => hide.rotY + (i * Math.PI) / 4).find((way) => this.#lot.isFree(hide.x + Math.sin(way) * 1.9, hide.z + Math.cos(way) * 1.9)) ?? hide.rotY;
    const [x, z] = [hide.x + Math.sin(turn) * 1.9, hide.z + Math.cos(turn) * 1.9];
    this.#trip = { era, endsAt: this.#clock + LASTS, hidden: { x, y: this.#lot.groundAt(x, z), z }, hasBook: false };
    this.#isFuelled = false;
    this.#whoosh();
    this.#stage.say(`${ERAS[era]!.year}`, ERAS[era]!.says);
  }

  #take(trip: Trip): void {
    trip.hasBook = true;
    this.#stage.play(WIN, trip.hidden);
    this.#stage.burst(above(trip.hidden, 1), 16, BLUE);
  }

  #comeBack({ hasBook }: Trip): void {
    this.#trip = null;
    this.#whoosh();
    if (!hasBook) return this.#stage.say("BACK, WITH EMPTY HANDS", "The almanac is still out there, and then");
    this.#stage.memory.write(ALMANAC, String(this.#clock + FORETELLS_FOR));
    this.#stage.purse.earn(SOULS, this.#car);
    this.#stage.say("GRAY'S SPORTS ALMANAC", "It knows a little more than sports. Try it where money is made");
  }

  #erase(): void {
    this.#trip = null;
    this.#stage.play(WRONG, this.#car);
    this.#stage.put({ x: this.#car.x + Math.sin(this.#car.rotY + Math.PI / 2) * 2, z: this.#car.z + Math.cos(this.#car.rotY + Math.PI / 2) * 2 });
    this.#stage.fling({ x: 0, y: 3, z: 0 });
    this.#stage.say("ERASED FROM EXISTENCE", "Your photograph is empty. Luckily the car came back for you", "wasted");
  }

  #whoosh(): void {
    this.#stage.play(TIME_JUMP, this.#car, 30);
    this.#stage.burst(above(this.#car, 0.8), 36, BLUE);
  }
}
