const SENTENCE_END = /[.!?…]+["'»”)\]]*(?=\s)|\n+/g;

export function completeSentencesLength(text: string): number {
  let end = 0;
  for (const match of text.matchAll(SENTENCE_END)) {
    end = match.index + match[0].length;
  }
  return end;
}
