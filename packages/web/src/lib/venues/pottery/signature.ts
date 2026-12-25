import { MATTE_CODE, type PackedGeometry, TO_UNIT } from "../../world/kitFormat.ts";
import { advanceOf, STROKES, widthOfText } from "../../world/lettering.ts";
import { blend } from "../../world/sculptor.ts";
import { radiusAt } from "./clay.ts";
import { CLAY_TONES } from "./glazes.ts";
import type { Pot } from "./pot.ts";

type Line = readonly (readonly [across: number, up: number])[];

const DIGITS = 36;
const LETTER = 3;
const LONGEST = 12;
const LEFT_OUT = DIGITS ** LETTER;
const [TALLEST, SHARE_OF_FOOT] = [0.022, 1.5];
const BELOW_THE_FOOT = 0.0004;
const STYLUS = { from: 0.17, to: 0.11, finest: 0.0014 } as const;
const ROW = 1.3;
const UNSTEADY = 0.09;
const SCRATCHED = 0x2a1a12;
const A_CROSS = "X";
const CYRILLIC: Readonly<Record<string, readonly Line[]>> = {
  А: STROKES.A!,
  Б: [[[0.5, 1], [0, 1], [0, 0], [0.34, 0], [0.54, 0.14], [0.54, 0.4], [0.34, 0.54], [0, 0.54]]],
  В: STROKES.B!,
  Г: [[[0, 0], [0, 1], [0.5, 1]]],
  Ґ: [[[0, 0], [0, 0.9], [0.5, 0.9], [0.5, 1.12]]],
  Д: [[[0, -0.14], [0, 0], [0.6, 0], [0.6, -0.14]], [[0.1, 0], [0.24, 1], [0.5, 1], [0.5, 0]]],
  Е: STROKES.E!,
  Є: [[[0.56, 0.86], [0.32, 1], [0.05, 0.8], [0, 0.5], [0.05, 0.2], [0.32, 0], [0.56, 0.14]], [[0, 0.5], [0.4, 0.5]]],
  Ж: [[[0.3, 0], [0.3, 1]], [[0, 1], [0.6, 0]], [[0.6, 1], [0, 0]]],
  З: STROKES["3"]!,
  И: [[[0, 1], [0, 0], [0.56, 1], [0.56, 0]]],
  І: STROKES.I!,
  К: STROKES.K!,
  Л: [[[0, 0], [0.12, 0.12], [0.2, 1], [0.56, 1], [0.56, 0]]],
  М: STROKES.M!,
  Н: STROKES.H!,
  О: STROKES.O!,
  П: [[[0, 0], [0, 1], [0.56, 1], [0.56, 0]]],
  Р: STROKES.P!,
  С: STROKES.C!,
  Т: STROKES.T!,
  У: [[[0, 1], [0.3, 0.44]], [[0.58, 1], [0.2, 0], [0.04, 0]]],
  Ф: [[[0.3, 0], [0.3, 1]], [[0.3, 0.84], [0.06, 0.76], [0, 0.56], [0.06, 0.36], [0.3, 0.28], [0.54, 0.36], [0.6, 0.56], [0.54, 0.76], [0.3, 0.84]]],
  Х: STROKES.X!,
  Ц: [[[0, 1], [0, 0], [0.6, 0], [0.6, -0.16]], [[0.5, 1], [0.5, 0]]],
  Ч: [[[0, 1], [0, 0.6], [0.14, 0.46], [0.52, 0.46]], [[0.52, 1], [0.52, 0]]],
  Ш: [[[0, 1], [0, 0], [0.6, 0], [0.6, 1]], [[0.3, 1], [0.3, 0]]],
  Щ: [[[0, 1], [0, 0], [0.62, 0], [0.62, -0.16]], [[0.27, 1], [0.27, 0]], [[0.54, 1], [0.54, 0]]],
  Ъ: [[[0, 1], [0.16, 1], [0.16, 0], [0.42, 0], [0.56, 0.14], [0.56, 0.36], [0.42, 0.5], [0.16, 0.5]]],
  Ы: [[[0, 1], [0, 0], [0.24, 0], [0.38, 0.14], [0.38, 0.36], [0.24, 0.5], [0, 0.5]], [[0.58, 1], [0.58, 0]]],
  Ь: [[[0, 1], [0, 0], [0.34, 0], [0.52, 0.14], [0.52, 0.38], [0.34, 0.52], [0, 0.52]]],
  Э: [[[0, 0.86], [0.26, 1], [0.52, 0.8], [0.57, 0.5], [0.52, 0.2], [0.26, 0], [0, 0.14]], [[0.57, 0.5], [0.18, 0.5]]],
  Ю: [[[0, 0], [0, 1]], [[0, 0.5], [0.2, 0.5]], [[0.4, 1], [0.24, 0.82], [0.2, 0.5], [0.24, 0.18], [0.4, 0], [0.56, 0.18], [0.6, 0.5], [0.56, 0.82], [0.4, 1]]],
  Я: [[[0.56, 0], [0.56, 1], [0.2, 1], [0.02, 0.86], [0.02, 0.64], [0.2, 0.5], [0.56, 0.5]], [[0.28, 0.5], [0, 0]]],
};
const LETTERS: Readonly<Record<string, readonly Line[]>> = { ...STROKES, ...CYRILLIC, " ": [] };

