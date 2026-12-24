import type { MakeNoise } from "./soundNoise.ts";
import type { NoiseDelivery } from "./soundNoise.worker.ts";

export const makeNoiseAside: MakeNoise = (sampleRate, deliver) => {
  const worker = new Worker(new URL("./soundNoise.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data: { name, channels } }: MessageEvent<NoiseDelivery>) => deliver(name, channels);
  worker.postMessage(sampleRate);
};
