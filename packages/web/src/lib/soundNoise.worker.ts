import { makeNoise, type NoiseChannels, type NoiseName } from "./soundNoise.ts";

export interface NoiseDelivery {
  readonly name: NoiseName;
  readonly channels: NoiseChannels;
}

self.onmessage = ({ data: sampleRate }: MessageEvent<number>) => {
  makeNoise(sampleRate, (name, channels) => {
    const delivery: NoiseDelivery = { name, channels };
    self.postMessage(delivery, { transfer: channels.map(({ buffer }) => buffer) });
  });
  self.close();
};
