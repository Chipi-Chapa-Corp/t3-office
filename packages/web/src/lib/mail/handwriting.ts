const GLYPHS: Readonly<Record<string, string>> = {
  a: "6 1a2b5b6a64 68280605144466", b: "6 0e04 090b6b640406", c: "5 5a5b0b045455", d: "6 6e64 696b0b046466", e: "6 0868686b0b046465", f: "5 5e2e2a24 0b4b", g: "6 696b0b046466 6b63600001",
  h: "6 0e04 080b6b6764", i: "0 0b04 0d0e", j: "2 2b222000 2d2e", k: "5 0e04 5b07 2954", l: "2 0e050424", m: "8 0b04 080b4b4844 484b8b8884", n: "6 0b04 080b6b6764", o: "6 3b0b04646b3b",
  p: "6 0b00 090b6b640406", q: "6 6b60 696b0b046466", r: "4 0b04 080b4b4a", s: "5 5a5b0b0857540405", t: "4 2e252444 0b4b", u: "6 0b07046467 6b64", v: "6 0b34346b", w: "8 0b24244b4b64648b",
  x: "6 0b64 6b04", y: "6 0b34 6b20", z: "6 0b6b6b040464",
  A: "8 044e4e84 2868", B: "7 0e04 0e6e6909 09797404", C: "7 7c7e0e047476", D: "7 0e04 0e7e7404", E: "6 6e0e0e040464 0959", F: "6 6e0e0e04 0959", G: "7 7c7e0e0474797949", H: "7 0e04 7e74 0979",
  I: "0 0e04", J: "5 5e540406", K: "7 0e04 7e08 2a74", L: "6 0e040464", M: "8 040e0e47478e8e84", N: "7 040e0e74747e", O: "8 4e0e04848e4e", P: "7 0e04 0e7e7808", Q: "8 4e0e04848e4e 5783",
  R: "7 0e04 0e7e7808 3874", S: "6 6c6e0e0969640406", T: "8 0e8e 4e44", U: "7 0e04747e", V: "8 0e44448e", W: "a 0e34345c5c7474ae", X: "7 0e74 7e04", Y: "8 0e49498e 4944", Z: "7 0e7e7e040474",
  0: "6 3e0e04646e3e", 1: "3 0b3e3e34", 2: "6 0c0e6e69040464", 3: "6 0e6e6e2a2a6a640405", 4: "7 4e070777 5a54", 5: "6 5e0e0e09 096b640405", 6: "6 5e0c04646a0a06", 7: "6 0e6e6e24",
  8: "6 3a0a0e6e6a3a 3a0a04646a3a", 9: "6 14666e0e08686c",
  ".": "0 0405", ",": "1 1502", "!": "0 0e08 0504", "?": "5 0c0e5e5a2827 2524", ":": "0 0504 0a09", ";": "1 1502 1a19", "-": "4 0848", "–": "6 0868", "—": "8 0888", "+": "6 0868 3b35", "=": "6 0a6a 0666",
  _: "6 0363", "/": "5 035e", "\\": "5 0e53", "|": "0 0f02", "(": "3 3f0c0532", ")": "3 0f3c3502", "[": "2 2f0f0f020222", "]": "2 0f2f2f222202", "{": "3 3f1f1908 08171232", "}": "3 0f2f2938 38272202",
  "<": "5 5c080854", ">": "5 0c585804", "*": "6 3d37 0b69 6b09", "#": "6 2d13 5d43 0a6a 0666", "%": "6 1e0e0b2b2e1e 574744646757 046e", "&": "7 741b1e4e4b07045478", "@": "8 5b3b37575b 5b56868e0e0474",
  "'": "0 0e0b", '"': "2 0e0b 2e2b", "`": "1 0e1c", "^": "6 0b3e3e6b", "~": "6 070a3a37676a", $: "6 6c6e0e0969640406 3f33", "€": "7 7c7e0e047476 0949", "№": "b 040e0e64646e 9b7b78b8bb9b", "°": "2 1e0e0b2b2e1e",
  "→": "8 0888 5b888855", "←": "8 0888 3b080835", "↑": "6 3e34 0b3e3e6b", "↓": "6 3e34 07343467", "✓": "8 0834348e", "•": "0 0809", "×": "6 0a64 6a04", "…": "6 0405 3435 6465", "□": "6 0b04040464646b6b0b",
  б: "6 6e0d04646b0b07", в: "6 0b04 0b5b5808 08686404", г: "5 040b0b5b", ґ: "5 040b0b5b5b5d", д: "8 020404848482 143b3b7b7b74", ж: "8 0b84 8b04 4b44", з: "5 0a0b5b5828 2858540405", и: "6 0b04046b6b64",
  й: "6 0b04046b6b64 1e1d5d5e", ї: "2 1b14 0d0e 2d2e", ё: "6 0868686b0b046465 1d1e 5d5e", к: "5 0b04 5b07 2854", л: "6 042b2b6b6b64", м: "8 040b0b45458b8b84", н: "6 0b04 6b64 0868", п: "6 040b0b6b6b64",
  т: "6 0b6b 3b34", ф: "8 4e41 4b0b04848b4b", ц: "7 0b0404747472 6b64", ч: "6 0b0767 6b64", ш: "8 0b040484848b 4b44", щ: "9 0b0404949492 4b44 8b84", ъ: "7 0b2b2b24 28787424", ы: "8 0b04 08585404 8b84",
  ь: "6 0b04 08686404", э: "5 0a0b5b540405 2858", ю: "9 0b04 0838 6b3b34949b6b", я: "6 6b64 6b0b0868 3804", є: "5 5a5b0b045455 0838",
  Б: "7 6e0e0e04 0a7a7404", Г: "6 040e0e6e", Ґ: "6 040e0e6e6e6g", Д: "9 020404949492 143e3e8e8e84", Ж: "a 0ea4 ae04 5e54", З: "6 0c0e6e6929 2969640406", И: "7 0e04047e7e74", Й: "7 0e04047e7e74 2h2f5f5h",
  Ї: "2 1e14 0g0h 2g2h", Ё: "6 6e0e0e040464 0959 1g1h 5g5h", Л: "7 042e2e7e7e74", П: "7 040e0e7e7e74", У: "7 0e38 7e3404", Ф: "8 4f43 4d0d06868d4d", Ц: "8 0e0404848482 7e74", Ч: "7 0e0878 7e74",
  Ш: "a 0e0404a4a4ae 5e54", Щ: "b 0e0404b4b4b2 5e54 aea4", Ъ: "8 0e2e2e24 2a8a8424", Ы: "9 0e04 0a6a6404 9e94", Ь: "7 0e04 0a7a7404", Э: "7 0c0e7e740406 3979", Ю: "b 0e04 0949 7e4e44b4be7e",
  Я: "7 7e74 7e0e0979 3904", Є: "7 7c7e0e047476 0949",
};
const TWINS: Readonly<Record<string, string>> = {
  а: "a", е: "e", о: "o", р: "p", с: "c", у: "y", х: "x", і: "i", А: "A", В: "B", Е: "E", К: "K", М: "M", Н: "H", О: "O", Р: "P", С: "C", Т: "T", Х: "X", І: "I",
  "“": '"', "”": '"', "«": '"', "»": '"', "„": '"', "’": "'", "‘": "'", "ʼ": "'", "·": "•", "✔": "✓", "\u00a0": " ",
};

