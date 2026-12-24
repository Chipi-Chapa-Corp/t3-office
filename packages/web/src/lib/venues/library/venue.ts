import type { Guest, LiveRoom, Moment, Venue } from "../venue.ts";
import { BOOKS } from "./books.ts";
import { furnishRotunda, ladderAt, lampAt, lampOf, LIGHT, onWall, READING_PLACES, type RotundaPart } from "./furnishRotunda.ts";
import { ladderNow, pushedTo } from "./ladder.ts";
import { Librarian } from "./librarian.ts";
import { drawLeaves, OpenBook, paginate } from "./page.ts";
import { angleOf, RAIL, ROTUNDA, SECRET } from "./rotunda.ts";
import { chainPull, pageTurn } from "./wing/sounds.ts";

const PLACE = /^(\d+):(\d+)$/;
const CHAIR = /^lib_chair-(\d+)-/;
const SINKS = 2.8;
const [DAYLIGHT, LAMPLIGHT] = [0xe8f3ff, 0x2a3b5e] as const;
const PLAIN = 0xffffff;
const LIT = 2;
const STEPS_THROUGH = 0.62;
const TURNS = { KeyD: 1, KeyA: -1 } as const;

interface Reading {
  readonly book: number;
  readonly spread: number;
}

class Library {
  readonly #room: LiveRoom<RotundaPart>;
  readonly #librarian: Librarian;
  readonly #books = READING_PLACES.map(({ page, turn }) => new OpenBook(page, turn, 0.5, 0.48));
  readonly #leaves = new Map<number, ReturnType<typeof paginate>>();
  #held: ReadonlySet<string> = new Set();
  #isInTheWay = false;

  constructor(room: LiveRoom<RotundaPart>) {
    this.#room = room;
    this.#librarian = new Librarian(room);
    for (const book of this.#books) room.hang(book);
  }

  step(now: Moment): void {
    const you = now.guests.find(({ isYou }) => isYou);
    this.#lightRoom(now.day);
    this.#switchLamps(now.day, you);
    this.#layBooks(now, you);
    this.#librarian.step(now.clock, you);
    this.#rollLadder(now, you);
    this.#held = now.held;
  }

  #lightRoom(day: number): void {
    this.#room.signal("eye", day > 0.4 ? DAYLIGHT : LAMPLIGHT, 0);
    this.#room.shine(LIGHT.room, 1.1 + 1.6 * day);
  }

  #readingAt(place: number): Reading {
    const note = PLACE.exec(this.#room.notes.read(`page-${place}`)?.work ?? "");
    return note ? { book: Number(note[1]) % BOOKS.length, spread: Number(note[2]) } : { book: place % BOOKS.length, spread: 0 };
  }

  #leavesOf(book: number, page: OpenBook): ReturnType<typeof paginate> {
    const known = this.#leaves.get(book);
    if (known) return known;
    const leaves = paginate(BOOKS[book]!.text, (text) => page.measure(text));
    this.#leaves.set(book, leaves);
    return leaves;
  }

  #layBooks({ guests, held }: Moment, you: Guest | undefined): void {
    const readers = new Map(guests.flatMap((guest) => {
      const chair = CHAIR.exec(guest.seat ?? "");
      return chair ? [[Number(chair[1]), guest] as const] : [];
    }));
    this.#books.forEach((page, place) => {
      const reader = readers.get(place);
      if (!reader) {
        page.show(null, () => undefined);
        return;
      }
      const { book, spread } = this.#readingAt(place);
      const { title, author } = BOOKS[book]!;
      const leaves = this.#leavesOf(book, page);
      page.show(`${book}:${spread}`, (pen) => drawLeaves(pen, title, author, leaves, spread));
      if (reader === you) this.#turnPages(place, { book, spread }, Math.ceil(leaves.length / 2), held);
    });
  }

  #turnPages(place: number, { book, spread }: Reading, spreads: number, held: ReadonlySet<string>): void {
    const isPressed = (code: string) => held.has(code) && !this.#held.has(code);
    const turn = (next: Reading) => {
      this.#room.notes.write(`page-${place}`, `${next.book}:${next.spread}`);
      this.#room.play(pageTurn, READING_PLACES[place]!.page);
    };
    if (isPressed("KeyW")) turn({ book: (book + 1) % BOOKS.length, spread: 0 });
    for (const [code, by] of Object.entries(TURNS)) if (isPressed(code)) turn({ book, spread: (spread + by + spreads) % spreads });
  }

  #switchLamps(day: number, you: Guest | undefined): void {
    const { notes, offer, play, shine, signal } = this.#room;
    for (const table of LIGHT.tables) {
      const isOn = notes.read(lampOf(table))?.work !== "off";
      signal(lampOf(table), PLAIN, isOn ? LIT : 0);
      shine(table, isOn ? 2 - 0.9 * day : 0);
      if (!you) continue;
      offer({
        at: lampAt(table).at,
        verb: isOn ? "Put the lamp out" : "Light the lamp",
        press: () => {
          notes.write(lampOf(table), isOn ? "off" : "on");
          play(chainPull, lampAt(table).at);
        },
      });
    }
  }

  #rollLadder({ clock }: Moment, you: Guest | undefined): void {
    const { stop, at, opened } = ladderNow(this.#room.notes.read("ladder"), clock);
    const { move, offer, play, notes, prepare, enter, shine } = this.#room;
    const ladder = ladderAt(at);
    move("ladder", ladder);
    move("secret", onWall("lib_shelf", SECRET, -SINKS * opened));
    shine(LIGHT.secret, 2.6 * opened);
    if (!you) return;
    if (stop >= RAIL.to - 1) prepare("wing");
    const angle = Math.atan2(you.at[0], you.at[2] - ROTUNDA.out);
    const turnTo = (goal: number) => Math.atan2(Math.sin(goal - angle), Math.cos(goal - angle));
    const next = pushedTo(stop, turnTo(angleOf(at)) > 0 ? 1 : -1);
    if (next !== stop && stop !== SECRET) {
      offer({
        at: [ladder.at[0], 1.1, ladder.at[2]],
        verb: "Push the ladder",
        press: () => {
          notes.write("ladder", `${stop}>${next}`);
          play(chainPull, ladder.at);
        },
      });
    }
    const reach = Math.hypot(you.at[0], you.at[2] - ROTUNDA.out);
    const isInTheWay = opened > 0.9 && Math.abs(turnTo(angleOf(SECRET))) < 0.2 && reach > RAIL.radius - STEPS_THROUGH;
    if (isInTheWay && !this.#isInTheWay) enter("wing", "start");
    this.#isInTheWay = isInTheWay;
  }
}

export default {
  furnish: furnishRotunda,
  run: (room) => new Library(room),
} satisfies Venue<RotundaPart>;
