import type { Bench } from "@t3-office/protocol";
import { type Path, STOP, wordsOf } from "./wing/sentence.ts";
import type { Tongue } from "./wing/tongue.ts";

const DAY = 86_400_000;
const PAGES_A_DAY = 4;
const FEWEST_WORDS = 8;
const LONG_ENOUGH = 24;
const LONGEST = 40;
const LINE = "line";

const LINES = [
  "On the last evening of the year the librarian put on her coat and",
  "There was one room left that nobody had written, and in it",
  "The letter had been a bookmark for a hundred years before",
  "She knew every reader by the way they closed the door, but",
  "It was so quiet in the reading room that",
  "Somebody had returned a book that was never",
  "The ladder had always stopped at the same shelf, because",
  "If you read slowly enough, the night",
] as const;

function countIn(note: string): number {
  return Math.abs(Number.parseInt(note, 10) || 0);
}

interface Notes {
  read(name: string): Bench | null;
  write(name: string, note: string): void;
}

export interface HerPage {
  readonly line: number;
  readonly words: Path;
  readonly lastAt: number | null;
  readonly isDone: boolean;
}

export class HerSentence {
  readonly #notes: Notes;
  readonly #tongue: Tongue;
  #seen = "";
  #page: HerPage | null = null;
  #offers: readonly string[] | null = null;

  constructor(notes: Notes, tongue: Tongue) {
    this.#notes = notes;
    this.#tongue = tongue;
  }

  get page(): HerPage {
    const line = countIn(this.#notes.read(LINE)?.work ?? "");
    const strokes = this.#strokesOf(line);
    const seen = `${line}:${strokes.map(({ work }) => work).join()}`;
    if (seen !== this.#seen || !this.#page) {
      this.#seen = seen;
      this.#page = this.#write(line, strokes);
      this.#offers = null;
    }
    return this.#page;
  }

  get offers(): readonly string[] {
    const { line, words } = this.page;
    return (this.#offers ??= this.#offersAfter(words, this.#strokesOf(line).length));
  }

  mayWrite(person: string, now: number): boolean {
    const { line, isDone } = this.page;
    const today = Math.floor(now / DAY);
    return !isDone && !this.#strokesOf(line).some(({ by, at }) => by === person && Math.floor(at / DAY) === today);
  }

  add(offer: number): void {
    const { line } = this.page;
    this.#notes.write(`her-${line}-${this.#strokesOf(line).length}`, String(offer));
  }

  turnOver(now: number): void {
    const { line, isDone, lastAt } = this.page;
    if (isDone && now - lastAt! > DAY) this.#notes.write(LINE, String(line + 1));
  }

  #strokesOf(line: number): Bench[] {
    const strokes: Bench[] = [];
    while (strokes.length < LONGEST) {
      const stroke = this.#notes.read(`her-${line}-${strokes.length}`);
      if (!stroke) break;
      strokes.push(stroke);
    }
    return strokes;
  }

  #write(line: number, strokes: readonly Bench[]): HerPage {
    const words = wordsOf(LINES[line % LINES.length]!);
    for (const [i, { work }] of strokes.entries()) {
      const offers = this.#offersAfter(words, i);
      if (offers.length === 0) break;
      words.push(offers[countIn(work) % offers.length]!);
    }
    return { line, words, lastAt: strokes.at(-1)?.at ?? null, isDone: words.at(-1) === STOP };
  }

  #offersAfter(words: Path, added: number): readonly string[] {
    if (words.at(-1) === STOP) return [];
    if (added >= LONGEST - 1) return [STOP];
    const offers = this.#tongue.pages(words).slice(0, PAGES_A_DAY).flat().filter((word) => word !== STOP);
    return added >= LONG_ENOUGH ? [STOP, ...offers] : added >= FEWEST_WORDS ? [...offers, STOP] : offers;
  }
}
