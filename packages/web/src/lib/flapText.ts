export type FlapText = readonly (readonly string[])[];

export interface FlapMessage {
  readonly text: FlapText;
  readonly previous: FlapText;
  readonly changedAt: number;
}

const segmenter = new Intl.Segmenter();
const ELLIPSIS = "…";

function split(text: string): readonly string[] {
  return Array.from(segmenter.segment(text), ({ segment }) => segment);
}

function wrap(words: readonly (readonly string[])[], columns: number): readonly (readonly string[])[] {
  const lines: (readonly string[])[] = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last && last.length + 1 + word.length <= columns) lines[lines.length - 1] = [...last, " ", ...word];
    else lines.push(word);
  }
  return lines;
}

export function layoutFlapText(title: string, maxColumns: number, maxRows: number): FlapText {
  const words = title.toUpperCase().trim().split(/\s+/).map(split);
  const longestWord = Math.max(...words.map((word) => word.length));
  const lines = wrap(words, maxColumns);
  if (lines.length <= maxRows && longestWord <= maxColumns) {
    let columns = maxColumns;
    while (columns > longestWord && wrap(words, columns - 1).length === lines.length) columns -= 1;
    return wrap(words, columns);
  }
  const tooLong = lines.findIndex((line) => line.length > maxColumns);
  const cut = tooLong === -1 ? maxRows - 1 : Math.min(tooLong, maxRows - 1);
  const rest = lines.slice(cut).flatMap((line, index) => (index === 0 ? line : [" ", ...line]));
  return [...lines.slice(0, cut), [...rest.slice(0, maxColumns - 1), ELLIPSIS]];
}

export function changeFlapMessage(current: FlapMessage | undefined, text: FlapText, now: number): FlapMessage {
  if (!current) return { text, previous: [], changedAt: now };
  const isSame = current.text.length === text.length && current.text.every((line, row) => line.join("") === text[row]!.join(""));
  return isSame ? current : { text, previous: current.text, changedAt: now };
}
