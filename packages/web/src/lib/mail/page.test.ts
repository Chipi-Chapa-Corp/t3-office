import { type Digest, DIGEST_LINES, type DigestLine, LONGEST_LETTER_LINE, type NewsKind } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { PAGE, layPage, linkAt } from "./page.ts";

const line = (about: NewsKind, i: number, title = "New lamps", question: string | null = null): DigestLine => ({ about, hostId: "h", threadId: `${about}${i}`, title, question });
const digest = (lines: DigestLine[], counts: Digest["counts"]): Digest => ({ kind: "digest", id: "d", at: 0, since: 0, lines, counts });

describe("the page of a letter", () => {
  it("holds the fullest letter there can be", () => {
    const long = "Ш".repeat(LONGEST_LETTER_LINE);
    for (const shares of [[6, 0, 0], [4, 1, 1], [2, 2, 2], [0, 0, 6]] as const) {
      const kinds = (["waiting", "broken", "done"] as const).flatMap((kind, i) => Array.from({ length: shares[i]! }, (_, n) => line(kind, n, long, kind === "waiting" ? long : null)));
      expect(kinds).toHaveLength(DIGEST_LINES);
      const { strokes } = layPage(digest(kinds, { waiting: 120, broken: 120, done: 120 }));
      const across = strokes.flatMap(({ path }) => path.filter((_, i) => i % 2 === 0));
      const down = strokes.flatMap(({ path }) => path.filter((_, i) => i % 2 === 1));
      expect(Math.max(...across)).toBeLessThanOrEqual(PAGE.width);
      expect(Math.max(...down)).toBeLessThanOrEqual(PAGE.height);
    }
  });

  it("opens the thread of the line that is pressed", () => {
    const page = layPage(digest([line("waiting", 1, "Search", "Which plan?"), line("done", 2)], { waiting: 1, broken: 0, done: 1 }));
    const [first, second] = page.links;
    expect(first!.bottom).toBeLessThanOrEqual(second!.top);
    expect(page.links.map(({ top, bottom }) => linkAt(page, (top + bottom) / 2)?.threadId)).toEqual(["waiting1", "done2"]);
    expect(linkAt(page, 0)).toBeNull();
  });
});
