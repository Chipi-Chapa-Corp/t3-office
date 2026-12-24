import { type Signal, type Strike, levelTo } from "./dsp.ts";
import type { Note, Touch } from "./perform.ts";
import { renderRecord } from "./record.ts";
import { type Drum, type Hit, type Instrument, type Part, type Score, type Section, getPasses } from "./score.ts";

export interface Harmony {
  readonly bass: number;
  readonly third: number;
}

interface Arrangement {
  readonly parts?: Readonly<Record<string, Part>>;
  readonly drums?: Readonly<Record<string, Drum>>;
  readonly section: Omit<Section, "passes" | "hiss">;
}

interface TensionLayer {
  readonly from: number;
  readonly to: number;
  readonly level: number;
  readonly arrange: (score: Score) => Arrangement;
}

const CALM_ROOMS = 4;
const TENSE_ROOMS = 7;
const LOWEST_BASS = 28;
const LOW_REGISTER = 52;
const PHRASE_BARS = 4;
const STEPS_PER_BEAT = 4;

export function getTension(rooms: number): number {
  return 1 - Math.exp(-Math.max(0, rooms - CALM_ROOMS) / TENSE_ROOMS);
}

const countBars = ({ sections }: Score): number => sections.reduce((sum, { passes, bars }) => sum + passes * bars, 0);
const getChordBeats = ({ beatsPerBar }: Score): number => (beatsPerBar % 2 === 0 ? beatsPerBar / 2 : beatsPerBar);
const toGain = (decibels: number): number => 10 ** (decibels / 20);
const raiseTo = (pitchClass: number, low: number): number => low + ((pitchClass - low + 120) % 12);
const count = (length: number): number[] => Array.from({ length }, (_, index) => index);

export function readHarmony(score: Score): Harmony[] {
  const span = getChordBeats(score);
  const heard = count((countBars(score) * score.beatsPerBar) / span).map(() => ({ low: new Float32Array(12), all: new Float32Array(12) }));
  for (const { section, beat: opening } of getPasses(score)) {
    for (const { beat, midi, beats, gain } of Object.values(section.notes).flat()) {
      const start = opening + beat;
      for (let step = Math.floor(start / span); step < Math.min(heard.length, (start + beats) / span); step += 1) {
        const { low, all } = heard[step]!;
        const weight = gain * Math.sqrt(Math.min(start + beats, (step + 1) * span) - Math.max(start, step * span));
        all[midi % 12]! += weight;
        if (midi < LOW_REGISTER) low[midi % 12]! += weight;
      }
    }
  }
  let last: Harmony = { bass: 0, third: 4 };
  return heard.map(({ low, all }) => {
    const total = all.reduce((sum, weight) => sum + weight, 0);
    if (total === 0) return last;
    const lowTotal = low.reduce((sum, weight) => sum + weight, total * 0.05);
    const tone = (root: number, interval: number) => all[(root + interval) % 12]!;
    let best = -1;
    for (let bass = 0; bass < 12; bass += 1) {
      const third = tone(bass, 3) > tone(bass, 4) ? 3 : 4;
      const fit = (tone(bass, 0) + 0.8 * tone(bass, 7) + 0.7 * tone(bass, third)) / total + (0.5 * low[bass]!) / lowTotal;
      if (fit <= best) continue;
      best = fit;
      last = { bass, third };
    }
    return last;
  });
}

const slope = (partials: number, decibelsPerOctave: number): number[] =>
  count(partials).map((index) => -decibelsPerOctave * Math.log2(index + 1));

const TIGHT: Touch = { timing: 0.002, dynamics: 0.7, strum: 0, lazy: 0, skip: 0 };
const LOOSE: Touch = { timing: 0.006, dynamics: 1, strum: 0.004, lazy: 0, skip: 0 };

