import type { TuneName } from "./tunes.ts";

export type Drum = "kick" | "snare" | "clap" | "hat" | "open" | "shaker";
export type Lead = "slap" | "round" | "keys" | "clav" | "skank" | "brass" | "flute" | "pulse" | "square";

export interface Part {
  readonly voice: Lead;
  readonly level: number;
  readonly bars: readonly string[];
}

export interface Score {
  readonly swing: number;
  readonly drums: Readonly<Partial<Record<Drum, string>>>;
  readonly parts: readonly Part[];
}

export const SCORES: Readonly<Record<TuneName, Score>> = {
  "Sunny funk": {
    swing: 0.12,
    drums: { kick: "x..x..x...x..x..", snare: "....x..o.o..x..o", hat: "x.xxx.xxx.xxx.x.", open: "..............x." },
    parts: [
      { voice: "slap", level: 0.9, bars: ["D2 . . D3 . . C3 D3 . F2 . F2 G2 . A2 .", "G2 . . G3 . . F3 G3 . B2 . C3 . C#3 D3 .", "D2 . . D3 . . C3 D3 . F2 . F2 G2 . A2 .", "G2 . G2 . B2 . D3 . A2 . A2 . C#3 . E3 ."] },
      { voice: "clav", level: 0.36, bars: [". . F4+A4+C5 . . F4+A4+C5 . . . . F4+A4+C5 . . F4+A4+C5 . .", ". . F4+A4+B4 . . F4+A4+B4 . . . . F4+A4+B4 . . F4+A4+B4 . .", ". . F4+A4+C5 . . F4+A4+C5 . . . . F4+A4+C5 . . F4+A4+C5 . .", ". . F4+G4+B4 . . F4+G4+B4 . . . . G4+A4+C#5 . G4+A4+C#5 . G4+A4+C#5 ."] },
      { voice: "brass", level: 0.4, bars: [". . . . . . . . . . . . . . . .", "D5+A5 - . D5+A5 . . C5+G5 - . . D5+F5 - - - . .", ". . . . . . . . . . . . A4 C5 D5 .", "F5+A5 - . F5+B5 . . D5+G5 - . . E5+A5 - - - - ."] },
    ],
  },
  "Lazy afternoon": {
    swing: 0.3,
    drums: { kick: "x......x..x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.xo", shaker: "o.o.o.o.o.o.o.o." },
    parts: [
      { voice: "round", level: 0.8, bars: ["F2 - - - - . . F2 . . C3 - - - . .", "E2 - - - - . . E2 . . B2 - - - . .", "D2 - - - - . . D2 . . A2 - - - . .", "G2 - - - - . . G2 . . B2 - - - D3 ."] },
      { voice: "keys", level: 0.42, bars: ["A3+C4+E4+G4 - - - - - - . . . A3+C4+E4+G4 - - - - .", "G3+B3+D4+F#4 - - - - - - . . . G3+B3+D4+F#4 - - - - .", "F3+A3+C4+E4 - - - - - - . . . F3+A3+C4+E4 - - - - .", "F3+A3+B3+E4 - - - - - - . . . F3+A3+B3+D4 - - - - ."] },
      { voice: "flute", level: 0.3, bars: [". . . . E5 - - G5 - - E5 - C5 - - -", "D5 - - - - - - - . . B4 - D5 - - -", "C5 - - - - . A4 - C5 - E5 - - - - -", "D5 - - - - - B4 - - - - - . . . ."] },
    ],
  },
  "Island time": {
    swing: 0.08,
    drums: { kick: "........x.......", snare: "........x.....o.", hat: "x.x.x.x.x.x.x.x.", shaker: "o.oxo.oxo.oxo.ox" },
    parts: [
      { voice: "round", level: 1, bars: ["G2 - - . . . B2 - . . D3 - - . B2 .", "C2 - - . . . E2 - . . G2 - - . E2 .", "G2 - - . . . B2 - . . D3 - - . G2 .", "D2 - - . . . F#2 - . . A2 - - . C3 ."] },
      { voice: "skank", level: 0.5, bars: [". . . . G4+B4+D5 . . . . . . . G4+B4+D5 . G4+B4+D5 .", ". . . . G4+C5+E5 . . . . . . . G4+C5+E5 . G4+C5+E5 .", ". . . . G4+B4+D5 . . . . . . . G4+B4+D5 . G4+B4+D5 .", ". . . . F#4+A4+D5 . . . . . . . F#4+A4+D5 . F#4+A4+D5 ."] },
      { voice: "flute", level: 0.36, bars: ["B4 - D5 - . . B4 - G4 - - - . . A4 -", "C5 - - - E5 - D5 - C5 - - - . . . .", "B4 - D5 - . . G5 - F#5 - D5 - - - . .", "A4 - C5 - B4 - A4 - F#4 - - - . . A4 -"] },
    ],
  },
  "Pixel party": {
    swing: 0,
    drums: { kick: "x...x...x...x...", clap: "....x.......x...", hat: "..x...x...x...x." },
    parts: [
      { voice: "square", level: 0.5, bars: ["C3 . C3 C4 . C3 C4 . C3 . C3 C4 . C3 C4 .", "G2 . G2 G3 . G2 G3 . G2 . G2 G3 . G2 G3 .", "A2 . A2 A3 . A2 A3 . A2 . A2 A3 . A2 A3 .", "F2 . F2 F3 . F2 F3 . G2 . G2 G3 . G2 B2 .", "C3 . C3 C4 . C3 C4 . C3 . C3 C4 . C3 C4 .", "G2 . G2 G3 . G2 G3 . G2 . G2 G3 . G2 G3 .", "A2 . A2 A3 . A2 A3 . A2 . A2 A3 . A2 A3 .", "F2 . F2 F3 . F2 F3 . G2 G2 G2 G3 A2 A2 B2 B2"] },
      { voice: "pulse", level: 0.34, bars: ["E5 - G5 . C6 - G5 . E5 . G5 . C6 - - .", "D5 - G5 . B5 - G5 . D5 . G5 . B5 - - .", "C5 - E5 . A5 - E5 . C5 . E5 . A5 - G5 .", "F5 - A5 . C6 - A5 . B5 - - . D6 - - .", "E6 - - . D6 . C6 . G5 - - - . . G5 .", "D6 - - . C6 . B5 . G5 - - - . . B5 .", "C6 - - . B5 . A5 . E5 - A5 - C6 - E6 -", "F6 - E6 . D6 . C6 . B5 . D6 . G6 - - -"] },
      { voice: "clav", level: 0.16, bars: Array.from({ length: 2 }, () => ["C4 E4 G4 E4 C4 E4 G4 E4 C4 E4 G4 E4 C4 E4 G4 E4", "B3 D4 G4 D4 B3 D4 G4 D4 B3 D4 G4 D4 B3 D4 G4 D4", "C4 E4 A4 E4 C4 E4 A4 E4 C4 E4 A4 E4 C4 E4 A4 E4", "C4 F4 A4 F4 C4 F4 A4 F4 B3 D4 G4 D4 B3 D4 G4 D4"]).flat() },
    ],
  },
  "Cellar disco": {
    swing: 0.06,
    drums: { kick: "x...x...x...x...", clap: "....x.......x...", hat: "x.o.x.o.x.o.x.oo", open: "..x...x...x...x." },
    parts: [
      { voice: "slap", level: 0.95, bars: ["A2 . A3 . A2 . A3 A2 . A3 A2 . G2 G3 . G#2", "A2 . A3 . A2 . A3 A2 . A3 A2 . C3 . B2 .", "F2 . F3 . F2 . F3 F2 . F3 F2 . E2 E3 . F2", "G2 . G3 . G2 . G3 G2 . G3 G2 . G#2 . G#3 .", "A2 . A3 . A2 . A3 A2 . A3 A2 . G2 G3 . G#2", "A2 . A3 . A2 . A3 A2 . A3 A2 . C3 . D3 .", "F2 . F3 . F2 . F3 F2 . G2 . G3 G2 . G3 .", "E2 . E3 . E2 . E3 E2 . E3 . E3 G#2 . B2 ."] },
      { voice: "clav", level: 0.3, bars: Array.from({ length: 2 }, () => [". . C5+E5+A5 . . C5+E5+A5 . . . . C5+E5+A5 . . C5+E5+A5 . .", ". . C5+E5+G5 . . C5+E5+G5 . . . . C5+E5+A5 . C5+E5+A5 . . .", ". . C5+F5+A5 . . C5+F5+A5 . . . . C5+F5+A5 . . C5+F5+A5 . .", ". . B4+D5+G5 . . B4+D5+G5 . . . . B4+E5+G#5 . B4+E5+G#5 . . ."]).flat() },
      { voice: "brass", level: 0.32, bars: [". . . . . . . . . . . . . . . .", ". . . . . . . . . . E5 G5 A5 - . .", "C6 - - A5 - . . . . . . . . . . .", ". . . . . . B5 . D6 . B5 . G#5 - - .", ". . . . . . . . . . . . . . . .", ". . . . . . . . . . E5 G5 A5 - C6 .", "A5 - - F5 - . . . B5 - - G5 - . . .", "E5 . E5 . G#5 . B5 . E6 - - - . . . ."] },
      { voice: "keys", level: 0.24, bars: Array.from({ length: 2 }, () => ["A3+C4+E4 - - - - - - - - - - - - - - -", "A3+C4+G4 - - - - - - - - - - - - - - -", "F3+A3+C4 - - - - - - - - - - - - - - -", "G3+B3+D4 - - - - - - - E3+G#3+B3 - - - - - - -"]).flat() },
    ],
  },
  "Boiler house": {
    swing: 0,
    drums: { kick: "x...x...x...x..o", clap: "....x.......x...", hat: "..x...x...x...x.", shaker: "o.oxo.oxo.oxo.ox" },
    parts: [
      { voice: "round", level: 1.05, bars: Array.from({ length: 2 }, () => [". . D2 D2 . . D2 . . D2 . D2 . . F2 .", ". . D2 D2 . . D2 . . D2 . D2 . . C2 .", ". . A#2 A#2 . . A#2 . . A#2 . A#2 . . A2 .", ". . C3 C3 . . C3 . . C3 . C3 . . E2 ."]).flat() },
      { voice: "skank", level: 0.42, bars: Array.from({ length: 2 }, () => ["D4+F4+A4 . . D4+F4+A4 . . D4+F4+A4 . . . . . . . . .", "D4+F4+C5 . . D4+F4+C5 . . D4+F4+C5 . . . . . D4+F4+A4 . . .", "D4+F4+A#4 . . D4+F4+A#4 . . D4+F4+A#4 . . . . . . . . .", "E4+G4+C5 . . E4+G4+C5 . . E4+G4+C5 . . E4+G4+C5 . . E4+G4+C5 . . ."]).flat() },
      { voice: "pulse", level: 0.2, bars: [...Array.from({ length: 4 }, () => ". . . . . . . . . . . . . . . ."), "A4 . D5 . F5 . A5 . F5 . D5 . A4 . F5 .", "C5 . D5 . F5 . C6 . A5 . F5 . D5 . C5 .", "A#4 . D5 . F5 . A#5 . F5 . D5 . A#4 . F5 .", "C5 . E5 . G5 . C6 . G5 . E5 . C5 . E5 ."] },
    ],
  },
};
