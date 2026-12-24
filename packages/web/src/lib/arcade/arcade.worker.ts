import { renderBar, type SongName } from "./chiptune.ts";

export interface BarOrder {
  readonly game: SongName;
  readonly bar: number;
}

self.onmessage = ({ data: { game, bar } }: MessageEvent<BarOrder>) => {
  const signal = renderBar(game, bar);
  self.postMessage(signal, { transfer: [signal.buffer] });
};
