import type { Bench } from "@t3-office/protocol";
import * as THREE from "three";

export const INGREDIENTS = [
  { name: "soapwort", effect: "bubbly", color: 0xa9dcef },
  { name: "glow-worm light", effect: "glowing", color: 0xf7c548 },
  { name: "moon dust", effect: "floating", color: 0xbdb8ea },
  { name: "meadow seed", effect: "flowery", color: 0x7cc06a },
  { name: "dragon pepper", effect: "steaming", color: 0xe0503c },
  { name: "star anise", effect: "starry", color: 0x8a5a34 },
  { name: "cricket song", effect: "chirping", color: 0x2f8f78 },
  { name: "quince jelly", effect: "wobbly", color: 0xf09a4a },
  { name: "frost mint", effect: "snowy", color: 0xeaf4f6 },
] as const;

export const NEEDED = 3;
export const GRINDS = 4;
export const SIPS = 3;
export const LASTS = 60;
export const BREWS = 4;

const TRIPLES = INGREDIENTS.flatMap((_, a) => INGREDIENTS.flatMap((__, b) => INGREDIENTS.flatMap((___, c) => (a < b && b < c ? [`${a}${b}${c}`] : []))));
export const MIXTURES: readonly string[] = TRIPLES;
export const SECRET = MIXTURES.length;
const MARK = "secret";

export interface Mortar {
  readonly jars: string;
  readonly grinds: number;
  readonly sips: number;
  readonly isSecret: boolean;
}

export type Phase = "filling" | "grinding" | "brewing" | "ready";

export const EMPTY_MORTAR: Mortar = { jars: "", grinds: 0, sips: SIPS, isSecret: false };

export function writeMortar({ jars, grinds, sips, isSecret }: Mortar): string {
  return sips === 0 ? "" : [jars, grinds, sips, ...(isSecret ? [MARK] : [])].join(".");
}

export function readMortar(note: Pick<Bench, "work"> | null): Mortar {
  if (!note) return EMPTY_MORTAR;
  const [jars, grinds, sips, mark] = note.work.split(".") as [string, string, string, string?];
  return { jars, grinds: Number(grinds), sips: Number(sips), isSecret: mark === MARK };
}

export function phaseOf({ jars, grinds, sips }: Mortar, since: number): Phase {
  if (jars.length < NEEDED) return "filling";
  if (grinds < GRINDS) return "grinding";
  return sips === SIPS && since < BREWS ? "brewing" : "ready";
}

export function mixtureIn({ jars }: Mortar): string {
  return [...jars].toSorted().join("");
}

export function titleOf(mixture: string): string {
  return `${[...mixture].map((jar) => INGREDIENTS[Number(jar)]!.effect).join(", ")} tonic`;
}

export function colorOf(jars: string): number {
  const mixed = new THREE.Color(0, 0, 0);
  for (const jar of jars) mixed.add(new THREE.Color(INGREDIENTS[Number(jar)]!.color));
  mixed.multiplyScalar(1 / Math.max(1, jars.length));
  const { h, s, l } = mixed.getHSL({ h: 0, s: 0, l: 0 });
  return mixed.setHSL(h, Math.min(1, s * 1.5), l).getHex();
}

export function isFound(found: string, mixture: number): boolean {
  return ((parseInt(found[Math.floor(mixture / 4)] ?? "0", 16) >> (mixture % 4)) & 1) === 1;
}

export function withFound(found: string, mixture: number): string {
  return Array.from({ length: Math.ceil((SECRET + 1) / 4) }, (_, digit) => {
    const known = parseInt(found[digit] ?? "0", 16);
    return (digit === Math.floor(mixture / 4) ? known | (1 << (mixture % 4)) : known).toString(16);
  }).join("");
}

export interface Dose {
  readonly by: string;
  readonly mixture: string;
  readonly since: number;
}

export function doseOf(note: Bench | null, clock: number): Dose | null {
  if (!note) return null;
  const since = Math.max(0, clock - note.at / 1000);
  return since < LASTS ? { by: note.by, mixture: note.work, since } : null;
}

export function cupFor(you: string, cups: readonly (Bench | null)[], clock: number): number {
  const own = cups.findIndex((cup) => cup?.by === you);
  if (own >= 0) return own;
  const free = cups.findIndex((cup) => doseOf(cup, clock) === null);
  if (free >= 0) return free;
  return cups.reduce((oldest, cup, i) => (cup!.at < cups[oldest]!.at ? i : oldest), 0);
}
