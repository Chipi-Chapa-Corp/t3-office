import { MOST_DEEDS } from "@t3-office/protocol";
import type { Air, Elsewhere, LiveElsewhere, Now, Setting } from "../../../elsewhere/elsewhere.ts";
import { flat } from "../../../world/floors.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { BOOKS } from "../books.ts";
import { drawLeaves, OpenBook, paginate } from "../page.ts";
import { CHAIN_AT, EVERY_SIDE, SLOTS, wingLights, wingMoving, type WingPart, wingPieces } from "./furnishWing.ts";
import type { Look } from "./look.ts";
import { STEP, wayTo } from "./plan.ts";
import { Rooms } from "./rooms.ts";
import { copyOf } from "./sentence.ts";
import { bellRing, bookOpens, chainPull, pageTurn } from "./sounds.ts";
import { Tongue } from "./tongue.ts";
import { Walk } from "./walk.ts";
import { Writing } from "./writing.ts";

const TURNED = /^words (\d+)$/;
const LASTS = 600;
const FALL = 0.35;
const RISE = 0.45;
const UNSAYING = 0.26;
const CLOSES = { from: 1.25, to: 0.35 } as const;
const BELL_AT: Vec = [0.2, 0.8, -0.18];
const BOOK = { at: [-0.14, 0.79, 0.06], turn: 0.3, slant: 0.06, width: 0.34 } as const;
const BEHIND_THE_BOOK: ReadonlyMap<string, string> = new Map([["moby", "ishmael"], ["huckleberry", "raft"], ["eyre", "window_seat"], ["alice", "wonderland"], ["carol", "counting_house"]]);
const FAR = STEP * 1.5 + 0.5;

interface Names {
  readonly moving: WingPart;
  readonly gate: never;
  readonly footing: never;
  readonly voice: never;
  readonly arrival: never;
}

function airOf({ mood, lamp, glow }: Look): Air {
  return {
    dark: 1 - glow * 0.45,
    colour: 1,
    fog: { color: blend(blend(0x241710, 0x16323f, mood.sea), 0x8fa3b5, mood.cold * 0.5), from: 5, to: 19 },
    ambient: { color: lamp, strength: 0.45 + 0.65 * glow },
    edge: { color: lamp, strength: 0.3 * glow },
    moon: 0,
  };
}

function closeness(distance: number): number {
  const share = Math.min(1, Math.max(0, (CLOSES.from - distance) / (CLOSES.from - CLOSES.to)));
  return share * share * (3 - 2 * share);
}

class Wing {
  readonly #live: LiveElsewhere<Names>;
  readonly #walk = new Walk(new Tongue(BOOKS));
  readonly #rooms: Rooms;
  readonly #writing = new Writing();
  readonly #book = new OpenBook(BOOK.at, BOOK.turn, BOOK.slant, BOOK.width);
  #spread = 0;
  #turn = 0;
  #turnSince: number | null = null;
  #homeSince: number | null = null;
  #leaves: ReturnType<typeof paginate> | null = null;

