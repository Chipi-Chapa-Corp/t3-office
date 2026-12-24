export const SAMPLE_RATE = 32000;

export type Signal = Float32Array<ArrayBuffer>;
export type Random = () => number;

export interface Mode {
  readonly hz: number;
  readonly gain: number;
  readonly decay: number;
  readonly at?: number;
  readonly attack?: number;
  readonly fromHz?: number;
  readonly glide?: number;
}

export interface NoiseBand {
  readonly low: number;
  readonly high: number;
  readonly gain: number;
  readonly decay: number;
  readonly at?: number;
  readonly attack?: number;
  readonly hold?: number;
}

export interface Strike {
  readonly modes: readonly Mode[];
  readonly noise: readonly NoiseBand[];
}

export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x100000000;
  };
}

export function between(random: Random, from: number, to: number): number {
  return from + (to - from) * random();
}

export function silence(seconds: number): Signal {
  return new Float32Array(Math.round(seconds * SAMPLE_RATE));
}

const GLIDE_BLOCK = 16;

export function addMode(
  out: Signal,
  { hz, gain, decay, at = 0, attack = 0.0008, fromHz = hz, glide = 0.02 }: Mode,
): void {
  const start = Math.round(at * SAMPLE_RATE);
  const length = Math.min(out.length - start, Math.ceil((attack + decay * 8) * SAMPLE_RATE));
  const rise = attack * SAMPLE_RATE;
  const fade = Math.exp(-1 / (decay * SAMPLE_RATE));
  const settle = Math.exp(-GLIDE_BLOCK / (glide * SAMPLE_RATE));
  let offset = fromHz - hz;
  let level = gain;
  let sin = 0;
  let cos = 1;
  let turnSin = 0;
  let turnCos = 1;
  for (let i = 0; i < length; i += 1) {
    if (i === 0 || (offset !== 0 && i % GLIDE_BLOCK === 0)) {
      const turn = (2 * Math.PI * (hz + offset)) / SAMPLE_RATE;
      turnSin = Math.sin(turn);
      turnCos = Math.cos(turn);
      offset *= settle;
    }
    if (i > rise) level *= fade;
    out[start + i]! += (i < rise ? i / rise : 1) * level * sin;
    const nextSin = sin * turnCos + cos * turnSin;
    cos = cos * turnCos - sin * turnSin;
    sin = nextSin;
  }
}

export interface Biquad {
  process(sample: number): number;
}

export function createBiquad(type: "lowpass" | "highpass", hz: number, q = Math.SQRT1_2): Biquad {
  const angle = (2 * Math.PI * Math.min(hz, SAMPLE_RATE * 0.47)) / SAMPLE_RATE;
  const cos = Math.cos(angle);
  const alpha = Math.sin(angle) / (2 * q);
  const edge = type === "lowpass" ? 1 - cos : -(1 + cos);
  const a0 = 1 + alpha;
  const b0 = Math.abs(edge) / 2 / a0;
  const b1 = edge / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  let z1 = 0;
  let z2 = 0;
  return {
    process(sample) {
      const result = b0 * sample + z1;
      z1 = b1 * sample - a1 * result + z2;
      z2 = b0 * sample - a2 * result;
      return result;
    },
  };
}

export function filter(out: Signal, type: "lowpass" | "highpass", hz: number): void {
  const biquad = createBiquad(type, hz);
  for (let i = 0; i < out.length; i += 1) out[i] = biquad.process(out[i]!);
}

export function createNoiseSource(random: Random, low: number, high: number): () => number {
  const highpass = createBiquad("highpass", low);
  const lowpass = createBiquad("lowpass", high);
  const level = Math.sqrt((3 * SAMPLE_RATE) / 2 / (Math.min(high, SAMPLE_RATE / 2) - low));
  for (let i = 0; i < 96; i += 1) lowpass.process(highpass.process(random() * 2 - 1));
  return () => level * lowpass.process(highpass.process(random() * 2 - 1));
}

