export type NoiseName = "brown" | "white";
export type NoiseChannels = readonly Float32Array<ArrayBuffer>[];
export type DeliverNoise = (name: NoiseName, channels: NoiseChannels) => void;
export type MakeNoise = (sampleRate: number, deliver: DeliverNoise) => void;

function applyLoopCrossfade(target: Float32Array, raw: Float32Array, fadeSamples: number): void {
  const len = target.length;
  const bodyLen = len - fadeSamples;
  for (let i = 0; i < bodyLen; i += 1) {
    target[i] = raw[fadeSamples + i]!;
  }
  for (let i = 0; i < fadeSamples; i += 1) {
    const w = (i + 1) / (fadeSamples + 1);
    const angle = w * Math.PI * 0.5;
    target[bodyLen + i] = raw[len + i]! * Math.cos(angle) + raw[i]! * Math.sin(angle);
  }
}

function removeDcAndNormalize(data: Float32Array, maxPeak: number): void {
  const len = data.length;
  let sum = 0;
  for (let i = 0; i < len; i += 1) {
    sum += data[i]!;
  }
  const mean = sum / len;
  let peak = 0;
  for (let i = 0; i < len; i += 1) {
    const centered = data[i]! - mean;
    data[i] = centered;
    const abs = Math.abs(centered);
    if (abs > peak) {
      peak = abs;
    }
  }
  if (peak > maxPeak) {
    const scale = maxPeak / peak;
    for (let i = 0; i < len; i += 1) {
      data[i] = data[i]! * scale;
    }
  }
}

function makeBrown(sampleRate: number): Float32Array<ArrayBuffer> {
  const len = Math.floor(sampleRate * 6);
  const fadeSamples = Math.floor(sampleRate * 0.5);
  const raw = new Float32Array(len + fadeSamples);
  let last = 0;
  for (let i = -512; i < len + fadeSamples; i += 1) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04;
    if (i >= 0) {
      raw[i] = last * 3.0;
    }
  }
  const data = new Float32Array(len);
  applyLoopCrossfade(data, raw, fadeSamples);
  removeDcAndNormalize(data, 0.8);
  return data;
}

function makeWhite(sampleRate: number): Float32Array<ArrayBuffer> {
  return new Float32Array(Math.floor(sampleRate * 2)).map(() => Math.random() * 2 - 1);
}

export const makeNoise: MakeNoise = (sampleRate, deliver) => {
  deliver("white", [makeWhite(sampleRate)]);
  deliver("brown", [makeBrown(sampleRate)]);
};