  constructor(live: LiveElsewhere<Names>) {
    this.#live = live;
    this.#rooms = new Rooms(live);
    live.hang(this.#writing);
    live.hang(this.#book);
    this.#enterRoom();
  }

  #enterRoom(): void {
    const walk = this.#walk;
    this.#rooms.lay(walk);
    this.#writing.write(walk.path, walk.back, EVERY_SIDE.map((side) => walk.wordOver(side)));
    this.#live.breathe(airOf(this.#rooms.here), 1.2);
    this.#spread = 0;
    this.#leaves = null;
    if (walk.book) this.#live.play(bookOpens, BOOK.at);
  }

  #layBook(): void {
    const opened = BOOKS.find(({ name }) => name === this.#walk.book);
    if (!opened) {
      this.#book.show(null, () => undefined);
      return;
    }
    const { name, title, author, text } = opened;
    this.#leaves ??= paginate(text, (line) => this.#book.measure(line));
    const leaves = this.#leaves;
    this.#book.show(`${name}:${this.#spread}`, (pen) => drawLeaves(pen, title, author, leaves, this.#spread));
    const behind = BEHIND_THE_BOOK.get(name);
    this.#live.offer(
      behind
        ? { at: BOOK.at, verb: "Step into the book", press: () => this.#live.go(behind, "start") }
        : {
            at: BOOK.at,
            verb: "Turn the page",
            press: () => {
              this.#spread = (this.#spread + 1) % Math.ceil(leaves.length / 2);
              this.#live.play(pageTurn, BOOK.at);
            },
          },
    );
  }

  step(now: Now): void {
    const you = now.guests.find(({ isYou }) => isYou)!;
    if (this.#homeSince !== null) this.#rideHome(now.clock - this.#homeSince);
    else {
      this.#cross(you.at);
      this.#offerDeeds(now.clock);
      this.#layBook();
    }
    const blank = this.#homeSince === null ? this.#turning(now.clock) : 1;
    const doors = SLOTS.slice(1).map(([across, , out]) => closeness(Math.hypot(you.at[0] - across / 2, you.at[2] - out / 2)));
    const isLadder = this.#walk.path.length === 0;
    for (const side of EVERY_SIDE) {
      const others = Math.max(...doors.filter((_, door) => door !== side));
      this.#rooms.hang(side, isLadder && side === this.#walk.back ? 1 : Math.max(others, blank));
    }
    this.#writing.fade(1 - Math.max(...doors, this.#homeSince === null ? blank : 0));
    this.#rooms.sway(now.clock);
  }

  #cross([across, , out]: Vec): void {
    const side = EVERY_SIDE.find((door) => {
      const [x, , z] = wayTo(door, 1);
      return across * x + out * z > STEP / 2;
    });
    if (side === undefined || !this.#walk.beyond(side)) return;
    this.#walk.go(side);
    this.#turn = 0;
    this.#turnSince = null;
    this.#live.become(copyOf(this.#walk.path), wayTo(side, -STEP));
    this.#live.play(pageTurn, [0, 1.6, 0]);
    this.#enterRoom();
  }

  #wantedTurn(clock: number): number {
    const last = this.#live.log.read().at(-1);
    return last && clock - last.at / 1000 < LASTS ? Number(TURNED.exec(last.what)![1]) : 0;
  }

  #turning(clock: number): number {
    const wanted = this.#wantedTurn(clock);
    if (this.#turnSince === null) {
      if (wanted === this.#turn) return 0;
      this.#turnSince = clock;
    }
    const since = clock - this.#turnSince;
    if (since < FALL) return since / FALL;
    if (wanted !== this.#turn) {
      this.#turn = wanted;
      this.#walk.turnTo(wanted);
      this.#enterRoom();
    }
    if (since > FALL + RISE) this.#turnSince = null;
    return Math.max(0, 1 - (since - FALL) / RISE);
  }

  #offerDeeds(clock: number): void {
    this.#live.offer({
      at: CHAIN_AT,
      verb: "Other words",
      press: () => {
        if (this.#live.log.read().length < MOST_DEEDS / 2) this.#live.log.tell(`words ${this.#turn + 1}`);
        else this.#live.log.restart("");
        this.#live.play(chainPull, CHAIN_AT);
      },
    });
    this.#live.offer({
      at: BELL_AT,
      verb: "Ring for the ladder",
      press: () => {
        this.#homeSince = clock;
        this.#live.play(bellRing, BELL_AT);
      },
    });
  }

  #rideHome(since: number): void {
    const said = this.#walk.path.length;
    if (since < FALL) return;
    if (said === 0) {
      this.#live.leave();
      return;
    }
    this.#homeSince! += UNSAYING;
    this.#walk.unsay();
    this.#live.play(pageTurn, [0, 1.6, 0]);
    this.#enterRoom();
  }
}

const WING: Elsewhere<Names> = {
  lender: null,
  next: [...BEHIND_THE_BOOK.values()],
  brief: () => "",
  furnish: (): Setting<Names> => ({
    arrivals: { start: { at: [0, 0, 1.9], turn: 0 } },
    air: { dark: 0.5, colour: 1, fog: { color: 0x241710, from: 5, to: 19 }, ambient: { color: 0xffcf94, strength: 1.1 }, edge: { color: 0xffcf94, strength: 0.3 }, moon: 0 },
    spaces: SLOTS.map(([across, , out]) => ({ from: [across - STEP / 2, 0, out - STEP / 2], to: [across + STEP / 2, 8, out + STEP / 2], echo: 0.7 })),
    floors: [flat({ x0: -FAR, x1: FAR, z0: -FAR, z1: FAR }, 0)],
    walls: [],
    gates: {},
    footings: {},
    pieces: wingPieces(),
    borrowed: [],
    moving: wingMoving(),
    shafts: [],
    panes: [],
    seats: {},
    keys: {},
    lights: wingLights(),
    voices: {},
  }),
  run: (live) => new Wing(live),
};

export default WING;