const ENGINE_BASS: Instrument = {
  attack: 0.003,
  release: 0.03,
  damp: 0.05,
  detune: 6,
  filter: { from: 1900, to: 190, seconds: 0.045 },
  low: { midi: 28, decay: 0.5, partials: slope(32, 4.5) },
  high: { midi: 52, decay: 0.4, partials: slope(32, 6) },
};

const LOW_STRINGS: Instrument = {
  attack: 0.05,
  release: 0.04,
  damp: 0,
  detune: 7,
  vibrato: { hz: 5.3, cents: 9 },
  low: { midi: 40, decay: 6, partials: slope(12, 6.5) },
  high: { midi: 76, decay: 5, partials: slope(12, 9) },
};

const TICK: Strike = {
  modes: [{ hz: 2870, gain: 0.03, decay: 0.006 }],
  noise: [{ low: 5200, high: 12500, gain: 0.2, decay: 0.013 }],
};

const HEARTBEAT: Strike = {
  modes: [{ hz: 46, fromHz: 78, gain: 0.8, decay: 0.075, attack: 0.004 }],
  noise: [{ low: 120, high: 420, gain: 0.08, decay: 0.012 }],
};

const PISTON: Strike = {
  modes: [{ hz: 43, fromHz: 190, glide: 0.016, gain: 1, decay: 0.12, attack: 0.001 }],
  noise: [
    { low: 900, high: 5200, gain: 0.3, decay: 0.006 },
    { low: 150, high: 700, gain: 0.2, decay: 0.03 },
  ],
};

const GIRDER: Strike = {
  modes: [
    { hz: 211, gain: 0.3, decay: 0.09 },
    { hz: 487, gain: 0.26, decay: 0.13 },
    { hz: 913, gain: 0.2, decay: 0.1 },
    { hz: 1571, gain: 0.16, decay: 0.07 },
    { hz: 2389, gain: 0.1, decay: 0.05 },
    { hz: 3677, gain: 0.06, decay: 0.03 },
  ],
  noise: [{ low: 700, high: 7500, gain: 0.32, decay: 0.035, hold: 0.03 }],
};

const STEAM: Strike = { modes: [], noise: [{ low: 2600, high: 11000, gain: 0.1, decay: 0.045, attack: 0.03 }] };

const hit = (strike: Strike, pan = 0, send = 0.1): Drum => ({ strike, seconds: 0.7, pan, send, gain: 1 });

function arrangePulse({ beatsPerBar }: Score): Arrangement {
  const steps = count(beatsPerBar * STEPS_PER_BEAT * 2);
  const accents = [0.5, 0.28, 1, 0.28] as const;
  return {
    drums: { tick: hit(TICK, 0.2), heart: hit(HEARTBEAT, 0, 0) },
    section: {
      bars: 2,
      notes: {},
      hits: {
        tick: steps.map((step) => ({ beat: step / STEPS_PER_BEAT, gain: accents[step % STEPS_PER_BEAT]! })),
        heart: [0, beatsPerBar].flatMap((bar) => [{ beat: bar, gain: 1 }, { beat: bar + 0.5, gain: 0.7 }]),
      },
    },
  };
}

function arrangeDrive(score: Score): Arrangement {
  const span = getChordBeats(score);
  const harmony = readHarmony(score);
  const notes = harmony.flatMap(({ bass }, chord) => {
    const midi = raiseTo(bass, LOWEST_BASS);
    const next = raiseTo(harmony[(chord + 1) % harmony.length]!.bass, LOWEST_BASS);
    return count(span * 2).map((eighth): Note => {
      const leadsAway = eighth === span * 2 - 1 && next !== midi;
      return {
        beat: chord * span + eighth / 2,
        midi: leadsAway ? next + (next < midi ? 1 : -1) : midi,
        beats: 0.4,
        gain: toGain(eighth % 2 === 0 ? -8 : -11),
      };
    });
  });
  return {
    parts: { engine: { instrument: ENGINE_BASS, touch: TIGHT, pan: 0, wide: 0.1, send: 0.06, gain: 1 } },
    section: { bars: countBars(score), notes: { engine: notes }, hits: {} },
  };
}

