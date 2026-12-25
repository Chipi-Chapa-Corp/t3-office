import type { Bench } from "@t3-office/protocol";
import type { Vec } from "../../../../world/sculptor.ts";
import { DECK, RING, STEP_SPOTS, CELL } from "./sizes.ts";

const VOICES = 4;
const FIRST = [0, 2, 4, 6] as const;
export const ASKED = [3, 4, 5, 6] as const;
export const STEPS = STEP_SPOTS.length;
const [NEAR, FAR] = [0, STEPS / 2];

export type Footing = number | "near deck" | "far deck";

export function readVoices(note: Pick<Bench, "work"> | null): readonly number[] {
  return note ? note.work.split(" ").map(Number) : FIRST;
}

export function strike(voices: readonly number[], step: number): readonly number[] {
  return [...voices.filter((voice) => voice !== step), step].slice(-VOICES);
}

export const isAnswered = (voices: readonly number[]): boolean => ASKED.every((step) => voices.includes(step));

export function besides(footing: Footing): readonly number[] {
  if (footing === "near deck") return [NEAR];
  if (footing === "far deck") return [FAR];
  return [(footing + 1) % STEPS, (footing + STEPS - 1) % STEPS];
}

export function footingAt([x, y, z]: Vec): Footing | null {
  if (Math.abs(y) > 0.6) return null;
  const step = STEP_SPOTS.findIndex((spot) => Math.abs(spot[0] - x) <= CELL / 2 && Math.abs(spot[2] - z) <= CELL / 2);
  if (step >= 0) return step;
  if (z <= RING.from && z > -DECK.deep) return "near deck";
  return z >= RING.to && z < RING.to + DECK.deep ? "far deck" : null;
}

export function edgeTowards(footing: Footing, step: number): Vec {
  const [x, , z] = STEP_SPOTS[step]!;
  if (footing === "near deck") return [x, 0.3, z - CELL / 2];
  if (footing === "far deck") return [x, 0.3, z + CELL / 2];
  const from = STEP_SPOTS[footing]!;
  return [(from[0] + x) / 2, 0.3, (from[2] + z) / 2];
}
