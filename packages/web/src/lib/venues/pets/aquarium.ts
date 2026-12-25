import type { Vec } from "../../world/sculptor.ts";
import type { LiveRoom, Moment } from "../venue.ts";
import { chanceOf, sinceOf, type Span, swell } from "./clockwork.ts";
import { type FishKind, NATURES, plecAt, type Stir, swim } from "./fish.ts";
import type { Hands } from "./hands.ts";
import { nearestTo } from "./manners.ts";
import { plop, tapOnGlass } from "./noises.ts";
import { RING } from "./sizes.ts";
import { awayFrom, breathAt, cast, News, perform, setDown, settle, several, Showing, troupe } from "./stage.ts";
import { angleAt, angleOf, MIDDLE, onRing, wayTo } from "./water.ts";

const NOTES = { flakes: "flakes", tap: "tap" } as const;
const FEEDING: Span = { rise: 1.6, until: 11, gone: 16 };
const FRIGHT: Span = { rise: 0.18, until: 0.9, gone: 4.5 };
const FLAKES = 14;
const BUBBLES = 9;
const CASTLE = Math.PI;
const NOSE_TO_GLASS = 0.95;
const HAND_HEIGHT = 1.25;
const TAIL = 0.07;
const COMETS = [0xee7a24, 0xf2a534, 0xdc5426, 0xf3d2a4, 0xf0935a] as const;

export const IN_THE_WATER = {
  ...several(NATURES.neon.count, "neon", () => ({ asset: "neon" })),
  ...troupe("comet", COMETS.map((tint) => ({ body: { asset: "comet", tint }, tail: { asset: "comet_tail", tint }, veil: { asset: "comet_veil", tint } }))),
  ...cast({ plec: { asset: "plec" } }),
  ...several(FLAKES, "flake", () => ({ asset: "flake" })),
  ...several(BUBBLES, "bubble", () => ({ asset: "bubble" })),
};

const beside = ([x, , z]: Vec): number => Math.min(Math.abs(Math.hypot(x - RING.x, z - RING.z) - RING.inner), Math.abs(Math.hypot(x - RING.x, z - RING.z) - RING.outer));

export class Aquarium {
  readonly #room: LiveRoom;
  readonly #hands: Hands;
  readonly #showing: Showing;
  readonly #news = { flakes: new News(), tap: new News() };
  #admired: Stir = { way: 0, share: 0, pull: 0, rises: 0 };

  constructor(room: LiveRoom, hands: Hands) {
    this.#room = room;
    this.#hands = hands;
    this.#showing = new Showing(room);
  }

  step({ clock, dt, guests }: Moment): void {
    const { notes } = this.#room;
    const [flakes, tap] = [notes.read(NOTES.flakes), notes.read(NOTES.tap)];
    const food: Stir = { way: Number(flakes?.work ?? 0) / 100, share: swell(sinceOf(flakes, clock), FEEDING), pull: 0.8, rises: 1 };
    const fright = { way: Number(tap?.work ?? 0) / 100, share: swell(sinceOf(tap, clock), FRIGHT), rises: 0 };
    const admirer = nearestTo([RING.x, 0, RING.z], guests, RING.outer + NOSE_TO_GLASS);
    const isClose = admirer !== null && beside(admirer.at) < NOSE_TO_GLASS;
    this.#admired = { way: isClose ? wayTo(admirer.at) : this.#admired.way, share: settle(this.#admired.share, isClose ? 0.75 : 0, 1.2, dt), pull: 0.8, rises: 0.3 };
    this.#draw("neon", clock, [food, { ...fright, pull: -1 }]);
    this.#draw("comet", clock, [food, this.#admired, { ...fright, pull: -0.35 }]);
    this.#room.pose("plec", plecAt(clock));
    this.#scatter(food, sinceOf(flakes, clock));
    this.#bubble(clock);
    if (this.#news.flakes.isFresh(flakes, clock)) this.#room.play(plop, onRing(Math.PI, MIDDLE, RING.water));
    if (this.#news.tap.isFresh(tap, clock)) this.#room.play(tapOnGlass, onRing(Math.PI, MIDDLE, HAND_HEIGHT));
    this.#serve();
  }

  #serve(): void {
    const { you, yours } = this.#hands;
    if (!you || you.seat || beside(you.at) > NOSE_TO_GLASS || (yours !== null && yours !== "flakes")) return;
    const isInside = awayFrom(you.at, [RING.x, 0, RING.z]) < MIDDLE;
    const at = onRing(angleOf(you.at), isInside ? RING.inner : RING.outer, HAND_HEIGHT);
    const work = String(Math.round(wayTo(you.at) * 100));
    this.#room.offer(yours ? { at, verb: "Feed the fish", press: () => this.#room.notes.write(NOTES.flakes, work) } : { at, verb: "Tap on the glass", press: () => this.#room.notes.write(NOTES.tap, work) });
  }

  #draw(kind: FishKind, clock: number, stirs: readonly Stir[]): void {
    for (let i = 0; i < NATURES[kind].count; i += 1) {
      const { at, heading, climb, wag, trail } = swim(kind, i, clock, stirs);
      if (kind === "neon") setDown(this.#room, `neon_${i}`, at, [-climb, heading + wag * 0.16, 0]);
      else {
        const swing = -wag * 0.45;
        perform(this.#room, `comet_${i}`, "comet", { at, heading: heading + wag * 0.1, pitch: -climb }, {
          body: breathAt(clock, i, 0.02),
          tail: { turn: [0, swing, 0] },
          veil: { turn: [0, -trail * 0.8, 0], shift: [-Math.sin(swing) * TAIL, 0, (1 - Math.cos(swing)) * TAIL] },
        });
      }
    }
  }

  #scatter({ way }: Stir, since: number): void {
    const angle = angleAt(way);
    for (let i = 0; i < FLAKES; i += 1) {
      const sunk = (since - chanceOf(i, 41) * 2) * (0.05 + chanceOf(i, 42) * 0.05);
      const isAfloat = sunk > 0 && since < 5 + chanceOf(i, 43) * 8;
      this.#showing.set(`flake_${i}`, isAfloat);
      if (!isAfloat) continue;
      const at = onRing(angle + (chanceOf(i, 44) - 0.5) * 0.36, MIDDLE + (chanceOf(i, 45) - 0.5) * 0.5, RING.water - 0.04 - sunk);
      setDown(this.#room, `flake_${i}`, at, [since * 1.3 + i, i, since + i]);
    }
  }

  #bubble(clock: number): void {
    for (let i = 0; i < BUBBLES; i += 1) {
      const rise = (clock * 0.32 + i / BUBBLES) % 1;
      const size = 0.45 + rise * 0.8;
      setDown(this.#room, `bubble_${i}`, onRing(CASTLE + 0.1 + Math.sin(clock * 2 + i * 2) * 0.012, MIDDLE + Math.cos(clock * 2.6 + i) * 0.02, RING.floor + 0.3 + rise * (RING.water - RING.floor - 0.34)), [0, 0, 0], [size, size, size]);
    }
  }
}
