import type { Deed } from "@t3-office/protocol";
import { seeded } from "../../world/random.ts";
import { ALL_ODDITIES, OBVIOUS, type Oddity } from "./oddities.ts";

export const RIGHT_ANSWERS = 7;
const AS_USUAL = 0.36;
const LONGEST_RUN = { usual: 2, odd: 3 } as const;
const MIXED_BY = 3;

export type Way = "down" | "up";

export interface Landing {
  readonly turn: number;
  readonly streak: number;
  readonly isShelfAside: boolean;
  readonly oddity: Oddity | null;
  readonly wasRight: boolean;
  readonly changedAt: number;
}

export const pushShelf = "push";
export const choose = (way: Way, turn: number): string => `${way}:${turn}`;

function shuffled(copy: string, turn: number): () => number {
  const random = seeded(([...`${copy}:${turn}`].reduce((sum, letter) => (Math.imul(sum, 31) + letter.charCodeAt(0)) >>> 0, 7) % 2147483646) + 1);
  for (let i = 0; i < MIXED_BY; i += 1) random();
  return random;
}

export function oddityOf(copy: string, turn: number): Oddity | null {
  if (turn === 0) return null;
  const hidden: Oddity[] = [];
  let [usual, odd] = [0, 0];
  let current: Oddity | null = null;
  for (let at = 1; at <= turn; at += 1) {
    const random = shuffled(copy, at);
    const isUsual = at > 2 ? odd === LONGEST_RUN.odd || (random() < AS_USUAL && usual < LONGEST_RUN.usual) : at === 2;
    [usual, odd] = isUsual ? [usual + 1, 0] : [0, odd + 1];
    if (isUsual) {
      current = null;
      continue;
    }
    const all = at === 1 ? OBVIOUS : ALL_ODDITIES;
    const fresh = all.filter((oddity) => !hidden.includes(oddity));
    current = fresh[Math.floor(random() * fresh.length)]!;
    hidden.push(current);
    if (hidden.length > ALL_ODDITIES.length / 2) hidden.shift();
  }
  return current;
}

export const rightWay = (oddity: Oddity | null): Way => (oddity ? "down" : "up");

export function descend(copy: string, deeds: readonly Pick<Deed, "what" | "at">[]): Landing {
  let landing: Landing = { turn: 0, streak: 0, isShelfAside: false, oddity: null, wasRight: true, changedAt: 0 };
  for (const { what, at } of deeds) {
    if (what === pushShelf) {
      landing = { ...landing, isShelfAside: true };
      continue;
    }
    const [way, turn] = what.split(":");
    if (Number(turn) !== landing.turn || landing.streak === RIGHT_ANSWERS) continue;
    const isRight = landing.turn === 0 || way === rightWay(landing.oddity);
    const next = landing.turn + 1;
    const streak = landing.turn === 0 || !isRight ? 0 : landing.streak + 1;
    landing = { ...landing, turn: next, streak, oddity: streak === RIGHT_ANSWERS ? null : oddityOf(copy, next), wasRight: isRight, changedAt: at };
  }
  return landing;
}
