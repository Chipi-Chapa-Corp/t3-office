import { renderLoop } from "./synth.ts";
import type { TuneName } from "./tunes.ts";

self.onmessage = ({ data }: MessageEvent<TuneName>) => {
  const signal = renderLoop(data);
  self.postMessage(signal, { transfer: [signal.buffer] });
};
