import type { Skeleton } from "../../people/skeleton.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Piece } from "../venue.ts";
import { type Dose, LASTS } from "./mixtures.ts";

export const SPECKS = 15;
const STEP = 0.38;
const BLOOMS_FOR = 9;
const PETALS = [0xf2a0b8, 0xf7d35c, 0xf4efe2, 0xb59ae6, 0xf08a5a] as const;
const HICCUP = { every: 4, hop: 0.24, high: 0.07 } as const;
const CHIRPS_EVERY = 3;
const TAU = Math.PI * 2;

export type Locate = (fromTheHead: Vec) => Vec;

export interface Print {
  readonly at: Vec;
  readonly since: number;
}

interface Drinker {
  readonly seconds: number;
  readonly share: number;
  readonly isFaceSeen: boolean;
  readonly prints: readonly Print[];
  readonly locate: Locate;
}

const speck = (asset: string, at: Vec, size: number, more: Pick<Piece, "tint" | "turn" | "roll"> = {}): Piece => ({ asset, at, scale: [size, size, size], ...more });
const swell = (share: number) => Math.sin(Math.min(1, Math.max(0, share)) * Math.PI);
const isWith = ({ mixture }: Dose, jar: number) => mixture.includes(String(jar));

function bubbles({ seconds, share, locate }: Drinker): Piece[] {
  return [0, 1, 2].map((i) => {
    const age = ((seconds % HICCUP.every) - i * 0.3) / 2.6;
    return speck("bubble", locate([Math.sin(age * 7 + i * 2) * 0.07 * age, 0.05 + Math.max(0, age) * 0.75, 0.15 + Math.max(0, age) * 0.2]), age > 0 && age < 1 ? share * (0.6 + 0.5 * age + i * 0.12) : 0);
  });
}

function cheeks({ seconds, share, isFaceSeen, locate }: Drinker): Piece[] {
  return [-1, 1].map((side) => speck("ember", locate([side * 0.07, 0.075, 0.09]), isFaceSeen ? share * (0.85 + 0.15 * Math.sin(seconds * 3)) : 0));
}

function crescent({ seconds, share, locate }: Drinker): Piece[] {
  return [speck("crescent", locate([0, 0.6 + Math.sin(seconds * 1.3) * 0.03, 0]), share, { turn: seconds * 0.7 })];
}

function blossoms({ prints }: Drinker): Piece[] {
  return prints.map(({ at, since }, i) => speck("blossom", at, 1.8 * Math.min(1, since * 3, (BLOOMS_FOR - since) * 0.8), { turn: i * 2.4 + at[0], tint: PETALS[Math.abs(Math.round(at[0] * 7 + at[2] * 11)) % PETALS.length]! }));
}

function steam({ seconds, share, isFaceSeen, locate }: Drinker): Piece[] {
  return [0, 1, 2, 3].map((i) => {
    const age = (seconds * 0.8 + (i >> 1) * 0.5) % 1;
    const side = i % 2 ? 1 : -1;
    return speck("puff", locate([side * (0.17 + age * 0.26), 0.14 + age * age * 0.22, 0]), isFaceSeen ? share * swell(age) * 0.75 : 0);
  });
}

function stars({ seconds, share, isFaceSeen, locate }: Drinker): Piece[] {
  const reach = isFaceSeen ? 0.38 : 0.95;
  return [0, 1, 2].map((i) => {
    const angle = seconds * 2.2 + (i / 3) * TAU;
    return speck("star", locate([Math.cos(angle) * reach, 0.3 + Math.sin(angle * 2) * 0.04, Math.sin(angle) * reach]), share, { turn: -angle });
  });
}

function song({ seconds, share, locate }: Drinker): Piece[] {
  return [0, 1].map((i) => {
    const age = ((seconds % CHIRPS_EVERY) - i * 0.25) / 1.8;
    return speck("music_note", locate([(i ? 0.24 : -0.2) + Math.sin(age * 6) * 0.04, 0.3 + age * 0.45, 0.1]), age > 0 ? share * swell(age) : 0, { roll: Math.sin(seconds * 4 + i) * 0.25 });
  });
}

function snow({ seconds, share, locate }: Drinker): Piece[] {
  return [
    speck("puff", locate([0, 0.66, 0]), share * 1.9, { tint: 0xdde7ee }),
    ...[0, 1, 2, 3].map((i) => {
      const age = (seconds * 0.45 + i * 0.27) % 1;
      const angle = i * 2.4 + Math.floor(seconds * 0.45 + i * 0.27) * 1.7;
      return speck("flake", locate([Math.cos(angle) * 0.24 + Math.sin(age * 8 + i) * 0.03, 0.6 - age * 1.1, Math.sin(angle) * 0.24]), share * Math.min(1, (1 - age) * 5), { turn: age * 5 });
    }),
  ];
}

const DRAWN = [bubbles, cheeks, crescent, blossoms, steam, stars, song, () => [], snow] as const;

export function shareOf({ since }: Dose): number {
  return Math.max(0, Math.min(1, since * 1.5, (LASTS - since) / 2));
}

export function drawDose(dose: Dose, drinker: Omit<Drinker, "seconds" | "share">): Piece[] {
  return [...dose.mixture].flatMap((jar) => DRAWN[Number(jar)]!({ ...drinker, seconds: dose.since, share: shareOf(dose) }));
}

export function bendDrinker(dose: Dose, { body, spine, neck }: Skeleton): void {
  const [seconds, share] = [dose.since, shareOf(dose)];
  if (isWith(dose, 0)) body.position.y += swell((seconds % HICCUP.every) / HICCUP.hop) * HICCUP.high * share;
  if (isWith(dose, 2)) body.position.y += (0.3 + Math.sin(seconds * 1.7) * 0.06) * share;
  if (isWith(dose, 7)) {
    spine.rotation.z += Math.sin(seconds * 6.5) * 0.13 * share;
    spine.rotation.x += Math.sin(seconds * 5.1) * 0.07 * share;
    neck.rotation.z -= Math.sin(seconds * 6.5 - 0.9) * 0.16 * share;
  }
}

export function soundsBetween(dose: Dose, dt: number): { readonly hiccups: boolean; readonly chirps: boolean } {
  const passes = (every: number) => Math.floor(dose.since / every) !== Math.floor((dose.since - dt) / every);
  return { hiccups: isWith(dose, 0) && passes(HICCUP.every), chirps: isWith(dose, 6) && passes(CHIRPS_EVERY) };
}

export class Footprints {
  #prints: { readonly at: Vec; readonly left: number }[] = [];
  #from: Vec | null = null;
  #side = 0.1;

  walk(feet: Vec, clock: number): readonly Print[] {
    this.#from ??= feet;
    const [across, out] = [feet[0] - this.#from[0], feet[2] - this.#from[2]];
    const gone = Math.hypot(across, out);
    if (gone > STEP) {
      this.#side = -this.#side;
      this.#prints.push({ at: [this.#from[0] + (out / gone) * this.#side, this.#from[1], this.#from[2] - (across / gone) * this.#side], left: clock });
      this.#from = feet;
    }
    this.#prints = this.#prints.filter(({ left }) => clock - left < BLOOMS_FOR).slice(-6);
    return this.#prints.map(({ at, left }) => ({ at, since: clock - left }));
  }
}
