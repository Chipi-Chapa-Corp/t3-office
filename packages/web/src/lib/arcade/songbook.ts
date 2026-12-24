import type { Signal } from "../guitar/phrase.ts";
import { SignalStudio } from "../signalStudio.ts";
import type { BarOrder } from "./arcade.worker.ts";
import { BARS, type SongName } from "./chiptune.ts";

const studio = new SignalStudio<BarOrder>(() => new Worker(new URL("./arcade.worker.ts", import.meta.url), { type: "module" }));

export function barOf(game: SongName, at: number): Promise<Signal> {
  const bar = at % BARS[game];
  return studio.record(`${game}:${bar}`, { game, bar });
}
