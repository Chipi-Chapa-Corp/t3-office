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

interface Knowledge {
  readonly openings: readonly { readonly book: string; readonly words: Path }[];
  readonly words: readonly string[];
  readonly numbers: ReadonlyMap<string, number>;
  readonly spelling: readonly string[];
  readonly said: Uint16Array;
  readonly joining: readonly (readonly [string, number])[];
}

function learn(books: readonly Book[]): Knowledge {
  const texts = books.map(({ text }) => wordsOf(text));
  const numbers = new Map<string, number>();
  const [spelling, times]: [string[], number[]] = [[], []];
  const said = Uint16Array.from(texts.flatMap((words) => [STOP, ...words]), (word) => {
    const key = word.toLowerCase();
    const number = numbers.get(key) ?? numbers.size;
    if (number === numbers.size) times.push(0);
    if (word === key || number === numbers.size) spelling[number] = word;
    numbers.set(key, number);
    times[number]! += 1;
    return number;
  });
  const words = [...numbers.keys()];
  return {
    openings: books.map(({ name, opening }, i) => ({ book: name, words: texts[i]!.slice(0, opening) })),
    words,
    numbers,
    spelling,
    said,
    joining: words
      .map((word, number) => [word, times[number]!] as const)
      .sort((a, b) => b[1] - a[1])
      .slice(0, JOINING_WORDS),
  };
}

export class Tongue {
  readonly #books: readonly Book[];
  #learnt: Knowledge | null = null;

  constructor(books: readonly Book[]) {
    this.#books = books;
  }

  get #knowledge(): Knowledge {
    return (this.#learnt ??= learn(this.#books));
  }

  bookOpenedBy(path: Path): string | null {
    const opening = this.#knowledge.openings.find(
      ({ words }) => words.length === path.length && startsWith(path, words),
    );
    return opening?.book ?? null;
  }

  #allOffers(path: Path): string[] {
    const { joining, numbers, openings, said, words: known } = this.#knowledge;
    const seed = path.join(" ").toLowerCase();
    const [beforeLast, last] = [STOP, ...path].slice(-2).map((word) => word.toLowerCase());
    const after = last === undefined ? beforeLast : last;
    const [start, end] = [numbers.get(beforeLast!)!, numbers.get(after!)!];
    const places: number[] = [];
    for (let i = said.indexOf(end); i >= 0; i = said.indexOf(end, i + 1)) places.push(i);
    const next = (from: readonly number[]) =>
      counted(from.filter((i) => i + 1 < said.length).map((i) => known[said[i + 1]!]!));
    const begun = openings
      .filter(({ words }) => words.length > path.length && startsWith(words, path))
      .map(({ words }) => words[path.length]!.toLowerCase());
    const offers = new Set([
      ...begun,
      ...drawn(next(places.filter((i) => said[i - 1] === start)), seed),
      ...drawn(next(places), seed),
    ]);
    for (const word of UNSAID) offers.delete(word);
    if (after === STOP) offers.delete(STOP);
    for (const word of drawn(joining, seed)) {
      if (offers.size % DOORWAYS === 0 && offers.size >= DOORWAYS * FEWEST_TURNS) break;
      if (word !== after) offers.add(word);
    }
    return [...offers];
  }

  pages(path: Path): readonly Page[] {
    const { numbers, spelling } = this.#knowledge;
    const all = this.#allOffers(path);
    const said = path.join(" ").toLowerCase();
    return Array.from({ length: all.length / DOORWAYS }, (_, turn) =>
      all
        .slice(turn * DOORWAYS, (turn + 1) * DOORWAYS)
        .map((word) => ({ word, draw: hash(`${said} ${word}`, 4) }))
        .sort((a, b) => a.draw - b.draw)
        .map(({ word }) => spelling[numbers.get(word)!]!),
    );
  }
}
