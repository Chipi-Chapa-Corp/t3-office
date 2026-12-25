const SENTENCE_END = /[.!?…]+["'»”)\]]*(?=\s)|\n+/g;
export function completeSentencesLength(text) {
    let end = 0;
    for (const match of text.matchAll(SENTENCE_END)) {
        end = match.index + match[0].length;
    }
    return end;
}
export function splitSentences(text) {
    const ends = Array.from(text.matchAll(SENTENCE_END), (match) => match.index + match[0].length);
    return [...ends, text.length]
        .map((end, index) => text.slice(ends[index - 1] ?? 0, end))
        .filter((sentence) => /[\p{L}\p{N}]/u.test(sentence));
}
