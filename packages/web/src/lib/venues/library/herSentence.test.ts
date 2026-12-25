import type { Bench } from "@t3-office/protocol";
import { beforeEach, describe, expect, it } from "vitest";
import { BOOKS } from "./books.ts";
import { HerSentence } from "./herSentence.ts";
import { STOP } from "./wing/sentence.ts";
import { Tongue } from "./wing/tongue.ts";

const DAY = 86_400_000;
const tongue = new Tongue(BOOKS);
let notes: Map<string, Bench>;
let writer: { person: string; at: number };
let hers: HerSentence;

function openBook(): HerSentence {
  return new HerSentence(
    {
      read: (name) => notes.get(name) ?? null,
      write: (name, work) => void notes.set(name, { id: name, work, by: writer.person, at: writer.at }),
    },
    tongue,
  );
}

beforeEach(() => {
  notes = new Map();
  writer = { person: "ann", at: 100 * DAY };
  hers = openBook();
});

describe("the sentence everybody finishes", () => {
  it("takes one word a day from each person", () => {
    const [before] = [hers.page.words.length];
    expect(hers.mayWrite("ann", writer.at)).toBe(true);
    hers.add(3);
    expect(hers.page.words).toHaveLength(before + 1);
    expect(hers.mayWrite("ann", writer.at + 1000)).toBe(false);
    expect(hers.mayWrite("bob", writer.at + 1000)).toBe(true);
    expect(hers.mayWrite("ann", writer.at + DAY)).toBe(true);
  });

  it("only ever contains words from the books, whatever a note says", () => {
    const known = new Set(tongue.pages([]).flat().map((word) => word.toLowerCase()));
    const said = new Set(BOOKS.flatMap(({ text }) => text.toLowerCase().match(/[\p{L}\d]+(?:[’-][\p{L}\d]+)*/gu)!));
    const start = hers.page.words.length;
    for (const work of ["7", "999999", "-4", "something rude", ""]) {
      hers.add(0);
      const last = [...notes.keys()].at(-1)!;
      notes.set(last, { ...notes.get(last)!, work });
    }
    expect(known.size).toBeGreaterThan(20);
    for (const word of openBook().page.words.slice(start)) expect(said.has(word.toLowerCase())).toBe(true);
  });

  it("reads the same for everybody and comes to an end", () => {
    const start = hers.page.words.length;
    for (let i = 0; !hers.page.isDone; i += 1) {
      writer = { person: `guest ${i}`, at: writer.at + 1000 };
      hers.add(i % 7);
      expect(openBook().page).toEqual(hers.page);
    }
    const { words, line } = hers.page;
    expect(words.at(-1)).toBe(STOP);
    expect(words.length - start).toBeGreaterThan(8);
    expect(words.length - start).toBeLessThanOrEqual(40);
    expect(hers.mayWrite("somebody new", writer.at)).toBe(false);
    hers.turnOver(writer.at + DAY / 2);
    expect(hers.page.line).toBe(line);
    hers.turnOver(writer.at + DAY + 1);
    expect(hers.page.line).toBe(line + 1);
    expect(hers.page.isDone).toBe(false);
  });
});
