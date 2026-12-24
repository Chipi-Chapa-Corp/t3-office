import type { Companion, LiveElsewhere } from "../elsewhere/elsewhere.ts";
import type { Piece, RoomLight } from "../venues/venue.ts";
import type { Vec } from "../world/sculptor.ts";
import { CARRIAGE, HABITS, NUMBER, PAGE_BEHIND, sittingHood, stood, TASKS } from "./seat.ts";

const TOWARDS_THE_FRONT = Math.PI;
const HIDDEN: Vec = [0, -60, 0];
const SEEN_FINE_WITHIN = 6;
const [MACHINES, GLINTS] = [16, 14] as const;
const CANDLES = 14;
const CANDLE_STRENGTH = 1.5;
const CANDLE_SEEN_WITHIN = 11;
const CANDLE: Vec = [0.42, -0.65, 1.02];
const POOLED = { machine: "machine", carriage: "carriage", page: "page", top: `top_${TASKS[0]}` } as const;
const GLINTS_WITHIN = 26;
const LEANS_IN = { from: 2.3, over: 0.9, deep: 0.06 } as const;
const STROKES_A_LINE = 8;
const LINES_A_PAGE = 10;
const NODS = 0.028;
const [CARRIAGE_RUNS, PAGE_RISES] = [0.11, 0.0125] as const;

export interface Seat {
  readonly at: Vec;
  readonly hasDesk: boolean;
}

export interface Posture {
  readonly turn: number;
  readonly bow: number;
  readonly isTyping: boolean;
  readonly stares: number;
}

export interface Watcher {
  readonly at: Vec;
  readonly turn: number;
  readonly size: number;
  readonly hood: Vec;
  readonly stares: number;
}

const upTo = (count: number): number[] => Array.from({ length: count }, (_, i) => i);
const cube = (size: number): Vec => [size, size, size];
const distance = (from: Vec, to: Vec): number => Math.hypot(to[0] - from[0], to[2] - from[2]);
export const habitOf = (i: number): number => (i * 3 + Math.floor(i / 7)) % HABITS.length;
export const sizeOf = (i: number): number => 1 + (((i * 5) % 7) - 3) * 0.009;
const topOf = (i: number): string => `top_${TASKS[(i * 5 + Math.floor(i / 4)) % TASKS.length]!}`;

export const crewOf = (seats: readonly Seat[]): Readonly<Record<string, Piece>> => ({
  ...Object.fromEntries(seats.flatMap(({ at, hasDesk }, i): [string, Piece][] => [
    [`sitter_${i}`, { asset: `sitter_${habitOf(i)}`, at, turn: TOWARDS_THE_FRONT }],
    ...(hasDesk ? [[`desk_${i}`, { asset: "desk", at, turn: TOWARDS_THE_FRONT }] as [string, Piece]] : []),
  ])),
  ...Object.fromEntries(upTo(MACHINES).flatMap((k): [string, Piece][] => Object.entries(POOLED).map(([name, asset]) => [`${name}_${k}`, { asset, at: HIDDEN }]))),
  ...Object.fromEntries(upTo(GLINTS).map((k) => [`eyes_${k}`, { asset: "eyes", at: HIDDEN }])),
  chin: { asset: "chin", at: HIDDEN },
});

export const CANDLELIGHT: readonly RoomLight[] = Array.from({ length: CANDLES }, () => ({ at: HIDDEN, reach: 2.8, color: 0xffa95c, strength: 0 }));

export function burn(live: LiveElsewhere, first: number, you: Companion | undefined, clock: number, flames: readonly Vec[]): void {
  const near = you ? flames.map((at) => ({ at, away: distance(at, you.at) })).filter(({ away }) => away < CANDLE_SEEN_WITHIN).toSorted((a, b) => a.away - b.away) : [];
  const outside = near[CANDLES]?.away ?? CANDLE_SEEN_WITHIN;
  for (const k of upTo(CANDLES)) {
    const flame = near[k];
    if (!flame) live.shine(first + k, 0);
    else live.shine(first + k, CANDLE_STRENGTH * Math.min(1, (outside - flame.away) / 1.5) * (1 + 0.07 * Math.sin(clock * 9 + flame.at[0] * 7) * Math.sin(clock * 5.3 + flame.at[2] * 3)), flame.at);
  }
}