export function addNoise(
  out: Signal,
  random: Random,
  { low, high, gain, decay, at = 0, attack = 0.0008, hold = 0 }: NoiseBand,
): void {
  const next = createNoiseSource(random, low, high);
  const start = Math.round(at * SAMPLE_RATE);
  const length = Math.min(out.length - start, Math.ceil((attack + hold + decay * 8) * SAMPLE_RATE));
  const rise = attack * SAMPLE_RATE;
  const sustain = (attack + hold) * SAMPLE_RATE;
  const fade = Math.exp(-1 / (decay * SAMPLE_RATE));
  let level = gain;
  for (let i = 0; i < length; i += 1) {
    if (i > sustain) level *= fade;
    out[start + i]! += (i < rise ? i / rise : 1) * level * next();
  }
}

export function addStrike(out: Signal, random: Random, strike: Strike, at = 0, gain = 1, pitch = 1): void {
  for (const mode of strike.modes) {
    const detune = pitch * between(random, 0.96, 1.04);
    addMode(out, {
      ...mode,
      hz: mode.hz * detune,
      fromHz: (mode.fromHz ?? mode.hz) * detune,
      gain: mode.gain * gain * between(random, 0.75, 1.2),
      at: at + (mode.at ?? 0),
    });
  }
  for (const band of strike.noise) {
    addNoise(out, random, {
      ...band,
      low: band.low * pitch,
      high: band.high * pitch,
      gain: band.gain * gain * between(random, 0.75, 1.2),
      at: at + (band.at ?? 0),
    });
  }
}

export function fadeEdges(out: Signal, fadeIn: number, fadeOut: number): void {
  const rise = Math.round(fadeIn * SAMPLE_RATE);
  const fall = Math.round(fadeOut * SAMPLE_RATE);
  for (let i = 0; i < rise; i += 1) out[i]! *= i / rise;
  for (let i = 0; i < fall; i += 1) out[out.length - 1 - i]! *= i / fall;
}

export function measureLoudness(channels: readonly Signal[], windowSeconds = 0.05): number {
  const size = Math.round(windowSeconds * SAMPLE_RATE);
  let loudest = 0;
  const energies = channels.map((channel) => {
    const weighting = createBiquad("highpass", 160);
    return channel.map((sample) => weighting.process(sample) ** 2);
  });
  let sum = 0;
  const length = energies[0]!.length;
  for (let i = 0; i < length; i += 1) {
    for (const energy of energies) sum += energy[i]! - (i >= size ? energy[i - size]! : 0);
    loudest = Math.max(loudest, sum);
  }
  return 10 * Math.log10(loudest / size / channels.length);
}

export function levelTo(channels: readonly Signal[], decibels: number, windowSeconds?: number): void {
  const gain = 10 ** ((decibels - measureLoudness(channels, windowSeconds)) / 20);
  for (const channel of channels) {
    for (let i = 0; i < channel.length; i += 1) channel[i]! *= gain;
  }
}

export function closeLoop(rendered: Signal, fadeSeconds: number): Signal {
  const fade = Math.round(fadeSeconds * SAMPLE_RATE);
  const loop = rendered.slice(0, rendered.length - fade);
  for (let i = 0; i < fade; i += 1) {
    const share = ((i / fade) * Math.PI) / 2;
    loop[i] = loop[i]! * Math.sin(share) + rendered[loop.length + i]! * Math.cos(share);
  }
  return loop;
}

export function resampleImpulse(impulse: Signal, sampleRate: number): Signal {
  const ratio = SAMPLE_RATE / sampleRate;
  const resampled = new Float32Array(Math.floor((impulse.length - 1) / ratio));
  for (let i = 0; i < resampled.length; i += 1) {
    const position = i * ratio;
    const index = Math.floor(position);
    const share = position - index;
    resampled[i] = ratio * (impulse[index]! * (1 - share) + impulse[index + 1]! * share);
  }
  return resampled;
}
