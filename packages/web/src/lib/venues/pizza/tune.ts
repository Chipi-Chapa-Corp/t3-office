import type { Bench } from "@t3-office/protocol";

const TICKS = 20;
const MOST = 18;
const REMEMBERED = 60;

export interface Press {
  readonly tick: number;
  readonly key: number;
}

export const tickAt = (clock: number): number => Math.floor(clock * TICKS);
export const secondsOf = ({ tick }: Press): number => tick / TICKS;

export function writeTune(presses: readonly Press[]): string {
  const first = presses[0]!.tick;
  return `${first.toString(36)}.${presses.map(({ tick, key }) => (tick - first).toString(36).padStart(2, "0") + key).join("")}`;
}

export function readTune(bench: Pick<Bench, "work"> | null): readonly Press[] {
  if (!bench) return [];
  const [first, keys] = bench.work.split(".") as [string, string];
  return Array.from({ length: keys.length / 3 }, (_, i) => ({ tick: Number.parseInt(first, 36) + Number.parseInt(keys.slice(i * 3, i * 3 + 2), 36), key: Number(keys[i * 3 + 2]) }));
}

export function press(presses: readonly Press[], keys: readonly number[], clock: number): readonly Press[] {
  const tick = tickAt(clock);
  return [...presses.filter((one) => tick - one.tick < REMEMBERED * TICKS), ...keys.map((key) => ({ tick, key }))].slice(-MOST);
}