export function glint(live: LiveElsewhere, you: Companion | undefined, watchers: readonly Watcher[]): void {
  const closest = you && watchers.reduce<Watcher | null>((least, watcher) => (least && distance(least.at, you.at) <= distance(watcher.at, you.at) ? least : watcher), null);
  const lit = you && closest && closest.stares < 0.2 ? Math.min(1, (LEANS_IN.from - distance(closest.at, you.at)) / LEANS_IN.over) : 0;
  live.show("chin", lit > 0);
  if (closest && lit > 0) {
    const [x, y, z] = closest.hood;
    live.move("chin", { asset: "chin", at: stood(closest.at, closest.turn, [x, y + (1 - lit) * LEANS_IN.deep, z], closest.size), turn: closest.turn });
  }
  const staring = you ? watchers.filter(({ at, stares }) => stares > 0.8 && distance(at, you.at) < GLINTS_WITHIN).toSorted((a, b) => distance(a.at, you.at) - distance(b.at, you.at)) : [];
  for (const k of upTo(GLINTS)) {
    const watcher = staring[k];
    live.show(`eyes_${k}`, watcher !== undefined);
    if (watcher) live.move(`eyes_${k}`, { asset: "eyes", at: stood(watcher.at, watcher.turn, watcher.hood, watcher.size), turn: watcher.turn });
  }
}

export class Crew {
  readonly #live: LiveElsewhere;
  readonly #seats: readonly Seat[];
  readonly #typed: number[];
  readonly #isFine: boolean[];
  readonly #candles: readonly Vec[];
  #watchers: readonly Watcher[] = [];
  #drawn = -1;

  constructor(live: LiveElsewhere, seats: readonly Seat[]) {
    this.#live = live;
    this.#seats = seats;
    this.#typed = seats.map(() => 0);
    this.#isFine = seats.map(() => false);
    this.#candles = seats.filter(({ hasDesk }) => hasDesk).map(({ at }) => stood(at, TOWARDS_THE_FRONT, CANDLE));
  }

  get candles(): readonly Vec[] {
    return this.#candles;
  }

  step(you: Companion | undefined, stroke: number, isRestless: boolean, postureOf: (at: Vec, seat: number) => Posture): readonly Watcher[] {
    if (stroke === this.#drawn && !isRestless) return this.#watchers;
    this.#drawn = stroke;
    this.#watchers = this.#seats.map(({ at, hasDesk }, i) => {
      const { turn, bow, isTyping, stares } = postureOf(at, i);
      if (isTyping) this.#typed[i] = stroke;
      const isFine = you !== undefined && distance(at, you.at) < SEEN_FINE_WITHIN;
      if (hasDesk && isFine !== this.#isFine[i]) this.#live.move(`desk_${i}`, { asset: isFine ? "desk_fine" : "desk", at, turn: TOWARDS_THE_FRONT });
      this.#isFine[i] = isFine;
      const [habit, size] = [habitOf(i), sizeOf(i)];
      this.#live.move(`sitter_${i}`, { asset: `sitter_${habit}${isFine ? "_fine" : ""}`, at, turn, pitch: bow + (isTyping ? NODS * ((stroke + i) % 2) : 0), scale: cube(size) });
      return { at, turn, size, hood: sittingHood(HABITS[habit]!), stares };
    });
    this.#type(you);
    return this.#watchers;
  }

  #type(you: Companion | undefined): void {
    const near = you ? upTo(this.#seats.length).filter((i) => this.#isFine[i] && this.#seats[i]!.hasDesk).toSorted((a, b) => distance(this.#seats[a]!.at, you.at) - distance(this.#seats[b]!.at, you.at)) : [];
    for (const k of upTo(MACHINES)) {
      const seat = near[k];
      for (const name of Object.keys(POOLED)) this.#live.show(`${name}_${k}`, seat !== undefined);
      if (seat === undefined) continue;
      const { at } = this.#seats[seat]!;
      const typed = this.#typed[seat]!;
      const [x, y, z] = [((typed % STROKES_A_LINE) / STROKES_A_LINE - 0.4) * CARRIAGE_RUNS, CARRIAGE[1], CARRIAGE[2]];
      const line = (Math.floor(typed / STROKES_A_LINE) + seat * 3) % LINES_A_PAGE;
      this.#live.move(`machine_${k}`, { asset: "machine", at, turn: TOWARDS_THE_FRONT });
      this.#live.move(`top_${k}`, { asset: topOf(seat), at, turn: TOWARDS_THE_FRONT });
      this.#live.move(`carriage_${k}`, { asset: "carriage", at: stood(at, TOWARDS_THE_FRONT, [x, y, z]), turn: TOWARDS_THE_FRONT });
      this.#live.move(`page_${k}`, { asset: "page", at: stood(at, TOWARDS_THE_FRONT, [x, y - PAGE_BEHIND, z + (line - LINES_A_PAGE) * PAGE_RISES]) });
    }
  }
}

export const numbersOn = (seats: readonly Vec[], isShown: (at: Vec) => boolean): readonly Piece[] =>
  seats.flatMap((at, i) => {
    if (!isShown(at)) return [];
    const [digits, side] = [[...String(i + 1)], at[0] < 0 ? 1 : -1];
    const turn = (side * Math.PI) / 2;
    return digits.map((digit, k): Piece => ({ asset: `digit_${digit}`, at: [at[0] + side * NUMBER.side, at[1] + NUMBER.up, at[2] + NUMBER.out - side * (k - (digits.length - 1) / 2) * NUMBER.apart], turn }));
  });
