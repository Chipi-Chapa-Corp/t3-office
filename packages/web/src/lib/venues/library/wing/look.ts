import { blend } from "../../../world/sculptor.ts";
import { type Mood, moodOf } from "./mood.ts";
import { CEILING } from "./plan.ts";
import { hash, type Path } from "./sentence.ts";

const BINDINGS = [0xa8503c, 0x3f6d78, 0x587a4a, 0x8a5f8e, 0xc08a3e, 0x4c5f92, 0x9a6a4a, 0x6f8f86, 0xb5697a, 0x7d7a48] as const;

export interface Look {
  readonly mood: Mood;
  readonly bindings: number;
  readonly ceiling: number;
  readonly lamp: number;
  readonly glow: number;
  readonly swing: number;
}

export function lookOf(path: Path): Look {
  const mood = moodOf(path);
  const own = BINDINGS[hash((path.at(-1) ?? "").toLowerCase(), 5) % BINDINGS.length]!;
  const warm = blend(0xffcf94, 0xff9a4a, mood.fire);
  const cold = blend(warm, 0xbfdcff, Math.max(mood.cold, mood.sea * 0.6));
  return {
    mood,
    bindings: blend(blend(own, 0x2f7f92, mood.sea * 0.8), 0xb9ae9c, Math.max(mood.old * 0.7, mood.cold * 0.5)),
    ceiling: CEILING.usual + (CEILING.tall - CEILING.usual) * mood.tall * (1 - mood.small) - (CEILING.usual - CEILING.small) * mood.small,
    lamp: blend(cold, 0xd9f0a0, mood.green * 0.6),
    glow: 1 - 0.88 * mood.night * (1 - mood.fire),
    swing: mood.sea,
  };
}
