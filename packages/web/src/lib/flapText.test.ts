import { describe, expect, it } from "vitest";
import { changeFlapMessage, layoutFlapText } from "./flapText.ts";

const lines = (title: string, columns: number, rows: number) => layoutFlapText(title, columns, rows).map((line) => line.join(""));

describe("layoutFlapText", () => {
  it("keeps a short title on one row", () => {
    expect(lines("Docs", 18, 2)).toEqual(["DOCS"]);
  });

  it("balances the rows so the board stays narrow", () => {
    expect(lines("Search API: переписать ранжирование", 24, 2)).toEqual(["SEARCH API: ПЕРЕПИСАТЬ", "РАНЖИРОВАНИЕ"]);
    expect(lines("Обновить старые зависимости", 18, 2)).toEqual(["ОБНОВИТЬ СТАРЫЕ", "ЗАВИСИМОСТИ"]);
  });

  it("gives an emoji a single flap", () => {
    expect(layoutFlapText("👩‍🚀 ok", 18, 2)).toEqual([["👩‍🚀", " ", "O", "K"]]);
  });

  it("fits any title on the board and only ever cuts its end", () => {
    const words = ["T3", "видно", "ранжирование", "🤖", "https://example.com/a/very/long/path", "и"];
    for (let seed = 0; seed < 2000; seed += 1) {
      const title = Array.from({ length: 1 + (seed % 14) }, (_, i) => words[(seed * 7 + i * i * 3) % words.length]!).join("  ");
      const board = layoutFlapText(title, 18, 1 + (seed % 3));
      expect(board.length).toBeLessThanOrEqual(1 + (seed % 3));
      for (const line of board) expect(line.length).toBeLessThanOrEqual(18);
      const shown = board.map((line) => line.join("")).join(" ");
      const wanted = title.replace(/\s+/g, " ").toUpperCase();
      expect(shown === wanted || (shown.endsWith("…") && wanted.startsWith(shown.slice(0, -1)))).toBe(true);
    }
  });
});

describe("changeFlapMessage", () => {
  const docs = layoutFlapText("Docs", 18, 2);
  const tests = layoutFlapText("Tests", 18, 2);

  it("does not flip again when the office is rebuilt with the same task", () => {
    const shown = changeFlapMessage(undefined, docs, 1);
    expect(changeFlapMessage(shown, layoutFlapText("Docs", 18, 2), 9)).toBe(shown);
  });

  it("flips from the old task to the new one", () => {
    const shown = changeFlapMessage(undefined, docs, 1);
    expect(changeFlapMessage(shown, tests, 9)).toEqual({ text: tests, previous: docs, changedAt: 9 });
  });
});
