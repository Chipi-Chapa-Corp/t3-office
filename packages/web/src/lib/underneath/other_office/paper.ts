import type { Piece } from "../../venues/venue.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Stand } from "./shiftPlan.ts";

export const PLATEN = { at: [0, 0.085, 0.205], carriage: 0.045 } as const;
export const PAGE = { wide: 0.21, high: 0.21 } as const;
export const TYPE = { size: 0.0155, thick: 0.0024 } as const;
const [PITCH, LEADING, TOP] = [0.0138, 0.0245, 0.178] as const;
const INK_OVER_PAPER = 0.002;
const QUARTER = Math.PI / 2;

export const pageAt = (aside: number, up: number): Vec => [PLATEN.carriage - 0.01 + aside, PLATEN.at[1] + 0.004 + 0.3 * up * up + 0.1 * up, PLATEN.at[2] + 0.02 + up];

export const LETTERS: Readonly<Partial<Record<Stand, readonly string[]>>> = {
  w: ["YOU TYPED", "THIS", "TEN SECONDS", "AGO."],
  x: ["SOMEBODY SITS", "AT MY DESK.", "IT IS ME."],
  y: ["THERE IS", "NO WAY OUT.", "THERE IS", "A TRAIN."],
  z: ["DO NOT WAKE", "DESK 385", "BEFORE WE ARE", "FOUR."],
};
export const LAST_LETTER = ["GOOD. YOU", "CAME BACK.", "I KEPT YOUR", "TICKET."] as const;

export const typeOf = (letter: string): string => `type_${letter === "." ? "stop" : letter}`;
export const TYPES: readonly string[] = [...new Set([...Object.values(LETTERS), LAST_LETTER].flat().join("").replaceAll(" ", ""))];

export function typedOn([across, up, out]: Vec, lines: readonly string[]): Piece[] {
  return lines.flatMap((line, row) =>
    [...line].flatMap((letter, i): Piece[] => {
      if (letter === " ") return [];
      const high = TOP - row * LEADING;
      const [aside, deep, tall] = pageAt((i + 0.5) * PITCH - PAGE.wide / 2 + 0.014, high);
      return [{ asset: typeOf(letter), at: [across + deep - INK_OVER_PAPER, up + tall, out + aside], turn: -QUARTER, pitch: -Math.atan(0.6 * high + 0.1) }];
    }),
  );
}
