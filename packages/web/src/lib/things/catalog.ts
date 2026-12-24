import { carveGuitars } from "../guitar/luthier.ts";
import type { Carver } from "../world/carver.ts";
import { apple, carveApple } from "./kinds/apple.ts";
import { ball, carveBall } from "./kinds/ball.ts";
import { bicycle, carveBicycle } from "./kinds/bicycle.ts";
import { book, carveBook } from "./kinds/book.ts";
import { guitars } from "./kinds/guitars.ts";
import { carveStrawHat, strawHat } from "./kinds/strawHat.ts";
import type { ThingSpec } from "./thing.ts";

export const KINDS: Readonly<Record<string, ThingSpec>> = { apple, ball, bicycle, book, straw_hat: strawHat, ...guitars };

export const carveThings = (): Readonly<Record<string, () => Carver>> => ({
  ...carveApple(),
  ...carveBall(),
  ...carveBicycle(),
  ...carveBook(),
  ...carveGuitars(),
  ...carveStrawHat(),
});

export function specOf(id: string): ThingSpec | null {
  return KINDS[id.slice(0, id.indexOf(":"))] ?? null;
}

export function paintOf(id: string, { paints }: ThingSpec): number {
  let hash = 7;
  for (const letter of id) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return paints[hash % paints.length]!;
}
