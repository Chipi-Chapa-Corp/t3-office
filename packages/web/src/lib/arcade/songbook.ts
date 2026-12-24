import type { GameName } from "@t3-office/protocol";
import type { Signal } from "../guitar/phrase.ts";
import { SignalStudio } from "../signalStudio.ts";
import type { BarOrder } from "./arcade.worker.ts";
import { BARS } from "./chiptune.ts";

const studio = new SignalStudio<BarOrder>(() => new Worker(new URL("./arcade.worker.ts", import.meta.url), { type: "module" }));

export function barOf(game: GameName, at: number): Promise<Signal> {
  const bar = at % BARS[game];
  return studio.record(`${game}:${bar}`, { game, bar });
}
