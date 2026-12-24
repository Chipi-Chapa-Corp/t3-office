import { ARROWS, BEATS_PER_BAR, CAT_EVENTS, COUNT_IN_BARS, DANCE_BARS, type GameName, LANES, TICKS_PER_BEAT, TICKS_PER_SECOND } from "@t3-office/protocol";
import { SAMPLE_RATE, type Signal } from "../guitar/phrase.ts";
import { seeded } from "../world/random.ts";

export const TICKS_PER_BAR = TICKS_PER_BEAT * BEATS_PER_BAR;
const BAR_SECONDS = TICKS_PER_BAR / TICKS_PER_SECOND;
const BEAT = BAR_SECONDS / BEATS_PER_BAR;
const TAIL = 0.15;
const FULL_DRUMS_FROM = 5;
const AM = [57, 60, 64, 69];
const [F, C, G, E] = [[53, 57, 60, 65], [48, 55, 60, 64], [55, 59, 62, 67], [52, 56, 59, 64]] as const;
const CHORDS = [AM, F, C, G, AM, F, G, E] as const;
const LANE_ORDER: readonly number[] = Object.values(LANES);

type Wave = (phase: number) => number;

const square: Wave = (phase) => (phase % 1 < 0.5 ? 1 : -1);
const pulse: Wave = (phase) => (phase % 1 < 0.25 ? 1 : -1);
const triangle: Wave = (phase) => 4 * Math.abs((phase % 1) - 0.5) - 1;
const rnd = seeded(808);
const NOISE = Float32Array.from({ length: 8192 }, () => rnd() * 2 - 1);
const noise: Wave = (phase) => NOISE[Math.floor(phase) % NOISE.length]!;

interface Blip {
  readonly at: number;
  readonly seconds: number;
  readonly from: number;
  readonly to?: number;
  readonly wave: Wave;
  readonly volume: number;
}

const hzOf = (note: number) => 440 * 2 ** ((note - 69) / 12);

function mix(seconds: number, blips: readonly Blip[]): Signal {
  const signal: Signal = new Float32Array(Math.ceil(seconds * SAMPLE_RATE));
  for (const { at, seconds: length, from, to = from, wave, volume } of blips) {
    const [first, count] = [Math.round(at * SAMPLE_RATE), Math.round(length * SAMPLE_RATE)];
    const fade = SAMPLE_RATE * 0.004;
    let phase = 0;
    for (let i = 0; i < count && first + i < signal.length; i += 1) {
      const share = i / count;
      phase += (from + (to - from) * share) / SAMPLE_RATE;
      signal[first + i]! += wave(phase) * volume * (1 - share) * Math.min(1, i / fade);
    }
  }
  return signal;
}

function drums(isFull: boolean): Blip[] {
  return Array.from({ length: BEATS_PER_BAR }, (_, beat) => beat * BEAT).flatMap((at, beat): Blip[] => [
    { at, seconds: 0.14, from: 150, to: 40, wave: triangle, volume: 0.5 },
    { at: at + BEAT / 2, seconds: 0.04, from: 16000, wave: noise, volume: 0.09 },
    ...(isFull && beat % 2 === 1 ? [{ at, seconds: 0.13, from: 9000, wave: noise, volume: 0.2 }] : []),
  ]);
}

function backing(bar: number): Blip[] {
  const chord = CHORDS[bar % CHORDS.length]!;
  const bass = Array.from({ length: 8 }, (_, i): Blip => ({ at: (i * BEAT) / 2, seconds: BEAT * 0.42, from: hzOf(chord[0]! - (i % 2 ? 0 : 12)), wave: triangle, volume: 0.34 }));
  const arpeggio = Array.from({ length: 16 }, (_, i): Blip => ({ at: (i * BEAT) / 4, seconds: 0.09, from: hzOf(chord[i % 4]! + 12), wave: pulse, volume: 0.05 }));
  return [...bass, ...arpeggio];
}

function melody(bar: number): Blip[] {
  const chord = CHORDS[bar % CHORDS.length]!;
  return ARROWS.filter(({ tick }) => Math.floor(tick / TICKS_PER_BAR) === bar).map(({ tick, lane }) => ({
    at: (tick % TICKS_PER_BAR) / TICKS_PER_SECOND,
    seconds: BEAT * 0.8,
    from: hzOf(chord[LANE_ORDER.indexOf(lane)]! + 12),
    wave: square,
    volume: 0.13,
  }));
}

const countIn: readonly Blip[] = Array.from({ length: BEATS_PER_BAR }, (_, beat) => ({ at: beat * BEAT, seconds: 0.09, from: beat === BEATS_PER_BAR - 1 ? 1320 : 880, wave: square, volume: 0.16 }));
const farewell: readonly Blip[] = AM.map((note, i) => ({ at: i * 0.09, seconds: 1.4, from: hzOf(note + 12), wave: square, volume: 0.1 }));

function danceBlips(bar: number): readonly Blip[] {
  if (bar < COUNT_IN_BARS) return countIn;
  return bar === DANCE_BARS - 1 ? farewell : [...drums(bar >= FULL_DRUMS_FROM), ...backing(bar), ...melody(bar)];
}

export type SongName = Exclude<GameName, "claw">;
export const BARS: Readonly<Record<SongName, number>> = { moon_cat: CHORDS.length, moon_step: DANCE_BARS };

export function renderBar(game: SongName, bar: number): Signal {
  return mix(BAR_SECONDS + TAIL, game === "moon_step" ? danceBlips(bar) : backing(bar));
}

export type CatCall = keyof typeof CAT_EVENTS;

const CALL_SECONDS = 0.7;
const CALLS: Readonly<Record<CatCall, readonly Blip[]>> = {
  jumped: [{ at: 0, seconds: 0.16, from: 300, to: 720, wave: square, volume: 0.16 }],
  landed: [{ at: 0, seconds: 0.05, from: 2500, wave: noise, volume: 0.1 }],
  star: [{ at: 0, seconds: 0.07, from: 988, wave: square, volume: 0.13 }, { at: 0.06, seconds: 0.18, from: 1319, wave: square, volume: 0.13 }],
  bounced: [{ at: 0, seconds: 0.2, from: 260, to: 1100, wave: triangle, volume: 0.4 }],
  startled: [{ at: 0, seconds: 0.22, from: 6000, to: 1500, wave: noise, volume: 0.18 }],
  crashed: [{ at: 0, seconds: 0.6, from: 520, to: 70, wave: square, volume: 0.2 }, { at: 0, seconds: 0.25, from: 4000, wave: noise, volume: 0.2 }],
};
const calls = new Map<CatCall, Signal>();

export function catCall(name: CatCall): Promise<Signal> {
  const call = calls.get(name) ?? mix(CALL_SECONDS, CALLS[name]);
  calls.set(name, call);
  return Promise.resolve(call);
}
