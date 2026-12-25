import { type Digest, type Letter, type NewsKind } from "@t3-office/protocol";
import { writeByHand } from "./handwriting.ts";

export const PAGE = { width: 1000, height: 1300 } as const;
const MARGIN = 90;
const WRITTEN = PAGE.width - 2 * MARGIN;
const INDENT = 46;
const ASKED_AT_LENGTH = 2;
const INK = { black: "#101115", blue: "#0a3a9c", red: "#bd1414", green: "#057a33" } as const;

const ABOUT: Readonly<Record<NewsKind, { readonly ink: string; readonly say: (count: number) => string }>> = {
  waiting: { ink: INK.red, say: (count) => (count === 1 ? "1 waits for you" : `${count} wait for you`) },
  broken: { ink: INK.blue, say: (count) => `${count} broke` },
  done: { ink: INK.green, say: (count) => `${count} done` },
};
const KINDS = Object.keys(ABOUT) as NewsKind[];

export interface PageLink {
  readonly hostId: string;
  readonly threadId: string;
  readonly top: number;
  readonly bottom: number;
}

interface Stroke {
  readonly ink: string;
  readonly width: number;
  readonly path: readonly number[];
}

export interface Page {
  readonly strokes: readonly Stroke[];
  readonly links: readonly PageLink[];
}

class Quill {
  readonly strokes: Stroke[] = [];
  y = MARGIN;

  write(text: string, ink: string, size: number, indent = 0, rows = Infinity): void {
    const on = (words: string) => writeByHand(words, MARGIN + indent, this.y, size, WRITTEN - indent);
    let [hand, kept] = [on(text), text.length];
    while (hand.lines.length > rows) {
      kept = Math.floor(kept * 0.94);
      hand = on(`${text.slice(0, kept).trimEnd()}…`);
    }
    const { strokes, height } = hand;
    for (const path of strokes) this.strokes.push({ ink, width: size * 0.11, path });
    this.y += height;
  }

  underline(): void {
    this.strokes.push({ ink: INK.black, width: 5, path: [MARGIN, this.y + 22, PAGE.width / 2, this.y + 17, PAGE.width - MARGIN * 2, this.y + 24] });
    this.y += 24;
  }
}

function tell({ counts, lines }: Digest, quill: Quill): PageLink[] {
  const links: PageLink[] = [];
  quill.y += 18;
  quill.write("While you were away", INK.black, 54);
  quill.underline();
  for (const kind of KINDS) {
    if (counts[kind] === 0) continue;
    quill.y += 52;
    quill.write(ABOUT[kind].say(counts[kind]), ABOUT[kind].ink, 50);
    const named = lines.filter(({ about }) => about === kind);
    for (const { hostId, threadId, title, question } of named) {
      quill.y += 24;
      const top = quill.y - 14;
      quill.write(title, INK.black, 38, INDENT, 1);
      if (question) {
        quill.y += 14;
        quill.write(question, INK.black, 27, INDENT * 2, named.length > ASKED_AT_LENGTH ? 1 : 2);
      }
      links.push({ hostId, threadId, top, bottom: quill.y + 14 });
    }
    const rest = counts[kind] - named.length;
    if (rest > 0 && named.length > 0) {
      quill.y += 26;
      quill.write(`and ${rest} more`, INK.black, 27, INDENT);
    }
  }
  return links;
}

export function layPage(letter: Letter): Page {
  const quill = new Quill();
  if (letter.kind === "digest") {
    const links = tell(letter, quill);
    return { strokes: quill.strokes, links };
  }
  for (const line of letter.lines) {
    quill.write(line, INK.black, 44);
    quill.y += 34;
  }
  quill.y += 30;
  quill.write(letter.from, INK.blue, 50, WRITTEN / 2);
  return { strokes: quill.strokes, links: [] };
}

export const linkAt = ({ links }: Page, y: number): PageLink | null => links.find(({ top, bottom }) => y >= top && y <= bottom) ?? null;
