export const SAMPLE_RATE = 32000;

export type Signal = Float32Array<ArrayBuffer>;
export type Random = () => number;

export interface Mode {
  readonly hz: number;
  readonly gain: number;
  readonly decay: number;
  readonly at?: number;
  readonly attack?: number;
  readonly hold?: number;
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
