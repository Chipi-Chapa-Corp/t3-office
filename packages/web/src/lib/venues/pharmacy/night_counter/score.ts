import type { Drum, Hit, Instrument, Part, Score } from "../../../audio/score.ts";
import type { Note } from "../../../audio/perform.ts";
import { BEATS_PER_BAR, TEMPO } from "../../../underneath/motif.ts";

const HARMONY = [[53, 57, 60], [52, 55, 60], [50, 57, 65], [46, 58, 62], [53, 57, 65], [55, 58, 62], [48, 58, 64], [53, 60, 69]] as const;
const LOOSE = { timing: 0.008, dynamics: 0.12, strum: 0.012, lazy: 0, skip: 0 } as const;
const COPPER_ROOM = { seconds: 2.6, bright: 5200, gain: 0.6 } as const;

const MUSIC_BOX: Instrument = {
  attack: 0.001,
  release: 0.5,
  damp: 0.7,
  low: { midi: 60, decay: 1.9, partials: [0, -34, -40, -21, -50, -38] },
  high: { midi: 100, decay: 0.6, partials: [0, -40, -46, -30, -60, -50] },
  ring: { ratio: 6.27, gain: 0.05, decay: 0.09 },
};
const FINGERTIP: Instrument = {
  attack: 0.003,
  release: 0.12,
  damp: 0.8,
  low: { midi: 28, decay: 0.9, partials: [0, -7, -14, -20, -27, -33] },
  high: { midi: 60, decay: 0.35, partials: [0, -10, -18, -26, -34, -42] },
};
const WINGS: Instrument = {
  attack: 0.012,
  release: 0.05,
  damp: 0.2,
  low: { midi: 60, decay: 0.5, partials: [-4, -8, -12, -15, -18, -22] },
  high: { midi: 100, decay: 0.3, partials: [-4, -12, -18, -24, -30, -38] },
  vibrato: { hz: 27, cents: 38 },
};
const DROPLET: Instrument = {
  attack: 0.002,
  release: 0.08,
  damp: 1.4,
  low: { midi: 60, decay: 0.32, partials: [0, -26, -40, -50, -60, -60] },
  high: { midi: 100, decay: 0.12, partials: [0, -30, -46, -60, -60, -60] },
  glide: 0.05,
};
const BREATH: Instrument = {
  attack: 1.1,
  release: 1.6,
  damp: 0.05,
  low: { midi: 40, decay: 40, partials: [-3, -12, -18, -26, -34, -42] },
  high: { midi: 80, decay: 40, partials: [-6, -20, -30, -40, -50, -60] },
  detune: 6,
  vibrato: { hz: 0.3, cents: 4 },
};
const PESTLE: Drum = {
  strike: {
    modes: [{ hz: 310, gain: 0.1, decay: 0.05 }, { hz: 820, gain: 0.05, decay: 0.03 }],
    noise: [{ low: 700, high: 3200, gain: 0.05, decay: 0.09 }],
  },
  seconds: 0.25,
  pan: -0.25,
  send: 0.5,
  gain: 0.6,
};

const part = (instrument: Instrument, gain: number, pan: number, send: number): Part => ({ instrument, touch: LOOSE, pan, wide: 0.3, send, gain });
const eachBar = (draw: (chord: (typeof HARMONY)[number], bar: number) => readonly Note[]): Note[] => HARMONY.flatMap((chord, bar) => draw(chord, bar).map((note) => ({ ...note, beat: note.beat + bar * BEATS_PER_BAR })));
const score = (parts: Score["parts"], notes: Readonly<Record<string, readonly Note[]>>, drums: Score["drums"] = {}, hits: Readonly<Record<string, readonly Hit[]>> = {}): Score => ({
  bpm: TEMPO,
  beatsPerBar: BEATS_PER_BAR,
  gain: 0.8,
  room: COPPER_ROOM,
  parts,
  drums,
  sections: [{ passes: 1, bars: HARMONY.length, notes, hits, hiss: 0 }],
});

const line = (tune: readonly (readonly [beat: number, midi: number, beats: number])[], gain: number): Note[] => tune.map(([beat, midi, beats]) => ({ beat, midi, beats, gain }));

const LULLABY = line([
  [0, 84, 1.5], [1.5, 81, 0.5], [2, 77, 2], [4, 79, 1.5], [5.5, 76, 0.5], [6, 72, 2],
  [8, 77, 1], [9, 81, 1], [10, 86, 2], [12, 84, 1.5], [13.5, 82, 0.5], [14, 77, 2],
  [16, 84, 1.5], [17.5, 81, 0.5], [18, 89, 2], [20, 86, 1.5], [21.5, 82, 0.5], [22, 79, 2],
  [24, 82, 1], [25, 81, 1], [26, 79, 1], [27, 76, 1], [28, 77, 3.5],
], 0.7);
const SERENADE = eachBar(([, middle, top], bar) => [0, 0.5, 0.75, 1.5, 2, 2.5, 2.75].map((beat, i) => ({ beat, midi: [top, top, middle, top, top + (bar % 2 ? -12 : 0) + 12, top, middle][i]! + 24, beats: 0.2, gain: i % 2 ? 0.4 : 0.65 })));

export const VOICES = {
  still: score({ air: part(BREATH, 0.26, 0, 0.7), box: part(MUSIC_BOX, 0.1, 0.2, 0.8) }, { air: eachBar((chord) => chord.map((midi) => ({ beat: 0, midi, beats: 4, gain: 0.7 }))), box: LULLABY.filter((_, i) => i % 3 === 0) }),
  cricket: score({ wings: part(WINGS, 0.13, 0.45, 0.45) }, { wings: SERENADE }),
  mortar: score(
    { bass: part(FINGERTIP, 0.5, -0.2, 0.25) },
    { bass: eachBar(([root, middle]) => [[0, root - 12], [1.5, root - 12], [2, middle - 12], [3, root]].map(([beat, midi]) => ({ beat: beat!, midi: midi!, beats: 0.8, gain: 0.8 }))) },
    { pestle: PESTLE },
    { pestle: HARMONY.flatMap((_, bar) => [0, 1, 2, 3, 3.5].map((beat, i) => ({ beat: bar * BEATS_PER_BAR + beat, gain: i % 2 ? 0.45 : 0.8 }))) },
  ),
  suds: score({ drops: part(DROPLET, 0.2, -0.4, 0.6) }, { drops: eachBar(([root, middle, top], bar) => Array.from({ length: 8 }, (_, i) => ({ beat: i / 2 + 0.25, midi: [root + 24, middle + 24, top + 24, root + 36][(i * 3 + bar) % 4]!, beats: 0.22, gain: 0.35 + ((i * 5) % 3) * 0.15 }))) }),
  home: score({ box: part(MUSIC_BOX, 0.3, 0, 0.6), low: part(MUSIC_BOX, 0.16, -0.2, 0.5) }, { box: LULLABY, low: eachBar((chord) => [0, 1, 2, 3].map((beat) => ({ beat, midi: chord[[0, 1, 2, 1][beat]!]! + 12, beats: 1, gain: 0.5 }))) }),
} satisfies Readonly<Record<string, Score>>;
