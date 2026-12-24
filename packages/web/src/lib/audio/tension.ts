import { type Signal, type Strike, levelTo } from "./dsp.ts";
import type { Note, Touch } from "./perform.ts";
import { renderRecord } from "./record.ts";
import { type Drum, type Hit, type Instrument, type Part, type Score, type Section, getPasses } from "./score.ts";

export interface Harmony {
  readonly bass: number;
  readonly third: number;
}

interface Groove {
  readonly steps: readonly number[];
  readonly offbeat: number;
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
const TENSE_ROOMS = 9;
const LOWEST_BASS = 28;
const LOW_REGISTER = 52;
const PHRASE_BARS = 4;
const GROOVE_STEPS = 24;
const FAINT_SHARE = 0.04;
const BOWS_PER_SECOND = 8;
const RINGING_MIDI = 71;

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
    for (const { beat, midi, beats, gain } of Object.entries(section.notes).flatMap(([part, notes]) => notes.map((note) => ({ ...note, gain: note.gain * score.parts[part]!.gain })))) {
      const start = opening + beat;
      for (let step = Math.floor(start / span); step < Math.min(heard.length, (start + beats) / span); step += 1) {
        const { low, all } = heard[step]!;
        const weight = gain * Math.sqrt(Math.min(start + beats, (step + 1) * span) - Math.max(start, step * span));
        all[midi % 12]! += weight;
        if (midi < LOW_REGISTER) low[midi % 12]! += weight;
      }
    }
  }
  let last: Harmony = { bass: 0, third: 0 };
  return heard.map(({ low, all }) => {
    const total = all.reduce((sum, weight) => sum + weight, 0);
    if (total === 0) return last;
    const lowTotal = low.reduce((sum, weight) => sum + weight, total * 0.05);
    const tone = (root: number, interval: number) => all[(root + interval) % 12]!;
    let best = -1;
    for (let bass = 0; bass < 12; bass += 1) {
      const heardThird = Math.max(tone(bass, 3), tone(bass, 4));
      const third = heardThird < FAINT_SHARE * total ? 0 : heardThird === tone(bass, 4) ? 4 : 3;
      const fit = (tone(bass, 0) + 0.8 * tone(bass, 7) + 0.7 * heardThird) / total + (0.5 * low[bass]!) / lowTotal;
      if (fit <= best) continue;
      best = fit;
      last = { bass, third };
    }
    return last;
  });
}

function readGroove({ sections }: Score): Groove {
  const heard = new Float32Array(GROOVE_STEPS);
  for (const { notes, hits } of sections) {
    for (const { beat, gain } of [...Object.values(notes), ...Object.values(hits)].flat()) heard[Math.round(beat * GROOVE_STEPS) % GROOVE_STEPS]! += gain;
  }
  const near = (step: number) => heard[(step + GROOVE_STEPS - 1) % GROOVE_STEPS]! + heard[step]! + heard[step + 1]!;
  const isShuffle = near(8) + near(16) > near(6) + near(12) + near(18);
  const least = 0.08 * heard.reduce((sum, weight) => sum + weight, 0);
  return {
    steps: (isShuffle ? [0, 8, 16] : [0, 6, 12, 18]).filter((step) => near(step) > least).map((step) => step / GROOVE_STEPS),
    offbeat: isShuffle ? 2 / 3 : 1 / 2,
  };
}

function readBackbeat({ sections, beatsPerBar }: Score): number[] {
  const heard = new Float32Array(beatsPerBar * 4);
  for (const { hits } of sections) {
    for (const [drum, strokes] of Object.entries(hits)) {
      if (/snare|clap|rim/i.test(drum)) for (const { beat, gain } of strokes) heard[Math.round(beat * 4) % heard.length]! += gain;
    }
  }
  const strongest = Math.max(...heard);
  if (strongest === 0) return [Math.floor(beatsPerBar / 2)];
  return [...heard.keys()].filter((step) => heard[step]! > strongest * 0.7).map((step) => step / 4);
}

const hasCymbals = ({ drums }: Score): boolean => Object.keys(drums).some((drum) => /hat|shaker|ride/i.test(drum));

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
  noise: [{ low: 2200, high: 5200, gain: 0.075, decay: 0.011 }],
};

const KNUCKLE: Strike = {
  modes: [{ hz: 740, gain: 0.08, decay: 0.012 }],
  noise: [{ low: 400, high: 1600, gain: 0.12, decay: 0.01 }],
};

const HEARTBEAT: Strike = {
  modes: [{ hz: 46, fromHz: 78, gain: 0.45, decay: 0.075, attack: 0.004 }],
  noise: [{ low: 120, high: 420, gain: 0.08, decay: 0.012 }],
};

const PISTON: Strike = {
  modes: [{ hz: 43, fromHz: 190, glide: 0.016, gain: 1, decay: 0.12, attack: 0.001 }],
  noise: [
    { low: 900, high: 5200, gain: 0.3, decay: 0.006 },
    { low: 150, high: 700, gain: 0.2, decay: 0.03 },
  ],
};

function forgeGirder(score: Score): Strike {
  const roots = readHarmony(score).map(({ bass }) => bass);
  const tonic = count(12).sort((a, b) => roots.filter((root) => root === b).length - roots.filter((root) => root === a).length)[0]!;
  const ring = 440 * 2 ** ((raiseTo(tonic, RINGING_MIDI - 6) - 69) / 12);
  const modes = [
    { ratio: 0.43, gain: 0.3, decay: 0.09 },
    { ratio: 1, gain: 0.26, decay: 0.13 },
    { ratio: 1.87, gain: 0.2, decay: 0.1 },
    { ratio: 3.23, gain: 0.16, decay: 0.07 },
    { ratio: 4.91, gain: 0.1, decay: 0.05 },
    { ratio: 7.55, gain: 0.06, decay: 0.03 },
  ];
  const [low, high] = hasCymbals(score) ? [700, 7500] : [300, 1800];
  return {
    modes: modes.map(({ ratio, gain, decay }) => ({ hz: ring * ratio, gain, decay })),
    noise: [{ low, high, gain: 0.32, decay: 0.035, hold: 0.03 }],
  };
}

