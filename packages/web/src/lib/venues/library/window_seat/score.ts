import type { Drum, Hit, Score } from "../../../audio/score.ts";
import { BEATS_PER_BAR, TEMPO } from "../../../underneath/motif.ts";
import { seeded } from "../../../world/random.ts";

const BARS = 8;
const DRY = { seconds: 0.5, bright: 2600, gain: 0.12 } as const;
const PATTERS = 260;
const TICKS_PER_BEAT = 60 / TEMPO;

const patter = (low: number, high: number, gain: number, pan: number): Drum => ({ strike: { modes: [], noise: [{ low, high, gain, decay: 0.012 }] }, seconds: 0.06, pan, wide: 0.9, send: 0.15, gain: 0.5 });
const score = (drums: Score["drums"], hits: Readonly<Record<string, readonly Hit[]>>): Score => ({ bpm: TEMPO, beatsPerBar: BEATS_PER_BAR, gain: 0.8, room: DRY, parts: {}, drums, sections: [{ passes: 1, bars: BARS, notes: {}, hits, hiss: 0 }] });

function falling(seed: number, count: number): Hit[] {
  const random = seeded(seed);
  return Array.from({ length: count }, () => ({ beat: random() * BARS * BEATS_PER_BAR, gain: 0.25 + random() ** 2 * 0.75 })).sort((a, b) => a.beat - b.beat);
}

export const VOICES = {
  rain: score({ pane: patter(1800, 6500, 0.05, 0), leaves: patter(500, 1900, 0.05, 0.4) }, { pane: falling(3, PATTERS), leaves: falling(5, PATTERS) }),
  drips: score({ sill: patter(900, 3200, 0.07, -0.2) }, { sill: falling(9, 22) }),
  room: score(
    { tick: { strike: { modes: [{ hz: 2300, gain: 0.04, decay: 0.006 }, { hz: 880, gain: 0.03, decay: 0.012 }], noise: [] }, seconds: 0.05, pan: 0.6, wide: 0.1, send: 0.3, gain: 0.4 }, fire: patter(700, 4200, 0.05, 0.7) },
    { tick: Array.from({ length: Math.round(BARS * BEATS_PER_BAR * TICKS_PER_BEAT) }, (_, second) => ({ beat: second / TICKS_PER_BEAT, gain: second % 2 ? 0.7 : 1 })), fire: falling(17, 40) },
  ),
} as const;