export const writeName = (name: string): string =>
  [...name.trim()]
    .filter((letter) => letter.length === 1 && letter.charCodeAt(0) < LEFT_OUT)
    .slice(0, LONGEST)
    .map((letter) => letter.charCodeAt(0).toString(DIGITS).padStart(LETTER, "0"))
    .join("");

export const readName = (written: string): string =>
  Array.from({ length: written.length / LETTER }, (_, i) => String.fromCharCode(parseInt(written.slice(i * LETTER, (i + 1) * LETTER), DIGITS))).join("");

export const lettersOf = (name: string): string => [...name.normalize("NFD").toUpperCase()].filter((letter) => letter in LETTERS).join("").trim() || A_CROSS;

function strokesOf(text: string, size: number, seed: number, height: number): Line[] {
  let from = -widthOfText(text) / 2;
  return [...text].flatMap((letter, i) => {
    const lean = Math.sin(seed * 1.7 + i * 2.3) * UNSTEADY;
    const [middle, lift] = [from + 0.3, height + Math.sin(seed + i * 1.9) * UNSTEADY];
    from += advanceOf(letter);
    return LETTERS[letter]!.map((line) => line.map(([x, up]) => {
      const [across, above] = [x - 0.3, up - 0.5];
      return [(middle + across * Math.cos(lean) - above * Math.sin(lean)) * size, (lift + across * Math.sin(lean) + above * Math.cos(lean)) * size] as const;
    }));
  });
}

export function signPot({ position, normal, tone, index }: PackedGeometry, { clay, state, seed }: Pot, name: string): PackedGeometry {
  const rows = lettersOf(name).split(" ").filter((row) => row !== "");
  const size = Math.min(TALLEST, (radiusAt(clay, 0) * SHARE_OF_FOOT) / Math.max(rows.length * ROW, ...rows.map(widthOfText)));
  const strokes = rows.flatMap((row, i) => strokesOf(row, size, seed + i, ((rows.length - 1) / 2 - i) * ROW));
  const color = blend(CLAY_TONES[state], SCRATCHED, 0.7);
  const [corners, faces]: [number[], number[]] = [[], []];
  for (const line of strokes) {
    for (const [i, [toX, toUp]] of line.slice(1).entries()) {
      const [fromX, fromUp] = line[i]!;
      const long = Math.hypot(toX - fromX, toUp - fromUp);
      const [run, rise] = [(toX - fromX) / long, (toUp - fromUp) / long];
      const [thick, thin] = [i, i + 1].map((step) => Math.max(STYLUS.finest, size * (STYLUS.from + ((STYLUS.to - STYLUS.from) * step) / line.length)) / 2) as [number, number];
      const at = position.length / 4 + corners.length / 2;
      for (const [x, up, half, ahead] of [[fromX, fromUp, thick, -thick], [toX, toUp, thin, thin]] as const) {
        const [endX, endUp] = [x + run * ahead, up + rise * ahead];
        corners.push(endX - rise * half, endUp + run * half, endX + rise * half, endUp - run * half);
      }
      faces.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
    }
  }
  const count = corners.length / 2;
  const each = (four: (i: number) => readonly number[]) => Array.from({ length: count }, (_, i) => four(i)).flat();
  return {
    position: Int16Array.from([...position, ...each((i) => [-corners[i * 2]! * TO_UNIT, -BELOW_THE_FOOT * TO_UNIT, -corners[i * 2 + 1]! * TO_UNIT, 0])]),
    normal: Int8Array.from([...normal, ...each(() => [0, -127, 0, 0])]),
    tone: Uint8Array.from([...tone, ...each(() => [color >> 16, (color >> 8) & 255, color & 255, MATTE_CODE])]),
    index: Uint16Array.from([...index, ...faces]),
  };
}