const STEAM: Strike = { modes: [], noise: [{ low: 2600, high: 11000, gain: 0.1, decay: 0.045, attack: 0.03 }] };

const hit = (strike: Strike, pan = 0, send = 0.1): Drum => ({ strike, seconds: 0.7, pan, send, gain: 1 });

function arrangePulse(score: Score): Arrangement {
  const { beatsPerBar } = score;
  const { steps, offbeat } = readGroove(score);
  const accent = (step: number): number => (step === 0 ? 0.6 : step === offbeat ? 1 : 0.28);
  return {
    drums: { tick: hit(hasCymbals(score) ? TICK : KNUCKLE, 0.2), heart: hit(HEARTBEAT, 0, 0) },
    section: {
      bars: 1,
      notes: {},
      hits: {
        tick: count(beatsPerBar).flatMap((beat) => steps.map((step) => ({ beat: beat + step, gain: accent(step) }))),
        heart: [{ beat: 0, gain: 1 }, { beat: offbeat, gain: 0.7 }],
      },
    },
  };
}

function arrangeDrive(score: Score): Arrangement {
  const span = getChordBeats(score);
  const phrase = PHRASE_BARS * score.beatsPerBar;
  const harmony = readHarmony(score);
  const { steps, offbeat } = readGroove(score);
  const strokes = count(span).flatMap((beat) => (steps.includes(offbeat) ? [beat, beat + offbeat] : [beat]));
  const notes = harmony.flatMap(({ bass }, chord) => {
    const midi = raiseTo(bass, LOWEST_BASS);
    const next = raiseTo(harmony[(chord + 1) % harmony.length]!.bass, LOWEST_BASS);
    const swell = (3 * ((chord * span) % phrase)) / phrase;
    return strokes.map((stroke, order): Note => {
      const leadsAway = order === strokes.length - 1 && next !== midi;
      return {
        beat: chord * span + stroke,
        midi: leadsAway ? next + (next < midi ? 1 : -1) : midi,
        beats: 0.4,
        gain: toGain((Number.isInteger(stroke) ? -11 : -15) + swell),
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
  const harmony = readHarmony(score);
  const bows = Math.min(4, Math.round((BOWS_PER_SECOND * 60) / score.bpm));
  const notes = harmony.flatMap(({ bass, third }, chord) => {
    const place = (chord * span) % phrase;
    const next = harmony[(chord + 1) % harmony.length]!.bass;
    const leading = place >= phrase - span && next !== bass ? [raiseTo(next + 11, 55), raiseTo(next + 5, 60)] : [];
    const voices = new Set([raiseTo(bass, 40), raiseTo(bass + 7, 55), raiseTo(bass + third, 60), ...leading]);
    return count(span * bows).flatMap((bow) => {
      const swell = ((place + bow / bows) / phrase) ** 1.5;
      return Array.from(voices, (midi): Note => ({
        beat: chord * span + bow / bows,
        midi,
        beats: 1 / bows,
        gain: toGain(-20 + 8 * swell - (bow % 2) * 3),
      }));
    });
  });
  return {
    parts: { strings: { instrument: LOW_STRINGS, touch: LOOSE, pan: 0, wide: 0.6, send: 0.5, gain: 1 } },
    section: { bars: countBars(score), notes: { strings: notes }, hits: {} },
  };
}

function arrangeMachine(score: Score): Arrangement {
  const { beatsPerBar } = score;
  const { steps, offbeat } = readGroove(score);
  const last = beatsPerBar - 1;
  const strides = count(beatsPerBar).filter((beat) => beat === 0 || beatsPerBar % 2 === 0);
  const backbeat = readBackbeat(score).map((beat): Hit => ({ beat, gain: 0.45 }));
  const fill = steps.map((step, order): Hit => ({ beat: last + step, gain: 0.2 + 0.12 * order }));
  const playBars = (getHits: (phraseBar: number) => readonly Hit[]): Hit[] =>
    count(countBars(score)).flatMap((bar) => {
      const phraseBar = bar % PHRASE_BARS;
      return getHits(phraseBar).map(({ beat, gain }) => ({ beat: bar * beatsPerBar + beat, gain: gain * toGain(phraseBar - PHRASE_BARS + 1) }));
    });
  return {
    drums: { piston: hit(PISTON), girder: hit(forgeGirder(score), -0.25, 0.3), steam: hit(STEAM, 0.35, 0.2) },
    section: {
      bars: countBars(score),
      notes: {},
      hits: {
        piston: playBars(() => strides.map((beat) => ({ beat, gain: beat === 0 ? 1 : 0.7 }))),
        girder: playBars((phraseBar) => (phraseBar === PHRASE_BARS - 1 ? [...backbeat, ...fill] : backbeat)),
        steam: playBars((phraseBar) => (hasCymbals(score) && phraseBar % 2 === 1 ? [{ beat: last + offbeat, gain: 1.2 }] : [])),
      },
    },
  };
}

export const TENSION_LAYERS = {
  pulse: { from: 0, to: 0.45, level: -39, arrange: arrangePulse },
  drive: { from: 0, to: 0.85, level: -35, arrange: arrangeDrive },
  dread: { from: 0.15, to: 0.97, level: -29, arrange: arrangeDread },
  machine: { from: 0.4, to: 0.97, level: -27.5, arrange: arrangeMachine },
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
