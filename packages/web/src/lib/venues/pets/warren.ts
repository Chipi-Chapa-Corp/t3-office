import type { Vec } from "../../world/sculptor.ts";
import { CREAM } from "../../world/shopJoinery.ts";
import type { Guest, LiveRoom, Moment, Piece } from "../venue.ts";
import { sinceOf } from "./clockwork.ts";
import type { Hands } from "./hands.ts";
import type { Manners } from "./manners.ts";
import { chime, knockBar, ringBell, thump } from "./noises.ts";
import { barFell, COURSE_SECONDS, type Mood, rabbitAt, RABBITS } from "./rabbits.ts";
import { HURDLES, RUN } from "./sizes.ts";
import { awayFrom, type Bend, blinkAt, breathAt, flickAt, News, perform, setDown, settle, several, Ticker, troupe, Walker } from "./stage.ts";
import { drawTo } from "./stroll.ts";

const NOTES = { course: "course", alarm: "scare" } as const;
const BREEDS = ["thistle", "dot", "button"] as const;
const LEGS = { thistle: 0x9a7a5d, dot: 0xfbf7ef, button: CREAM } as const;
const BARS = [0xd4544a, 0x3f86b8, 0xf0c04c, 0x5aa36a] as const;
const TRUSTS_AFTER = 3;
const SCARED = { within: 2.4, every: 14 } as const;
const HOP = 0.36;
export const BELL_POST: Vec = [-1.25, 0, RUN.z1 + 0.16];
export const SEATS: readonly Vec[] = [[-3.5, 0, -9.25], [-0.2, 0, -9.25]];

export const IN_THE_RUN: Record<string, Piece> = {
  ...troupe("rabbit", BREEDS.map((breed) => ({ body: { asset: `rabbit_${breed}` }, head: { asset: `rabbit_${breed}_head` }, left_ear: { asset: `rabbit_${breed}_left` }, right_ear: { asset: `rabbit_${breed}_right` }, eyes: { asset: "rabbit_eyes" }, snout: { asset: "rabbit_snout" }, fore: { asset: "rabbit_fore", tint: LEGS[breed] }, hind: { asset: "rabbit_hind" } }))),
  ...several(HURDLES.length, "bar", (i) => ({ asset: "bar", tint: BARS[i]! })),
};

interface Stance {
  readonly pitch: number;
  readonly roll: number;
  readonly twist: number;
  readonly rise: number;
  readonly head: Bend;
  readonly ears: Vec;
  readonly fore: Bend;
  readonly hind: Bend;
}

const nod = (turn: Vec): Bend => ({ turn });

function stanceOf(mood: Mood, share: number, clock: number, i: number): Stance {
  const held = Math.min(1, share * 9, (1 - share) * 9);
  const twitch = Math.sin(clock * 9 + i) * 0.03;
  const still: Stance = { pitch: 0, roll: 0, twist: 0, rise: 0, head: nod([twitch + 0.05, Math.sin(clock * 0.6 + i * 2) * 0.2, 0]), ears: [Math.sin(clock * 0.8 + i) * 0.08 - Math.max(0, Math.sin(clock * 0.37 + i * 2) - 0.8) * 1.6, Math.sin(clock * 0.53 + i * 4) * 0.12, 0], fore: {}, hind: {} };
  switch (mood) {
    case "stand":
      return { ...still, pitch: -1.02 * held, rise: 0.02 * held, head: nod([0.86 * held + twitch, Math.sin(clock * 1.1 + i) * 0.5 * held, 0]), fore: nod([0.7 * held, 0, 0]) };
    case "groom":
      return { ...still, pitch: -0.42 * held, head: nod([(0.75 + Math.sin(clock * 11) * 0.12) * held, Math.sin(clock * 1.4) * 0.6 * held, 0]), ears: [-0.5 * held, 0, 0], fore: nod([(-0.9 + Math.sin(clock * 11) * 0.4) * held, 0, 0]) };
    case "flop":
      return { ...still, roll: 1.32 * held, rise: 0.055 * held, head: nod([-0.12 * held, 0, -0.25 * held]), fore: nod([-0.9 * held, 0, 0]), hind: nod([0.8 * held, 0, 0]) };
    case "binky":
      return { ...still, pitch: -0.5 * Math.cos(share * Math.PI), roll: Math.sin(share * Math.PI) * 0.6, twist: Math.sin(share * Math.PI) * (i % 2 ? 1.5 : -1.5), hind: nod([1.1 * Math.sin(share * Math.PI), 0, 0]) };
    case "thump":
      return { ...still, pitch: -0.24, ears: [0.32, 0, 0], hind: nod([share % 0.9 < 0.16 ? 0.9 : 0, 0, 0]) };
    case "leap":
      return { ...still, pitch: share * 0.62, ears: [-0.75, 0, 0], fore: nod([-1.1 * (1 - share * share), 0, 0]), hind: nod([1.2 * (1 - share * share), 0, 0]) };
    case "sniff":
      return still;
  }
}

