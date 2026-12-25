import { describe, expect, it } from "vitest";
import { BOOKS } from "../books.ts";
import { moodOf } from "./mood.ts";
import { copyOf, type Path, STOP, wordsOf, written } from "./sentence.ts";
import { DOORWAYS, Tongue } from "./tongue.ts";

const tongue = new Tongue(BOOKS);

function stroll(steps: number, first: number): Path[] {
  const paths: Path[] = [[]];
  for (let i = 0; i < steps; i++) {
    const path = paths[i]!;
    paths.push([...path, tongue.pages(path)[i % 3]![(first + i * i) % DOORWAYS]!]);
  }
  return paths;
}

const STROLLS = [0, 1, 2, 3, 4].flatMap((first) => stroll(40, first));

describe("the words over the doors", () => {
  it.each(BOOKS)("$title opens for whoever walks its first words", ({ name, text, opening }) => {
    const words = wordsOf(text).slice(0, opening);
    words.forEach((word, i) => {
      const offers = tongue.pages(words.slice(0, i)).slice(0, 2).flat();
      expect(offers.map((offer) => offer.toLowerCase())).toContain(word.toLowerCase());
    });
    expect(tongue.bookOpenedBy(words)).toBe(name);
    expect(tongue.bookOpenedBy(words.slice(0, -1))).toBeNull();
  });

  it("gives every room five different words, whatever was said before", () => {
    for (const path of STROLLS) {
      expect(new Set(tongue.pages(path)[0]).size).toBe(DOORWAYS);
    }
  });

  it("shows no word twice while the words are turned over", () => {
    for (const path of STROLLS.slice(0, 40)) {
      const words = tongue.pages(path).flat();
      expect(new Set(words).size).toBe(words.length);
      expect(words.length % DOORWAYS).toBe(0);
    }
  });

  it("offers everybody the same words in the same room", () => {
    const another = new Tongue(BOOKS);
    for (const path of STROLLS) {
      const shouted = path.map((word) => word.toUpperCase());
      expect(another.pages(shouted)).toEqual(tongue.pages(path));
    }
  });

  it("never offers a full stop where nothing was said", () => {
    for (const path of [[], ["Call", "me", STOP]]) {
      expect(tongue.pages(path).flat()).not.toContain(STOP);
    }
  });
});

describe("a sentence", () => {
  it("is written the way a book prints it", () => {
    expect(written(["call", "me", STOP, "there", "was", "Alice"])).toBe("Call me. There was Alice");
  });

  it("is a different room after every word and the same one for everybody", () => {
    const copies = STROLLS.map(copyOf);
    const sentences = STROLLS.map((path) => path.join(" ").toLowerCase());
    expect(new Set(copies).size).toBe(new Set(sentences).size);
    expect(copyOf(["Call", "ME"])).toBe(copyOf(["call", "me"]));
    for (const copy of copies) expect(copy).toMatch(/^[a-z0-9]{1,24}$/);
  });
});

describe("the mood of a room", () => {
  it("is strongest right after the word and fades with every door", () => {
    const heard = moodOf(["the", "sea"]).sea;
    const later = moodOf(["the", "sea", "and"]).sea;
    expect(heard).toBe(1);
    expect(later).toBeLessThan(heard);
    expect(later).toBeGreaterThan(0);
    expect(moodOf(["the"]).sea).toBe(0);
  });

  it("answers most sentences with something", () => {
    const moved = STROLLS.filter((path) => Object.values(moodOf(path)).some((x) => x > 0.3));
    expect(moved.length / STROLLS.length).toBeGreaterThan(0.5);
  });
});