function arrangeDread(score: Score): Arrangement {
  const span = getChordBeats(score);
  const phrase = PHRASE_BARS * score.beatsPerBar;
  const notes = readHarmony(score).flatMap(({ bass, third }, chord) => {
    const place = (chord * span) % phrase;
    const isEdge = place >= phrase - score.beatsPerBar;
    const voices = [raiseTo(bass, 40), raiseTo(bass + 7, 55), raiseTo(bass + third, 60), ...(isEdge ? [raiseTo(bass + 1, 67), raiseTo(bass + 6, 72)] : [])];
    return count(span * STEPS_PER_BEAT).flatMap((bow) => {
      const swell = ((place + bow / STEPS_PER_BEAT) / phrase) ** 1.5;
      return voices.map((midi): Note => ({
        beat: chord * span + bow / STEPS_PER_BEAT,
        midi,
        beats: 1 / STEPS_PER_BEAT,
        gain: toGain(-22 + 10 * swell - (bow % 2) * 3),
      }));
    });
  });
  return {
    parts: { strings: { instrument: LOW_STRINGS, touch: LOOSE, pan: 0, wide: 0.6, send: 0.5, gain: 1 } },
    section: { bars: countBars(score), notes: { strings: notes }, hits: {} },
  };
}

function arrangeMachine({ beatsPerBar }: Score): Arrangement {
  const beats = count(beatsPerBar * 2);
  const every = (chosen: readonly number[], gain: number): Hit[] => chosen.map((beat) => ({ beat, gain }));
  return {
    drums: { piston: hit(PISTON), girder: hit(GIRDER, -0.25, 0.3), steam: hit(STEAM, 0.35, 0.2) },
    section: {
      bars: 2,
      notes: {},
      hits: {
        piston: every(beats, 1),
        girder: [...every(beats.filter((beat) => (beat % beatsPerBar) % 2 === 1), 0.7), { beat: beatsPerBar * 2 - 0.25, gain: 0.28 }],
        steam: every(beats.map((beat) => beat + 0.5), 1.2),
      },
    },
  };
}

export const TENSION_LAYERS = {
  pulse: { from: 0.02, to: 0.4, level: -32.7, arrange: arrangePulse },
  drive: { from: 0.15, to: 0.65, level: -31.6, arrange: arrangeDrive },
  dread: { from: 0.35, to: 0.9, level: -31.3, arrange: arrangeDread },
  machine: { from: 0.45, to: 0.95, level: -25.4, arrange: arrangeMachine },
} as const satisfies Record<string, TensionLayer>;

export type TensionLayerName = keyof typeof TENSION_LAYERS;
export const TENSION_LAYER_NAMES = Object.keys(TENSION_LAYERS) as TensionLayerName[];

export function getLayerGain(name: TensionLayerName, tension: number): number {
  const { from, to } = TENSION_LAYERS[name];
  const share = Math.min(1, Math.max(0, (tension - from) / (to - from)));
  return share * share * (3 - 2 * share);
}

export function composeTension(name: TensionLayerName, score: Score): Score {
  const { arrange }: TensionLayer = TENSION_LAYERS[name];
  const { parts = {}, drums = {}, section } = arrange(score);
  const { bpm, beatsPerBar } = score;
  const room = { seconds: 1.1, bright: 3200, gain: 0.4 };
  return { bpm, beatsPerBar, gain: 1, room, parts, drums, sections: [{ ...section, passes: 1, hiss: 0 }] };
}

export function renderTension(name: TensionLayerName, score: Score): Signal[] {
  const channels = renderRecord(composeTension(name, score));
  levelTo(channels, TENSION_LAYERS[name].level, 0.4);
  return channels;
}