export class Warren {
  readonly #room: LiveRoom;
  readonly #hands: Hands;
  readonly #manners: Manners;
  readonly #walkers = RABBITS.map(() => new Walker());
  readonly #cuddles = RABBITS.map(() => 0);
  readonly #laps = RABBITS.map((_, i): Vec => SEATS[i % SEATS.length]!);
  readonly #falls = HURDLES.map(() => new Ticker());
  readonly #news = { course: new News(), alarm: new News() };
  readonly #ends = new Ticker();

  constructor(room: LiveRoom, hands: Hands, manners: Manners) {
    this.#room = room;
    this.#hands = hands;
    this.#manners = manners;
  }

  step(moment: Moment): void {
    const { clock, dt, guests } = moment;
    const { notes } = this.#room;
    const [course, alarm] = [notes.read(NOTES.course), notes.read(NOTES.alarm)];
    const isRacing = sinceOf(course, clock) < COURSE_SECONDS;
    const sitters = isRacing ? [] : guests.filter(({ seat, at }) => seat?.startsWith("cushion") && at[2] < RUN.z1);
    for (const i of RABBITS.keys()) {
      const { at, look, mood, share, lift } = rabbitAt(i, clock, { course, alarm });
      const sitter = sitters[i];
      if (sitter && this.#manners.stillFor(sitter) > TRUSTS_AFTER) this.#laps[i] = lapOf(sitter);
      this.#cuddles[i] = settle(this.#cuddles[i]!, sitter && this.#manners.stillFor(sitter) > TRUSTS_AFTER ? 1 : 0, 0.9, dt);
      const cuddle = this.#cuddles[i]!;
      const place = drawTo({ at, look }, { at: this.#laps[i]!, look: sitter ? sitter.facing : look }, cuddle);
      const { heading, speed, way } = this.#walkers[i]!.step(place.at, place.look, dt);
      const { pitch, roll, twist, rise, ears, ...bends } = stanceOf(cuddle > 0.3 ? "sniff" : mood, share, clock, i);
      const [hop, pace] = [(way / HOP) * Math.PI, mood === "leap" ? 0 : Math.min(1, speed * 1.6)];
      const [back, turn] = pace > 0.2 ? [-0.35 * pace, 0] : ears;
      const spring = Math.abs(Math.sin(hop)) * pace;
      perform(this.#room, `rabbit_${i}`, "rabbit", { at: [place.at[0], place.at[1] + lift + rise + spring * 0.075, place.at[2]], heading: heading + twist, pitch: pitch - Math.cos(hop) * Math.sign(Math.sin(hop)) * 0.24 * pace, roll }, {
        ...bends,
        body: breathAt(clock * 1.4, i),
        eyes: blinkAt(clock, i + 4),
        left_ear: nod([back + flickAt(clock, i), -turn, 0]),
        right_ear: nod([back + flickAt(clock, i + 1.4), turn, 0]),
        ...(pace > 0.2 && { fore: { turn: [-0.8 * spring, 0, 0] }, hind: { turn: [0.95 * spring, 0, 0] } }),
      });
    }
    for (const [i, { x, high }] of HURDLES.entries()) {
      const fallen = barFell(i, course, clock);
      if (this.#falls[i]!.isNext(Number(fallen > 0)) && fallen > 0) this.#room.play(knockBar, [x, high, RUN.course]);
      const drop = Math.min(1, (fallen * 2.6) ** 2);
      setDown(this.#room, `bar_${i}`, [x + drop * 0.16, high + (0.02 - high) * drop, RUN.course + drop * 0.05], [drop * 0.24, drop * 0.35, drop * 5]);
    }
    if (this.#news.course.isFresh(course, clock)) this.#room.play(ringBell, BELL_POST);
    if (this.#news.alarm.isFresh(alarm, clock)) this.#room.play(thump, [-1, 0, -10]);
    if (this.#ends.isNext(Number(isRacing)) && !isRacing) this.#room.play(chime, BELL_POST);
    this.#startle(alarm !== null && sinceOf(alarm, clock) < SCARED.every);
    const { you, yours } = this.#hands;
    if (you && !you.seat && !isRacing && yours === null) this.#room.offer({ at: [BELL_POST[0], 0.98, BELL_POST[2]], verb: "Ring for the rabbit jumping", press: () => notes.write(NOTES.course, "go") });
  }

  #startle(isOver: boolean): void {
    const { you } = this.#hands;
    if (you && !isOver && this.#manners.isRushing(you) && awayFrom(you.at, [Math.min(RUN.x1, Math.max(RUN.x0, you.at[0])), 0, RUN.z1]) < SCARED.within) this.#room.notes.write(NOTES.alarm, "1");
  }
}

function lapOf({ at: [x, , z], facing }: Guest): Vec {
  return [x - Math.sin(facing) * 0.42, 0.04, z - Math.cos(facing) * 0.42];
}
