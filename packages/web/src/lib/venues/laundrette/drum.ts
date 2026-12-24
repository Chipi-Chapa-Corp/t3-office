import { dyedTogether } from "./dye.ts";
import type { Wash } from "./room.ts";

export const MOST_IN_A_DRUM = 6;
export const MOST_SPOONS = 4;
const FOAM_PER_SPOON = 0.55;
const [LOADED, RUNNING] = ["l", "r"] as const;

export interface Drum {
  readonly isRunning: boolean;
  readonly spoons: number;
  readonly load: readonly number[];
}

export const EMPTY_DRUM: Drum = { isRunning: false, spoons: 0, load: [] };

export function writeDrum({ isRunning, spoons, load }: Drum): string {
  return `${isRunning ? RUNNING : LOADED}${spoons}${load.map((dye) => dye.toString(36)).join("")}`;
}

export function readDrum(work: string): Drum {
  return { isRunning: work.startsWith(RUNNING), spoons: Number(work[1]), load: [...work.slice(2)].map((dye) => parseInt(dye, 36)) };
}

export function putIn(drum: Drum, dye: number): Drum {
  return drum.isRunning || drum.load.length === MOST_IN_A_DRUM ? drum : { ...drum, load: [...drum.load, dye] };
}

export function pourSoap(drum: Drum): Drum {
  return drum.isRunning ? drum : { ...drum, spoons: Math.min(MOST_SPOONS, drum.spoons + 1) };
}

export function start(drum: Drum): Drum {
  return drum.load.length === 0 ? drum : { ...drum, isRunning: true };
}

export function washOf({ isRunning, spoons, load }: Drum, startedAt: number): Wash | null {
  return isRunning ? { since: startedAt, load, soap: spoons * FOAM_PER_SPOON, dyed: dyedTogether(load).getHex() } : null;
}
