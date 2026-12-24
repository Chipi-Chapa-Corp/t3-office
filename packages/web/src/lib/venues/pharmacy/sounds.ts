import type { Ring } from "../venue.ts";

type Tone = readonly [start: number, pitch: number, glideTo: number, level: number, ring: number];

function sing(tones: readonly Tone[], shape: OscillatorType = "sine"): Ring {
  return (ctx, volume) => {
    const out = ctx.createGain();
    out.gain.value = volume;
    for (const [start, pitch, glideTo, level, ring] of tones) {
      const from = ctx.currentTime + start;
      const [tone, envelope] = [ctx.createOscillator(), ctx.createGain()];
      tone.type = shape;
      tone.frequency.setValueAtTime(pitch, from);
      tone.frequency.exponentialRampToValueAtTime(glideTo, from + ring);
      envelope.gain.setValueAtTime(0, from);
      envelope.gain.linearRampToValueAtTime(level, from + 0.006);
      envelope.gain.exponentialRampToValueAtTime(0.0001, from + ring);
      tone.connect(envelope).connect(out);
      tone.start(from);
      tone.stop(from + ring);
    }
    return out;
  };
}

const ROUNDS = 4;

export const pourPowder = sing([[0.32, 2600, 2100, 0.05, 0.05], [0.4, 3100, 2300, 0.04, 0.05], [0.47, 2400, 1900, 0.05, 0.05], [0.56, 2900, 2000, 0.03, 0.06], [0.95, 1320, 1290, 0.12, 0.16]], "triangle");
export const grindStone = sing(Array.from({ length: ROUNDS * 2 }, (_, i): Tone => [i * 0.1, i % 2 ? 190 : 240, i % 2 ? 240 : 170, 0.07, 0.1]), "sawtooth");
export const bubbleUp = sing(Array.from({ length: 14 }, (_, i): Tone => [i * 0.25 + (i % 3) * 0.04, 260 + ((i * 7) % 5) * 60, 620 + ((i * 3) % 4) * 90, 0.06, 0.09]));
export const gulp = sing([[0, 320, 130, 0.22, 0.12], [0.2, 300, 120, 0.2, 0.12], [0.42, 280, 110, 0.18, 0.14], [0.8, 880, 885, 0.08, 0.5], [0.9, 1320, 1325, 0.06, 0.6]]);
export const fallAsleep = sing(Array.from({ length: 12 }, (_, i): Tone => [i * 0.09, 1568 / 1.122 ** i, 1568 / 1.122 ** (i + 1), 0.09, 0.5]));
export const hiccup = sing([[0, 420, 980, 0.12, 0.09], [0.1, 700, 500, 0.05, 0.05]]);
export const chirp = sing([0, 0.07, 0.14, 0.34, 0.41, 0.48].map((start): Tone => [start, 4200, 4350, 0.035, 0.045]));
export const firstEver = sing([[0, 784, 784, 0.1, 0.4], [0.12, 988, 988, 0.1, 0.4], [0.24, 1175, 1175, 0.1, 0.5], [0.4, 1568, 1568, 0.12, 0.9]]);
