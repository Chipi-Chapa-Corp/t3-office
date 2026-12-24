import type { Carver } from "../world/carver.ts";
import { bicycle, carveBicycle } from "./kinds/bicycle.ts";
import type { ThingSpec } from "./thing.ts";

export const KINDS: Readonly<Record<string, ThingSpec>> = { bicycle };

export const carveThings = (): Readonly<Record<string, () => Carver>> => ({ ...carveBicycle() });

export function specOf(id: string): ThingSpec | null {
  return KINDS[id.slice(0, id.indexOf(":"))] ?? null;
}

export function paintOf(id: string, { paints }: ThingSpec): number {
  let hash = 7;
  for (const letter of id) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return paints[hash % paints.length]!;
}
