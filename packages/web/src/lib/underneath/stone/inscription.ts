import * as THREE from "three";
import { composeMatrix } from "../../world/kitBatch.ts";
import { advanceOf, STROKES } from "../../world/lettering.ts";
import type { Placement } from "../../world/plan.ts";
import { LETTER_GAP, letterModel } from "./sizes.ts";

const LONGEST_NAME = 14;
const WIDTH = 0.44;
const TALLEST = 0.085;
const FACE = 0.063;
const LINES_UP = { name: 0.43, date: 0.31 } as const;
const LATIN: Readonly<Record<string, string>> = {
  А: "A", Б: "B", В: "V", Г: "H", Ґ: "G", Д: "D", Е: "E", Є: "YE", Ё: "YO", Ж: "ZH", З: "Z", И: "Y", І: "I", Ї: "YI", Й: "Y", К: "K", Л: "L", М: "M", Н: "N", О: "O", П: "P",
  Р: "R", С: "S", Т: "T", У: "U", Ф: "F", Х: "KH", Ц: "TS", Ч: "CH", Ш: "SH", Щ: "SHCH", Ы: "Y", Э: "E", Ю: "YU", Я: "YA",
};

export function spellName(name: string): string {
  const latin = [...name.toUpperCase()].map((letter) => LATIN[letter] ?? letter).join("").normalize("NFD");
  const known = [...latin].filter((letter) => letter === " " || letter in STROKES).join("").trim();
  return known.slice(0, LONGEST_NAME).trim() || "YOU";
}

export function engrave(name: string, date: string, headstone: Placement): Placement[] {
  const stone = composeMatrix(headstone, 1).clone();
  return ([[name, LINES_UP.name], [date, LINES_UP.date]] as const).flatMap(([text, up]) => {
    const length = [...text].reduce((sum, letter) => sum + advanceOf(letter), 0);
    const size = Math.min(TALLEST, WIDTH / length);
    const scale = new THREE.Vector3().setFromMatrixScale(stone).multiplyScalar(size).toArray();
    let from = (LETTER_GAP - length) / 2;
    return [...text].flatMap((letter) => {
      const { x, y, z } = new THREE.Vector3(from * size, up, FACE).applyMatrix4(stone);
      from += advanceOf(letter);
      return letter === " " ? [] : [{ ...headstone, asset: letterModel(letter), x, y, z, scale, isShadowless: true }];
    });
  });
}
