import type { Vec } from "../../world/sculptor.ts";

const DAY = 86_400;
const ROUND = 11;
const SHINES = { from: 1, every: 1.5, seconds: 1.1 } as const;
const ORDERS = [[0, 1, 2], [2, 0, 1], [1, 2, 0], [2, 1, 0], [0, 2, 1], [1, 0, 2]] as const;

export const NIGHT_COUNTER = "night_counter";
export const MIDNIGHT = 0x4f58d8;
export const GLOBES = [{ jar: 6, tint: 0x2fa38c }, { jar: 4, tint: 0xd84f42 }, { jar: 0, tint: 0x3f86c8 }] as const;

export function globesInTurn(clock: number): readonly number[] {
  return ORDERS[(Math.floor(clock / DAY) * 5) % ORDERS.length]!;
}

export function shineOf(globe: number, clock: number): number {
  const since = (clock % ROUND) - SHINES.from - globesInTurn(clock).indexOf(globe) * SHINES.every;
  return since > 0 && since < SHINES.seconds ? Math.sin((since / SHINES.seconds) * Math.PI) : 0;
}

export function isSecret(jars: string, clock: number): boolean {
  return jars === globesInTurn(clock).map((globe) => GLOBES[globe]!.jar).join("");
}

export function globeAt(i: number, [across, , out]: Vec): Vec {
  return [across + (i - 1) * 0.42, i === 1 ? 0.8 : 0.64, out];
}
