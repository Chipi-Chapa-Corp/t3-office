import type { GameName } from "@t3-office/protocol";
import { renderBar } from "./chiptune.ts";

export interface BarOrder {
  readonly game: GameName;
  readonly bar: number;
}

self.onmessage = ({ data: { game, bar } }: MessageEvent<BarOrder>) => {
  const signal = renderBar(game, bar);
  self.postMessage(signal, { transfer: [signal.buffer] });
};
