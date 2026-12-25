import type { Idling } from "../people/idle.ts";
import type { Cover } from "./rainfall.ts";

const DUCKS = 0.3;
const UPWARD = { tilt: -0.36, turn: 0.4, every: 9 } as const;

export function gazeInRain(idling: Idling, rain: number, cover: Cover, seconds: number, seed: number): Pick<Idling, "turn" | "tilt"> {
  if (cover === "room") return idling;
  if (cover === "sky") return { turn: idling.turn, tilt: idling.tilt + DUCKS * rain };
  const phase = (seconds / UPWARD.every + seed) * Math.PI * 2;
  const share = Math.max(0, Math.sin(phase)) * rain;
  return { turn: idling.turn + Math.sin(phase / 2) * UPWARD.turn * share, tilt: idling.tilt + UPWARD.tilt * share };
}
