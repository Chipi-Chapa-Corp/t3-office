export interface Tune {
  readonly bpm: number;
  readonly bars: number;
}

export const TUNES = {
  "Sunny funk": { bpm: 108, bars: 4 },
  "Lazy afternoon": { bpm: 80, bars: 4 },
  "Island time": { bpm: 90, bars: 4 },
  "Pixel party": { bpm: 144, bars: 8 },
} as const satisfies Readonly<Record<string, Tune>>;

export type TuneName = keyof typeof TUNES;
export const TUNE_NAMES = Object.keys(TUNES) as TuneName[];

export const BEATS_PER_BAR = 4;
export const STEPS_PER_BAR = 16;

export const secondsOf = ({ bpm, bars }: Tune): number => (bars * BEATS_PER_BAR * 60) / bpm;
export const beatOf = ({ bpm }: Tune, seconds: number): number => (seconds * bpm) / 60;
