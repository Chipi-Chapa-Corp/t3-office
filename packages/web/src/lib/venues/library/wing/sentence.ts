export type Path = readonly string[];

export const STOP = ".";

const WORD_OR_STOP = /[\p{L}\d]+(?:[’-][\p{L}\d]+)*|[.!?]/gu;
const TITLE = /\b(Mr|Mrs|Dr|St)\./g;

export function wordsOf(text: string): string[] {
  return (text.replace(TITLE, "$1").match(WORD_OR_STOP) ?? []).map((token) =>
    /[.!?]/.test(token) ? STOP : token,
  );
}

export function isSame(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

export function startsWith(path: Path, start: Path): boolean {
  return path.length >= start.length && start.every((word, i) => isSame(word, path[i]!));
}

export function written(path: Path): string {
  return path.reduce((text, word, i) => {
    if (word === STOP) return `${text}.`;
    const isFirst = i === 0 || path[i - 1] === STOP;
    return `${text}${i === 0 ? "" : " "}${isFirst ? word[0]!.toUpperCase() + word.slice(1) : word}`;
  }, "");
}

export function hash(text: string, seed: number): number {
  let sum = seed ^ 0x811c9dc5;
  for (let i = 0; i < text.length; i++) sum = Math.imul(sum ^ text.charCodeAt(i), 0x01000193);
  sum = Math.imul(sum ^ (sum >>> 15), 0x2c1b3c6d);
  sum = Math.imul(sum ^ (sum >>> 12), 0x297a2d39);
  return (sum ^ (sum >>> 15)) >>> 0;
}

export function copyOf(path: Path): string {
  const said = path.join(" ").toLowerCase();
  return [1, 2].map((seed) => hash(said, seed).toString(36).padStart(7, "0")).join("");
}