const BASELINE = 4;
const CAPITAL = 10;
const GAP = 2.6;
const SPACE = 5;
const LINE = 17;
const UNSTEADY = { up: 0.35, turn: 0.035 } as const;

interface Glyph {
  readonly width: number;
  readonly strokes: readonly (readonly number[])[];
}

export interface Handwriting {
  readonly strokes: readonly (readonly number[])[];
  readonly lines: readonly string[];
  readonly width: number;
  readonly height: number;
  readonly isBroken: boolean;
}

const known = new Map<string, Glyph>();

function soften(stroke: readonly number[]): number[] {
  if (stroke.length < 6) return [...stroke];
  const last = stroke.length - 2;
  const isClosed = stroke[0] === stroke[last] && stroke[1] === stroke[last + 1];
  const soft = isClosed ? [] : stroke.slice(0, 2);
  for (let i = 0; i < last; i += 2) {
    const at = (share: number) => [0, 1].map((axis) => stroke[i + axis]! * (1 - share) + stroke[i + 2 + axis]! * share);
    if (i > 0 || isClosed) soft.push(...at(0.27));
    if (i < last - 2 || isClosed) soft.push(...at(0.73));
  }
  return [...soft, ...(isClosed ? soft.slice(0, 2) : stroke.slice(last))];
}

function readGlyph(character: string): Glyph {
  const ready = known.get(character);
  if (ready) return ready;
  const plain = character.normalize("NFD")[0]!;
  const [width, ...strokes] = (GLYPHS[character] ?? GLYPHS[plain] ?? GLYPHS["□"]!).split(" ");
  const glyph = { width: parseInt(width!, 36), strokes: strokes.map((stroke) => soften(soften([...stroke].map((digit, i) => parseInt(digit, 36) - (i % 2 ? BASELINE : 0))))) };
  known.set(character, glyph);
  return glyph;
}

const advanceOf = (character: string): number => (character === " " ? SPACE : readGlyph(character).width + GAP);
const widthOf = (word: string): number => [...word].reduce((width, character) => width + advanceOf(character), 0);

function wrap(text: string, widest: number): string[] {
  return text.split("\n").flatMap((paragraph) => {
    const lines = [""];
    for (const word of paragraph.split(" ")) {
      const line = lines.at(-1)!;
      if (line && widthOf(`${line} ${word}`) > widest) lines.push("");
      for (const character of lines.at(-1) ? ` ${word}` : word) {
        if (widthOf(lines.at(-1)! + character) > widest && lines.at(-1)) lines.push("");
        lines[lines.length - 1] += character;
      }
    }
    return lines;
  });
}

export function writeByHand(text: string, x: number, y: number, size: number, widest: number): Handwriting {
  const scale = size / CAPITAL;
  const readable = [...text.replaceAll("\t", " ")].map((character) => TWINS[character] ?? character).join("");
  const lines = wrap(readable, widest / scale);
  const strokes: number[][] = [];
  let count = 0;
  lines.forEach((line, row) => {
    let along = 0;
    const base = y + size + row * LINE * scale;
    for (const character of line) {
      count += 1;
      if (character !== " ") {
        const up = Math.sin(count * 12.9898) * UNSTEADY.up;
        const turn = Math.sin(count * 78.233) * UNSTEADY.turn;
        for (const stroke of readGlyph(character).strokes) {
          strokes.push(stroke.map((value, i) => (i % 2 ? base - (value + up + stroke[i - 1]! * turn) * scale : x + (along + value - stroke[i + 1]! * turn) * scale)));
        }
      }
      along += advanceOf(character);
    }
  });
  const isBroken = readable.split(/\s/).some((word) => widthOf(word) * scale > widest);
  return { strokes, lines, isBroken, width: Math.max(...lines.map(widthOf)) * scale, height: (lines.length - 1) * LINE * scale + size };
}
