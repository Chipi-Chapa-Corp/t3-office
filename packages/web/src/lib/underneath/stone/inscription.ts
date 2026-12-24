import { Carver } from "../../world/carver.ts";
import { Kit } from "../../world/kitMesh.ts";
import { packModel } from "../../world/kitFormat.ts";
import { advanceOf, STROKES } from "../../world/lettering.ts";

const LONGEST_NAME = 14;
const WIDTH = 0.44;
const TALLEST = 0.085;
const FACE = -0.063;
const ENGRAVED = 0x24272b;
const LATIN: Readonly<Record<string, string>> = {
  А: "A", Б: "B", В: "V", Г: "H", Ґ: "G", Д: "D", Е: "E", Є: "YE", Ё: "YO", Ж: "ZH", З: "Z", И: "Y", І: "I", Ї: "YI", Й: "Y", К: "K", Л: "L", М: "M", Н: "N", О: "O", П: "P",
  Р: "R", С: "S", Т: "T", У: "U", Ф: "F", Х: "KH", Ц: "TS", Ч: "CH", Ш: "SH", Щ: "SHCH", Ы: "Y", Э: "E", Ю: "YU", Я: "YA",
};

export function spellName(name: string): string {
  const latin = [...name.toUpperCase()].map((letter) => LATIN[letter] ?? letter).join("").normalize("NFD");
  const known = [...latin].filter((letter) => letter === " " || letter in STROKES).join("").trim();
  return known.slice(0, LONGEST_NAME).trim() || "YOU";
}

export function copyOf(person: string): string {
  let [low, high] = [0x811c9dc5, 0x1b873593];
  for (const letter of person) {
    low = Math.imul(low ^ letter.codePointAt(0)!, 0x01000193) >>> 0;
    high = Math.imul(high ^ low, 0x5bd1e995) >>> 0;
  }
  return low.toString(36) + high.toString(36);
}

export function engrave(name: string, date: string): Kit {
  const a = new Carver(9001, 0);
  const lines = [[name, 0.43], [date, 0.31]] as const;
  for (const [text, up] of lines) {
    const length = [...text].reduce((sum, letter) => sum + advanceOf(letter), 0);
    a.write(text, Math.min(TALLEST, WIDTH / length), [0, FACE, up], ENGRAVED, [0, 0, 0], 0.0055);
  }
  return new Kit(packModel("inscription", a.build()));
}
