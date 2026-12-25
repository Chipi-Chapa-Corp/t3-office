import { type Pins, playPins } from "./pins.ts";

self.onmessage = ({ data }: MessageEvent<Pins>) => {
  const loop = playPins(data);
  self.postMessage(loop, { transfer: [loop.buffer] });
};
