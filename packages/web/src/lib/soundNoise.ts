export type NoiseName = "brown" | "white" | "echo" | "rain";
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

function makeEcho(sampleRate: number, [earlyA, earlyB]: readonly [number, number]): Float32Array<ArrayBuffer> {
  const data = new Float32Array(Math.floor(sampleRate * 0.38));
  const lpAlpha = 1 - Math.exp((-2 * Math.PI * 2600) / sampleRate);
  const preDelaySamples = Math.floor(sampleRate * 0.004);
  const earlyTapA = Math.floor(sampleRate * earlyA);
  const earlyTapB = Math.floor(sampleRate * earlyB);
  let lpState = 0;
  for (let i = 0; i < data.length; i += 1) {
    const t = i / sampleRate;
    const buildUp = i < preDelaySamples ? i / preDelaySamples : 1;
    const tailWindow = 1 - i / data.length;
    const decay = Math.exp(-t / 0.095) * tailWindow;
    const earlyBoost = i === earlyTapA ? 0.36 : i === earlyTapB ? 0.22 : 0;
    const raw = (Math.random() * 2 - 1) * (decay * buildUp + earlyBoost);
    lpState += lpAlpha * (raw - lpState);
    data[i] = lpState * 0.65;
  }
  return data;
}

function makeRain(sampleRate: number): Float32Array<ArrayBuffer> {
  const len = Math.floor(sampleRate * 10);
  const fadeSamples = Math.floor(sampleRate * 1.5);
  const velvetCutoff = Math.min(3400, sampleRate * 0.42);
  const velvetAlpha = 1 - Math.exp((-2 * Math.PI * velvetCutoff) / sampleRate);
  const raw = new Float32Array(len + fadeSamples);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let lp = 0;
  for (let i = -512; i < len + fadeSamples; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    const pink = (b0 + b1 + b2 + white * 0.1848) * 0.16;
    lp += velvetAlpha * (pink - lp);
    if (i >= 0) {
      raw[i] = lp;
    }
  }
  const data = new Float32Array(len);
  applyLoopCrossfade(data, raw, fadeSamples);
  removeDcAndNormalize(data, 0.8);
  return data;
}

export const makeNoise: MakeNoise = (sampleRate, deliver) => {
  deliver("white", [makeWhite(sampleRate)]);
  deliver("echo", [makeEcho(sampleRate, [0.011, 0.023]), makeEcho(sampleRate, [0.014, 0.027])]);
  deliver("brown", [makeBrown(sampleRate)]);
  deliver("rain", [makeRain(sampleRate), makeRain(sampleRate)]);
};
