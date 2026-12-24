import type { VinylTrackId } from "@t3-office/protocol";
import { type Bar, Band, bassNote, voiceChord } from "./band.ts";
import type { Signal } from "./dsp.ts";
import type { Song } from "./score.ts";

interface Track extends Song {
  readonly arrange: (band: Band) => void;
}

const STRAIGHT = { grid: 0.5, amount: 0 };

function playChord(
  band: Band,
  voice: Parameters<Band["note"]>[0],
  bar: Bar,
  { beat, beats, low, gain, strum = 0 }: {
    readonly beat: number;
    readonly beats: number;
    readonly low: number;
    readonly gain: number;
    readonly strum?: number;
  },
): void {
  voiceChord(bar.chordAt(beat), low).forEach((midi, index, notes) => {
    band.note(voice, midi, bar.start + beat + index * strum, beats, gain, (index / (notes.length - 1) - 0.5) * 0.6);
  });
}

export const TRACKS: Readonly<Record<VinylTrackId, Track>> = {
  lofi_chill: {
    bpm: 76,
    meter: 4,
    repeats: 2,
    swing: { grid: 0.5, amount: 0.16 },
    warmth: 4200,
    echo: 0.16,
    chords: "Fmaj9 Em7 Dm9 Cmaj9 Am9 D9 Gm9 C13",
    melody: `
      r:1.5 A4:1 G4:0.75 E4:0.75  r:1.75 B4:1.25 G4:1  r:1.5 A4:1 C5:1 E5:0.5  r:1 D5:1.25 C5:1.25 G4:0.5
      r:1.5 E5:1.25 C5:0.75 B4:0.5  r:1.25 A4:1.25 C5:1 D5:0.5  r:1.5 D5:1 C5:0.75 Bb4:0.75  r:1 A4:1.25 G4:1.25 E4:0.5`,
    arrange(band) {
      band.melody("bells", 0.1, { transpose: 12 });
      band.melody("electricPiano", 0.17, { from: 8 });
      band.forEachBar((bar) => {
        playChord(band, "electricPiano", bar, { beat: 0, beats: 2.2, low: 52, gain: 0.13, strum: 0.02 });
        playChord(band, "electricPiano", bar, { beat: 2.5, beats: 1.3, low: 52, gain: 0.08, strum: 0.02 });
        const root = bassNote(bar.chordAt(0).root);
        band.note("upright", root, bar.start, 1.6, 0.42);
        band.note("upright", root + 7, bar.start + 2.5, 0.9, 0.3);
        for (const beat of [0, 2.5]) band.drum("kick", bar.start + beat, 0.42);
        for (const beat of [1, 3]) band.drum("snare", bar.start + beat, 0.3);
        for (let beat = 0; beat < 4; beat += 0.5) band.drum("hat", bar.start + beat, beat % 1 ? 0.28 : 0.42, 0.25);
      });
    },
  },
  new_year: {
    bpm: 98,
    meter: 4,
    repeats: 1,
    swing: STRAIGHT,
    warmth: 9000,
    echo: 0.26,
    chords: "F C7 F7 Bb F C7 Bb|C7 F F C7 F7 Bb F C7 Bb|C7 F",
    melody: `
      F4:1.5 F4:0.5 F4:1 A4:1  G4:1.5 F4:0.5 G4:1 A4:1  F4:1.5 F4:0.5 A4:1 C5:1  D5:3 D5:1
      C5:1.5 A4:0.5 A4:1 F4:1  G4:1.5 F4:0.5 G4:1 A4:1  F4:1.5 D4:0.5 D4:1 C4:1  F4:3 D5:1
      C5:1.5 A4:0.5 A4:1 F4:1  G4:1.5 F4:0.5 G4:1 D5:1  C5:1.5 A4:0.5 A4:1 C5:1  D5:3 D5:1
      C5:1.5 A4:0.5 A4:1 F4:1  G4:1.5 F4:0.5 G4:1 A4:1  F4:1.5 D4:0.5 D4:1 C4:1  F4:3 C4:1`,
    arrange(band) {
      band.melody("bells", 0.2, { transpose: 12 });
      band.melody("electricPiano", 0.09);
      band.forEachBar((bar) => {
        playChord(band, "pad", bar, { beat: 0, beats: bar.halves.length > 1 ? 2 : 4, low: 53, gain: 0.03 });
        if (bar.halves.length > 1) playChord(band, "pad", bar, { beat: 2, beats: 2, low: 53, gain: 0.03 });
        for (const beat of [0, 2]) band.note("upright", bassNote(bar.chordAt(beat).root), bar.start + beat, 1.5, 0.3);
        for (const beat of [1, 3]) playChord(band, "piano", bar, { beat, beats: 0.6, low: 57, gain: 0.05, strum: 0.01 });
        for (let beat = 0; beat < 4; beat += 0.5) band.drum("sleigh", bar.start + beat, beat % 1 ? 0.35 : 0.7, -0.2);
        if (bar.index % 8 > 3) band.drum("brush", bar.start + 2, 0.4);
      });
    },
  },
  november_snow: {
    bpm: 68,
    meter: 4,
    repeats: 2,
    swing: { grid: 0.5, amount: 0.08 },
    warmth: 3400,
    echo: 0.3,
    chords: "Am9 Fmaj7 Cmaj7 G6 Am9 Fmaj7 Dm9 Em7",
    melody: `
      E5:2 r:0.5 D5:0.5 C5:1  C5:1.5 A4:2.5  G4:1 B4:1 D5:1.5 E5:0.5  D5:3 r:1
      E5:2 G5:1 E5:1  C5:1.5 D5:0.5 A4:2  F5:1.5 E5:0.5 D5:1 C5:1  B4:3 r:1`,
    arrange(band) {
      band.melody("piano", 0.17);
      band.melody("bells", 0.04, { from: 8, transpose: 12, pan: 0.3 });
      band.forEachBar((bar) => {
        playChord(band, "pad", bar, { beat: 0, beats: 4, low: 50, gain: 0.05 });
        for (let step = 0; step < 4; step += 1) {
          const notes = voiceChord(bar.chordAt(0), 52);
          band.note("electricPiano", notes[step % notes.length]!, bar.start + step + 0.5, 1.4, 0.07, step % 2 ? 0.35 : -0.35);
        }
        band.note("upright", bassNote(bar.chordAt(0).root), bar.start, 3.4, 0.36);
        band.drum("kick", bar.start, 0.34);
        band.drum("brush", bar.start + 2, 0.6);
        if (bar.index > 7) for (let beat = 0; beat < 4; beat += 1) band.drum("shaker", bar.start + beat + 0.5, 0.3, 0.3);
      });
    },
  },
  bossa_cafe: {
    bpm: 128,
    meter: 4,
    repeats: 2,
    swing: STRAIGHT,
    warmth: 7000,
    echo: 0.14,
    chords: "Cmaj9 A7 Dm9 G13 Em7 A7 Dm9 G13 Fmaj7 Fm6 Em7 A7 Dm9 G13 Cmaj9 G13",
    melody: `
      r:0.5 E5:1 G5:0.5 B5:2  A5:1.5 G5:0.5 E5:1 C#5:1  D5:0.5 F5:1 A5:2.5  G5:1.5 F5:0.5 E5:1 D5:1
      B4:1.5 D5:0.5 G5:2  G5:0.5 E5:1 C#5:2.5  F5:1.5 E5:0.5 D5:1 A4:1  B4:3 r:1
      A5:1.5 G5:0.5 E5:1 C5:1  D5:1 F5:0.5 Ab5:2.5  G5:1.5 E5:0.5 D5:1 B4:1  C#5:1 E5:1 G5:2
      F5:1 E5:0.5 D5:1.5 A4:1  B4:1 D5:1 E5:1 F5:1  E5:3 r:1  r:4`,
    arrange(band) {
      band.melody("flute", 0.12, { pan: 0.15 });
      band.melody("electricPiano", 0.14, { from: 16 });
      band.forEachBar((bar) => {
        const isAnswer = bar.index % 2 === 1;
        for (const beat of isAnswer ? [0.5, 2, 3.5] : [0, 1.5, 3]) {
          playChord(band, "nylon", bar, { beat, beats: 0.8, low: 53, gain: 0.13, strum: 0.012 });
        }
        const root = bassNote(bar.chordAt(0).root);
        for (const [beat, midi, beats] of [[0, root, 1.4], [1.5, root + 7, 0.4], [2, root + 7, 1.4], [3.5, bassNote(bar.next.root), 0.4]] as const) {
          band.note("upright", midi, bar.start + beat, beats, 0.33);
        }
        for (let beat = 0; beat < 4; beat += 0.5) band.drum("shaker", bar.start + beat, beat % 1 ? 0.35 : 0.6, 0.35);
        for (const beat of isAnswer ? [1, 2.5] : [0, 1.5, 3]) band.drum("rim", bar.start + beat, 0.24, -0.3);
      });
    },
  },
  jazz_blues: {
    bpm: 100,
    meter: 4,
    repeats: 2,
    swing: { grid: 0.5, amount: 0.32 },
    warmth: 6200,
    echo: 0.2,
    chords: "F7 Bb9 F7 F7 Bb9 Bb9 F7 D7 Gm9 C13 F7|D7 Gm7|C7",
    melody: `
      r:0.5 F4:0.5 Ab4:0.5 A4:0.5 C5:1.5 r:0.5  D5:0.5 C5:0.5 Ab4:0.5 F4:1 r:1.5
      r:0.5 F4:0.5 Ab4:0.5 A4:0.5 C5:1 Eb5:1  D5:0.5 C5:0.5 A4:1 F4:1 r:1
      r:0.5 F4:0.5 Ab4:0.5 Bb4:0.5 D5:1.5 r:0.5  D5:0.5 C5:0.5 Ab4:0.5 F4:1 r:1.5
      r:0.5 A4:0.5 C5:0.5 D5:0.5 C5:1 A4:1  F#4:1 A4:0.5 C5:1 r:1.5
      Bb4:1 D5:0.5 F5:1 D5:0.5 Bb4:1  E5:0.5 D5:0.5 C5:0.5 Bb4:1 G4:1.5
      A4:0.5 Ab4:0.5 F4:1 r:2  r:4`,
    arrange(band) {
      band.melody("electricPiano", 0.2, { transpose: 12, pan: 0.1 });
      band.melody("bells", 0.09, { from: 12, transpose: 12, pan: -0.2 });
      band.forEachBar((bar) => {
        for (let beat = 0; beat < 4; beat += 1) {
          const chord = bar.chordAt(beat);
          const root = bassNote(chord.root);
          const target = beat === 1 && bar.halves.length > 1 ? bar.chordAt(2) : bar.next;
          const isApproach = beat === 3 || (beat === 1 && bar.halves.length > 1);
          const walked = beat === 0 || bar.halves.length > 1 ? root : root + chord.intervals[beat]!;
          band.note("upright", isApproach ? bassNote(target.root) + (bar.index % 2 ? 1 : -1) : walked, bar.start + beat, 0.92, 0.38);
          band.drum("ride", bar.start + beat, 0.55, 0.3);
          if (beat % 2) {
            band.drum("ride", bar.start + beat + 0.5, 0.34, 0.3);
            band.drum("hat", bar.start + beat, 0.4, -0.3);
          }
        }
        for (const beat of bar.index % 2 ? [0.5, 2.5] : [1.5, 3.5]) {
          playChord(band, "electricPiano", bar, { beat, beats: 0.5, low: 52, gain: 0.08 });
        }
        band.drum("kick", bar.start, 0.18);
        if (bar.index % 4 === 3) band.drum("brush", bar.start + 3.5, 0.5);
      });
    },
  },
  synth_drive: {
    bpm: 102,
    meter: 4,
    repeats: 2,
    swing: STRAIGHT,
    warmth: 8500,
    echo: 0.24,
    chords: "Am F C G Am F Dm E7",
    melody: `
      A4:1.5 C5:0.5 E5:2  F5:1.5 E5:0.5 C5:2  G5:1.5 E5:0.5 D5:1 C5:1  D5:3 B4:1
      C5:1.5 B4:0.5 A4:2  A5:1.5 G5:0.5 F5:1 C5:1  F5:1 E5:1 D5:2  E5:2 G#4:2`,
    arrange(band) {
      band.melody("lead", 0.07, { from: 8 });
      band.melody("bells", 0.05, { transpose: 12 });
      band.forEachBar((bar) => {
        playChord(band, "pad", bar, { beat: 0, beats: 4, low: 52, gain: 0.05 });
        const notes = voiceChord(bar.chordAt(0), 64);
        for (let step = 0; step < 16; step += 1) {
          const midi = notes[step % notes.length]! + (step % 8 > 3 ? 12 : 0);
          band.note("pluck", midi, bar.start + step / 4, 0.22, 0.05, step % 2 ? 0.45 : -0.45);
        }
        const root = bassNote(bar.chordAt(0).root);
        for (let beat = 0; beat < 4; beat += 0.5) band.note("synthBass", root + (beat % 2 === 1.5 ? 12 : 0), bar.start + beat, 0.4, 0.24);
        for (const beat of [0, 1, 2, 3]) band.drum("kick", bar.start + beat, 0.44);
        for (const beat of [1, 3]) band.drum("gatedSnare", bar.start + beat, 0.36);
        for (const beat of [0.5, 1.5, 2.5, 3.5]) band.drum("hat", bar.start + beat, 0.5, 0.2);
      });
    },
  },
  snowfall_piano: {
    bpm: 80,
    meter: 3,
    repeats: 1,
    swing: STRAIGHT,
    warmth: 5200,
    echo: 0.34,
    chords: "Gmaj7 Dmaj7 Gmaj7 Dmaj7 Gmaj7 Dmaj7 Gmaj7 Dmaj7 Bm7 Em9 Asus A7 Fmaj7 Cmaj7 Em9 Dmaj7",
    melody: `
      r:3  r:1 F#5:1 A5:1  G5:1 F#5:1 C#5:1  B4:1 C#5:1 D5:1  A4:3  F#4:3  r:3  r:3
      D5:1 F#5:1 A5:1  G5:1 F#5:1 E5:1  D5:2 E5:1  C#5:3  E5:1 G5:1 C5:1  B4:2 G4:1  F#5:2 E5:1  F#4:3`,
    arrange(band) {
      band.melody("piano", 0.26, { pan: 0.12 });
      band.forEachBar((bar) => {
        band.note("piano", bassNote(bar.chordAt(0).root, 38), bar.start, 2.9, 0.2, -0.3);
        playChord(band, "piano", bar, { beat: 1, beats: 1.9, low: 54, gain: 0.09, strum: 0.015 });
      });
    },
  },
  funk_jam: {
    bpm: 104,
    meter: 4,
    repeats: 2,
    swing: { grid: 0.25, amount: 0.12 },
    warmth: 8000,
    echo: 0.1,
    chords: "E9 E9 A13 E9 E9 E9 A13 B7",
    melody: `
      r:0.5 E5:0.25 G5:0.25 A5:0.5 G5:0.5 E5:1 r:1  r:1 D5:0.25 E5:0.75 r:2
      r:0.5 A5:0.5 G5:0.5 E5:0.5 C#5:1 r:1  r:0.5 B4:0.25 D5:0.25 E5:1 r:2
      r:0.5 E5:0.25 G5:0.25 A5:0.5 G5:0.5 E5:1 r:1  r:0.5 G5:0.5 F#5:0.25 E5:0.25 D5:0.5 B4:1 r:1
      r:0.5 C#5:0.5 E5:0.5 G5:0.5 F#5:2  r:0.5 D#5:0.5 F#5:0.5 A5:0.5 B5:1 r:1`,
    arrange(band) {
      band.melody("electricPiano", 0.16);
      band.melody("lead", 0.06, { from: 8, pan: 0.15 });
      band.forEachBar((bar) => {
        const root = bassNote(bar.chordAt(0).root);
        for (const [beat, step, beats] of [[0, 0, 0.6], [0.75, 0, 0.2], [1.5, 12, 0.2], [1.75, 10, 0.4], [2.5, 0, 0.3], [3, 7, 0.3], [3.5, 10, 0.2], [3.75, 12, 0.2]] as const) {
          band.note("synthBass", root + step, bar.start + beat, beats, 0.27);
        }
        for (const beat of [0.5, 1.25, 1.75, 2.75, 3.25]) {
          playChord(band, "pluck", bar, { beat, beats: 0.12, low: 57, gain: 0.06 });
        }
        for (const beat of [0, 0.75, 2.5]) band.drum("kick", bar.start + beat, 0.45);
        for (const beat of [1, 3]) band.drum("snare", bar.start + beat, 0.42);
        for (const beat of [1.75, 2.25]) band.drum("snare", bar.start + beat, 0.08);
        for (let beat = 0; beat < 4; beat += 0.25) band.drum("hat", bar.start + beat, beat % 0.5 ? 0.22 : 0.42, 0.25);
      });
    },
  },
  acoustic_cider: {
    bpm: 98,
    meter: 4,
    repeats: 2,
    swing: { grid: 0.5, amount: 0.06 },
    warmth: 7500,
    echo: 0.15,
    chords: "G D Em C G D C D",
    melody: `
      B4:1 D5:1 G5:2  F#5:1.5 E5:0.5 D5:2  E5:1 G5:1 B5:1 G5:1  E5:3 r:1
      D5:1 G5:1 B5:1.5 A5:0.5  A5:2 F#5:2  G5:1 E5:1 C5:2  D5:3 r:1`,
    arrange(band) {
      band.melody("flute", 0.09, { from: 8, pan: -0.15 });
      band.melody("nylon", 0.2, { pan: 0.2 });
      band.forEachBar((bar) => {
        const chord = bar.chordAt(0);
        const root = bassNote(chord.root, 40);
        const notes = voiceChord(chord, 55);
        [root, notes[1]!, root + 7, notes[2]!, root, notes[0]!, root + 7, notes[2]!].forEach((midi, step) => {
          band.note("nylon", midi, bar.start + step / 2, 1.1, step % 2 ? 0.14 : 0.2, step % 2 ? 0.25 : -0.2);
        });
        for (let beat = 0; beat < 4; beat += 0.5) band.drum("shaker", bar.start + beat, beat % 1 ? 0.45 : 0.24, 0.3);
        if (bar.index > 7) {
          band.drum("kick", bar.start, 0.28);
          for (const beat of [1, 3]) band.drum("brush", bar.start + beat, 0.4);
        }
      });
    },
  },
  retro_arcade: {
    bpm: 148,
    meter: 4,
    repeats: 3,
    swing: STRAIGHT,
    warmth: 9500,
    echo: 0.06,
    chords: "C G Am F C G F G",
    melody: `
      E5:0.5 G5:0.5 C6:1 B5:0.5 G5:0.5 E5:1  D5:0.5 G5:0.5 B5:1 A5:0.5 G5:0.5 D5:1
      C5:0.5 E5:0.5 A5:1 G5:0.5 E5:0.5 C5:1  F5:1 A5:0.5 C6:0.5 A5:1 F5:1
      G5:0.5 E5:0.5 G5:0.5 C6:0.5 E6:1 D6:1  B5:1 D6:0.5 B5:0.5 G5:2
      A5:0.5 C6:0.5 A5:0.5 F5:0.5 G5:1 A5:1  B5:1 G5:1 D5:1 G4:1`,
    arrange(band) {
      band.melody("square", 0.1);
      band.melody("square", 0.07, { from: 8, transpose: -12, pan: -0.3 });
      band.melody("square", 0.1, { from: 16 });
      band.forEachBar((bar) => {
        const notes = voiceChord(bar.chordAt(0), 60);
        for (let step = 0; step < 16; step += 1) {
          band.note("square", notes[step % 3]! + (step % 6 > 2 ? 12 : 0), bar.start + step / 4, 0.18, 0.03, 0.35);
        }
        const root = bassNote(bar.chordAt(0).root, 36);
        for (let beat = 0; beat < 4; beat += 0.5) band.note("upright", root + (beat % 1 ? 12 : 0), bar.start + beat, 0.4, 0.26);
        for (const beat of [0, 2]) band.drum("kick", bar.start + beat, 0.36);
        for (const beat of [1, 3]) band.drum("snare", bar.start + beat, 0.24);
        for (let beat = 0.5; beat < 4; beat += 1) band.drum("hat", bar.start + beat, 0.4);
      });
    },
  },
};

export function renderTrack(id: VinylTrackId): Signal[] {
  const track = TRACKS[id];
  const band = new Band(track, track.bpm * 7919 + track.meter);
  track.arrange(band);
  return band.master();
}
