import { hash, type Path, STOP, startsWith, wordsOf } from "./sentence.ts";

export const DOORWAYS = 5;

const FEWEST_TURNS = 4;
const JOINING_WORDS = 60;
const UNSAID = new Set(["god", "slave", "slavey", "savage", "savages", "idiot", "cocaine", "lord"]);

export interface Book {
  readonly name: string;
  readonly text: string;
  readonly opening: number;
}

export type Page = readonly string[];

type Counts = ReadonlyMap<string, number>;

function counted(words: Iterable<string>): Counts {
  const counts = new Map<string, number>();
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
  return counts;
}

function drawn(counts: Iterable<readonly [string, number]>, seed: string): string[] {
  return [...counts]
    .map(([word, times]) => ({ word, weight: times * (1 + hash(seed + word, 3) / 2 ** 32) }))
    .sort((a, b) => b.weight - a.weight)
    .map(({ word }) => word);
}

export class Tongue {
  readonly #openings: readonly { readonly book: string; readonly words: Path }[];
  readonly #said: readonly string[];
  readonly #spelling = new Map<string, string>();
  readonly #places = new Map<string, number[]>();
  readonly #joining: readonly (readonly [string, number])[];

  constructor(books: readonly Book[]) {
    const texts = books.map((book) => wordsOf(book.text));
    this.#openings = books.map((book, i) => ({
      book: book.name,
      words: texts[i]!.slice(0, book.opening),
    }));
    this.#said = texts.flatMap((words) =>
      [STOP, ...words].map((word) => {
        const key = word.toLowerCase();
        if (word === key || !this.#spelling.has(key)) this.#spelling.set(key, word);
        return key;
      }),
    );
    this.#said.forEach((word, i) => {
      const places = this.#places.get(word);
      if (places) places.push(i);
      else this.#places.set(word, [i]);
    });
    this.#joining = [...this.#places]
      .map(([word, places]) => [word, places.length] as const)
      .sort((a, b) => b[1] - a[1])
      .slice(0, JOINING_WORDS);
  }

  bookOpenedBy(path: Path): string | null {
    const opening = this.#openings.find(
      ({ words }) => words.length === path.length && startsWith(path, words),
    );
    return opening?.book ?? null;
  }

  #allOffers(path: Path): string[] {
    const seed = path.join(" ").toLowerCase();
    const [beforeLast, last] = [STOP, ...path].slice(-2).map((word) => word.toLowerCase());
    const after = last === undefined ? beforeLast : last;
    const places = this.#places.get(after!) ?? [];
    const next = (from: readonly number[]) =>
      counted(from.map((i) => this.#said[i + 1]).filter((word) => word !== undefined));
    const openings = this.#openings
      .filter(({ words }) => words.length > path.length && startsWith(words, path))
      .map(({ words }) => words[path.length]!.toLowerCase());
    const offers = new Set([
      ...openings,
      ...drawn(next(places.filter((i) => this.#said[i - 1] === beforeLast)), seed),
      ...drawn(next(places), seed),
    ]);
    for (const word of UNSAID) offers.delete(word);
    if (after === STOP) offers.delete(STOP);
    for (const word of drawn(this.#joining, seed)) {
      if (offers.size % DOORWAYS === 0 && offers.size >= DOORWAYS * FEWEST_TURNS) break;
      if (word !== after) offers.add(word);
    }
    return [...offers];
  }

  pages(path: Path): readonly Page[] {
    const all = this.#allOffers(path);
    const said = path.join(" ").toLowerCase();
    return Array.from({ length: all.length / DOORWAYS }, (_, turn) =>
      all
        .slice(turn * DOORWAYS, (turn + 1) * DOORWAYS)
        .map((word) => ({ word, draw: hash(`${said} ${word}`, 4) }))
        .sort((a, b) => a.draw - b.draw)
        .map(({ word }) => this.#spelling.get(word)!),
    );
  }
}
