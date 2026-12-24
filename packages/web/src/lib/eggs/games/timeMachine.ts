import * as THREE from "three";
import { TIME_MACHINE } from "../../motoring/homes.ts";
import { type Placement, toWorldSpot } from "../../world/plan.ts";
import { above, type Car, type Choice, type Egg, type EggFrame, type Hud, isNear, type Lot, type Offer, type Spot, type Stage, type You } from "../egg.ts";
import { FireTrail } from "../fireTrail.ts";
import { GLITCH, MUNCH, SHOT, TIME_JUMP, WIN, WRONG } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";
import { ALMANAC } from "./exchange.ts";

const { reach: REACH, up: UP } = EGG_SPOTS.skid_marks;
const ERAS = [
  { year: 1955, hours: 0.5, says: "Great Scott! The night of the storm" },
  { year: 2015, hours: 0.25, says: "Where we're going, we don't need roads" },
  { year: 1885, hours: 0.8, says: "No petrol for a hundred years in any direction" },
] as const;
const HIDES_AT = ["telescope", "bandstand", "poster_column", "forrest_gump_case", "monolith_2001", "headstone"] as const;
const LASTS = 150;
const TAKES = 1.5;
const FORETELLS_FOR = 420;
const SOULS = 900;
const STRIKES = new Set([10 * 60 + 4, 22 * 60 + 4]);
const STORM = 0.6;
const BLUE = [0x4df4ff, 0xff8c2b, 0xffe46b, 0xffffff] as const;
const FADES_IN = 25;
export const JUMPS_AT = 20.5;
const MILES = 88 / JUMPS_AT;
const REACTOR = -2.3;
const NOSE = 2.4;
const ARCS = { from: 0.72, every: 0.11 } as const;
const HOLDS_FOR = 0.7;
const FLASHES_FOR = 0.5;
const TRAIL = "time-trail";

const aheadOf = ({ x, z, yaw }: Car, out: number) => toWorldSpot({ x, z, rotY: yaw }, 0, out);

interface Trip {
  readonly era: number;
  readonly endsAt: number;
  readonly hidden: Spot;
  hasBook: boolean;
}

export class TimeMachine implements Egg {
  readonly #stage: Stage;
  readonly #home: Placement;
  readonly #lot: Lot;
  readonly #trail = new FireTrail();
  #offers: readonly Offer[] = [];
  #era = 0;
  #isFuelled = false;
  #isNear = false;
  #car: Car | null = null;
  #you: You | null = null;
  #trip: Trip | null = null;
  #held = 0;
  #arcedAt = 0;
  #jumpedAt = -Infinity;
  #clock = 0;

