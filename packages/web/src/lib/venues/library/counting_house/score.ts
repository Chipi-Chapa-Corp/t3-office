import type { Note } from "../../../audio/perform.ts";
import type { Drum, Hit, Instrument, Part, Score } from "../../../audio/score.ts";
import { seeded } from "../../../world/random.ts";

const STREET = { seconds: 1.6, bright: 2800, gain: 0.3 } as const;
const CLOSE = { seconds: 0.5, bright: 2200, gain: 0.12 } as const;
const SUNG = { timing: 0.015, dynamics: 0.1, strum: 0, lazy: 0.02, skip: 0 } as const;
const BEATS_PER_BAR = 4;
const BARS = 20;
const TEMPO = 116;

const TREBLE: Instrument = {
  attack: 0.06,
  release: 0.16,
  damp: 0.05,
  low: { midi: 55, decay: 40, partials: [-4, -9, -16, -22, -30] },
  high: { midi: 84, decay: 40, partials: [-3, -14, -26, -38] },
  vibrato: { hz: 5.4, cents: 14 },
  air: { low: 1800, high: 5200, gain: 0.05 },
};
const FIDDLE: Instrument = {
  attack: 0.09,
  release: 0.2,
  damp: 0.05,
  low: { midi: 40, decay: 40, partials: [-5, -8, -12, -15, -20, -26, -32] },
  high: { midi: 76, decay: 40, partials: [-6, -12, -20, -28, -36] },
  detune: 5,
  vibrato: { hz: 5, cents: 9 },
};
const BELL: Instrument = {
  attack: 0.002,
  release: 1.8,
  damp: 1.4,
  low: { midi: 60, decay: 3.4, partials: [-4, -9, -12, -20, -26] },
  high: { midi: 96, decay: 1.2, partials: [-4, -16, -28] },
  ring: { ratio: 2.76, gain: 0.3, decay: 0.8 },
};

const [LOW_D, E, F, G, A, B, C, D, HIGH_E] = [62, 64, 66, 67, 69, 71, 72, 74, 76] as const;
const HALF = 0.5;
const GOD_REST: readonly (readonly [midi: number, beats: number])[] = [
  [E, 1], [E, 1], [B, 1], [B, 1], [A, 1], [G, 1], [F, 1], [E, 1], [LOW_D, 1], [E, 1], [F, 1], [G, 1], [A, 1], [B, 3],
  [E, 1], [E, 1], [B, 1], [B, 1], [A, 1], [G, 1], [F, 1], [E, 1], [LOW_D, 1], [E, 1], [F, 1], [G, 1], [A, 1], [B, 3],
  [B, 1], [C, 1], [A, 1], [B, 1], [C, 1], [D, 1], [HIGH_E, 1], [B, 1], [A, 1], [G, 1], [E, 1], [F, 1], [G, 1], [A, 2],
  [G, 1], [A, 1], [B, 2], [C, 1], [B, 1], [B, 1], [A, 1], [G, 1], [F, 1], [E, 2], [G, HALF], [F, HALF], [E, 1], [A, 2],
  [G, 1], [A, 1], [B, 1], [C, 1], [D, 1], [HIGH_E, 1], [B, 1], [A, 1], [G, 1], [F, 1], [E, 3],
];
const CHORDS = [[40, 47], [40, 47], [43, 50], [47, 54], [40, 47], [40, 47], [43, 50], [47, 54], [45, 52], [43, 50], [40, 47], [38, 50], [43, 50], [47, 54], [40, 47], [45, 52], [43, 50], [47, 54], [40, 47]] as const;

function sung(): Note[] {
  let beat = BEATS_PER_BAR - 1;
  return GOD_REST.map(([midi, beats]) => {
    const note = { beat, midi, beats: beats * 0.94, gain: beats > 1 ? 0.85 : 0.75 };
    beat += beats;
    return note;
  });
}

const UNDER = CHORDS.flatMap((chord, bar) => chord.map((midi): Note => ({ beat: (bar + 1) * BEATS_PER_BAR, midi, beats: 3.6, gain: 0.5 })));
const PEAL = Array.from({ length: BARS * 2 }, (_, i) => i * 2).flatMap((beat, round) => [76, 74, 72, 71, 69, 67, 66, 64].slice(0, 4).map((midi, i): Note => ({ beat: beat + i * HALF, midi: midi + (round % 3 === 2 ? -5 : round % 3 === 1 ? 3 : 0), beats: 1.8, gain: 0.6 + 0.3 * Number(i === 0) })));

const part = (instrument: Instrument, gain: number, pan: number, send: number): Part => ({ instrument, touch: SUNG, pan, wide: 0.3, send, gain });
const spark = (low: number, high: number, gain: number, pan: number): Drum => ({ strike: { modes: [], noise: [{ low, high, gain, decay: 0.014 }] }, seconds: 0.07, pan, wide: 0.5, send: 0.15, gain: 0.5 });
const score = (room: Score["room"], parts: Score["parts"], notes: Readonly<Record<string, readonly Note[]>>, drums: Score["drums"] = {}, hits: Readonly<Record<string, readonly Hit[]>> = {}, hiss = 0): Score => ({ bpm: TEMPO, beatsPerBar: BEATS_PER_BAR, gain: 0.75, room, parts, drums, sections: [{ passes: 1, bars: BARS, notes, hits, hiss }] });

function crackle(seed: number, count: number): Hit[] {
  const random = seeded(seed);
  return Array.from({ length: count }, () => ({ beat: random() * BARS * BEATS_PER_BAR, gain: 0.25 + random() ** 2 * 0.75 })).sort((a, b) => a.beat - b.beat);
}

const SECONDS = (BARS * BEATS_PER_BAR * 60) / TEMPO;
const CLOCK = Array.from({ length: Math.floor(SECONDS) }, (_, second): Hit => ({ beat: (second * TEMPO) / 60, gain: second % 2 ? 0.7 : 1 }));

export const VOICES = {
  carol: score(STREET, { boy: part(TREBLE, 0.42, -0.3, 0.5), fiddle: part(FIDDLE, 0.2, -0.45, 0.4) }, { boy: sung(), fiddle: UNDER }),
  bells: score({ seconds: 3, bright: 3600, gain: 0.5 }, { peal: part(BELL, 0.24, 0.3, 0.7) }, { peal: PEAL }),
  clock: score(CLOSE, {}, {}, { tick: { strike: { modes: [{ hz: 1900, gain: 0.05, decay: 0.007 }, { hz: 640, gain: 0.04, decay: 0.014 }], noise: [] }, seconds: 0.05, pan: 0.5, wide: 0.1, send: 0.3, gain: 0.5 } }, { tick: CLOCK }),
  fire: score(CLOSE, {}, {}, { sparks: spark(600, 4200, 0.06, 0.6), logs: spark(180, 1200, 0.07, 0.6) }, { sparks: crackle(31, 170), logs: crackle(37, 60) }),
} as const;
