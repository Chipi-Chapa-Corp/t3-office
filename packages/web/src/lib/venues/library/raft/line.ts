import type { Deed } from "@t3-office/protocol";
import { hash } from "../wing/sentence.ts";

export const CAST = "cast";
export const PULL = "pull";
export const BACK = "back";

const BITES = { from: 9, within: 24, lasts: 5 } as const;
const HELD_FOR = 9;
const OLD_BOOT = "old boot";
const CATCH = ["perch", "perch", "bream", "bream", "catfish", "catfish as long as a man", OLD_BOOT, "bottle with a letter"] as const;

export type Catch = (typeof CATCH)[number];

export type Line =
  | { readonly state: "resting" }
  | { readonly state: "waiting"; readonly since: number }
  | { readonly state: "biting"; readonly since: number }
  | { readonly state: "caught"; readonly what: Catch; readonly since: number };

export function lineNow(deeds: readonly Deed[], clock: number): Line {
  const about = deeds.filter(({ what }) => what === CAST || what === PULL || what === BACK);
  const last = about.at(-1);
  if (!last || last.what === BACK) return { state: "resting" };
  const cast = last.what === CAST ? last : about.at(-2);
  if (cast?.what !== CAST) return { state: "resting" };
  const luck = hash(String(cast.at), 21);
  const bitesAt = cast.at / 1000 + BITES.from + (luck % (BITES.within * 10)) / 10;
  if (last.what === CAST) {
    if (clock >= bitesAt && clock < bitesAt + BITES.lasts) return { state: "biting", since: clock - bitesAt };
    return clock < bitesAt ? { state: "waiting", since: clock - cast.at / 1000 } : { state: "resting" };
  }
  const pulledAt = last.at / 1000;
  const isInTime = pulledAt >= bitesAt && pulledAt < bitesAt + BITES.lasts + 0.5;
  if (!isInTime || clock - pulledAt > HELD_FOR) return { state: "resting" };
  return { state: "caught", what: CATCH[(luck >>> 9) % CATCH.length]!, since: clock - pulledAt };
}