  constructor(stage: Stage, home: Placement, lot: Lot) {
    [this.#stage, this.#home, this.#lot] = [stage, home, lot];
    stage.root.add(this.#trail.mesh);
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get choices(): readonly Choice[] {
    return this.#car?.isYours && this.#isFuelled && !this.#trip ? ERAS.map((_, i) => ({ digit: i + 1, isAtWheel: true, press: () => this.#dial(i) })) : [];
  }

  get hud(): Hud | null {
    const isDriving = this.#car?.isYours === true;
    const speed = { label: `${Math.round(this.#pace * MILES)} of 88 miles per hour`, share: this.#pace / JUMPS_AT, color: "#4df4ff" };
    if (this.#trip) {
      const { era, endsAt, hasBook } = this.#trip;
      return {
        title: String(ERAS[era]!.year),
        lines: [{ text: "Find the sports almanac", isDone: hasBook }, { text: "Drive the car back at 88 miles per hour" }],
        bars: [{ label: "Before you are erased", share: (endsAt - this.#clock) / LASTS, color: "#ff8c2b" }, ...(isDriving ? [speed] : [])],
      };
    }
    if (isDriving && this.#isFuelled) return { title: `Destination: ${ERAS[this.#era]!.year}`, lines: ERAS.flatMap(({ year }, i) => (i === this.#era ? [] : [{ key: String(i + 1), text: String(year) }])), bars: [speed] };
    return isDriving || this.#isNear ? { title: "1.21 gigawatts are missing", lines: [{ text: "Feed the reactor behind the car anything you hold" }, { text: "Or bring it a thunderstorm" }] } : null;
  }

  get bearing(): { readonly hours: number; readonly head: number } {
    const left = this.#trip ? this.#trip.endsAt - this.#clock : Infinity;
    return { hours: this.#trip ? ERAS[this.#trip.era]!.hours : 0, head: left < FADES_IN ? 0.35 + (0.65 * left) / FADES_IN : 1 };
  }

  get fx(): { readonly golden: number; readonly chaos: number } {
    return { golden: this.#trip?.era === 2 ? 0.45 : 0, chaos: Math.max(0, 1 - (this.#clock - this.#jumpedAt) / FLASHES_FOR) };
  }

  step({ clock, clockMinute, rain, dt, you, cars }: EggFrame): void {
    [this.#clock, this.#you] = [clock, you];
    this.#car = cars.find(({ id }) => id === TIME_MACHINE) ?? null;
    this.#burn();
    this.#offers = [];
    const [car, trip] = [this.#car, this.#trip];
    this.#stage.troupe.show("almanac", trip && !trip.hasBook ? new THREE.Matrix4().makeRotationY(clock).setPosition(trip.hidden.x, trip.hidden.y + 0.9 + Math.sin(clock * 2) * 0.08, trip.hidden.z) : null);
    if (trip && clock > trip.endsAt) return this.#erase();
    if (trip && !trip.hasBook && isNear(you, trip.hidden, TAKES)) this.#offers = [{ at: above(trip.hidden, 1.5), reach: TAKES, verb: "Take the almanac", press: () => this.#take(trip) }];
    if (!car) return;
    const reactor = { ...aheadOf(car, REACTOR), y: car.y };
    this.#isNear = !this.#isFuelled && !trip && isNear(you, reactor, REACH);
    if (this.#isNear) this.#offerFuel(reactor, you!.holding, STRIKES.has(clockMinute) || rain > STORM);
    if (car.isYours && (trip || this.#isFuelled)) this.#race(car, dt);
    else this.#held = 0;
  }

  fell(): void {
    if (this.#trip) this.#trip.hasBook = false;
  }

  get #pace(): number {
    return Math.max(0, this.#car?.speed ?? 0);
  }

  #offerFuel(reactor: Spot, holding: string | null, isStormy: boolean): void {
    const at = above(reactor, UP);
    if (holding) this.#offers = [{ at, reach: REACH, verb: "Feed Mr. Fusion", isGift: true, press: () => this.#feed(holding, reactor) }];
    else if (isStormy) this.#offers = [{ at, reach: REACH, verb: "Hook up the cable", press: () => this.#fuel(SHOT, reactor, "THE LIGHTNING STRIKES", "One point twenty-one gigawatts!") }];
  }

  #feed(thing: string, reactor: Spot): void {
    this.#stage.useUp(thing);
    this.#fuel(MUNCH, reactor, "MR. FUSION BURPS", "Garbage in, gigawatts out. Now find a long road");
  }

  #fuel(sound: typeof SHOT, reactor: Spot, title: string, subtitle: string): void {
    this.#isFuelled = true;
    this.#stage.play(sound, reactor);
    this.#stage.burst(above(reactor, 1.1), 24, BLUE);
    this.#stage.say(title, subtitle);
  }

  #dial(era: number): void {
    this.#era = era;
    this.#stage.play(GLITCH, this.#car!);
  }

  #race(car: Car, dt: number): void {
    this.#held = this.#pace >= JUMPS_AT ? this.#held + dt : 0;
    if (this.#pace > JUMPS_AT * ARCS.from && this.#clock - this.#arcedAt > ARCS.every) {
      this.#arcedAt = this.#clock;
      this.#stage.burst({ ...aheadOf(car, NOSE), y: car.y + 0.6 }, this.#held > 0 ? 7 : 3, BLUE);
    }
    if (this.#held < HOLDS_FOR) return;
    this.#held = 0;
    this.#jumpedAt = this.#clock;
    this.#stage.play(TIME_JUMP, car, 60);
    this.#stage.burst({ ...aheadOf(car, NOSE), y: car.y + 0.8 }, 40, BLUE);
    this.#stage.notes.write(TRAIL, [car.x - this.#home.x, car.y - this.#home.y, car.z - this.#home.z, car.yaw].map((part) => part.toFixed(2)).join(":"));
    if (this.#trip) this.#comeBack(this.#trip);
    else this.#leave();
  }

  #leave(): void {
    const { year, says } = ERAS[this.#era]!;
    const hides = HIDES_AT.flatMap((asset) => this.#lot.find(asset) ?? []);
    const hide = hides[Math.floor(Math.random() * hides.length)]!;
    const turn = Array.from({ length: 8 }, (_, i) => hide.rotY + (i * Math.PI) / 4).find((way) => this.#lot.isFree(hide.x + Math.sin(way) * 1.9, hide.z + Math.cos(way) * 1.9)) ?? hide.rotY;
    const [x, z] = [hide.x + Math.sin(turn) * 1.9, hide.z + Math.cos(turn) * 1.9];
    this.#trip = { era: this.#era, endsAt: this.#clock + LASTS, hidden: { x, y: this.#lot.groundAt(x, z), z }, hasBook: false };
    this.#isFuelled = false;
    this.#stage.say(String(year), says);
  }

  #take(trip: Trip): void {
    trip.hasBook = true;
    this.#stage.play(WIN, trip.hidden);
    this.#stage.burst(above(trip.hidden, 1), 16, BLUE);
  }

  #comeBack({ hasBook }: Trip): void {
    this.#trip = null;
    if (!hasBook) return this.#stage.say("BACK, WITH EMPTY HANDS", "The almanac is still out there, and then");
    this.#stage.memory.write(ALMANAC, String(this.#clock + FORETELLS_FOR));
    this.#stage.purse.earn(SOULS, this.#you!);
    this.#stage.say("GRAY'S SPORTS ALMANAC", "It knows a little more than sports. Try it where money is made");
  }

  #erase(): void {
    this.#trip = null;
    if (this.#you) this.#stage.play(WRONG, this.#you);
    if (this.#you?.isSeated === false) this.#stage.fling({ x: 0, y: 3, z: 0 });
    this.#stage.say("ERASED FROM EXISTENCE", "Your photograph is empty. Luckily somebody took another one", "wasted");
  }

  #burn(): void {
    const note = this.#stage.notes.read(TRAIL);
    const [x, y, z, rotY] = note ? (note.work.split(":").map(Number) as [number, number, number, number]) : [0, 0, 0, 0];
    this.#trail.burn(note && { x: this.#home.x + x, y: this.#home.y + y, z: this.#home.z + z, rotY }, this.#clock - (note?.at ?? 0) / 1000);
  }

  dispose(): void {
    this.#trail.dispose();
  }
}
