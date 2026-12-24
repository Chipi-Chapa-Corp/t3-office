import { hzOf, SAMPLE_RATE, type Signal } from "../guitar/phrase.ts";
import { seeded } from "../world/random.ts";
import { type Drum, type Lead, type Part, SCORES } from "./scores.ts";
import { secondsOf, STEPS_PER_BAR, TUNES, type TuneName } from "./tunes.ts";

const TAU = Math.PI * 2;
const SEMITONES: Readonly<Record<string, number>> = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
const POWER = 0.17;
const RELEASE = 0.03;
const SOFT_HIT = 0.35;

interface Note {
  readonly from: number;
  readonly steps: number;
  readonly pitches: readonly number[];
}

interface Timbre {
  readonly attack: number;
  readonly decay: number;
  readonly sustain: number;
  readonly wave: (phase: number, age: number) => number;
}

const partials = (phase: number, shares: readonly number[]) => shares.reduce((sum, share, i) => sum + share * Math.sin(phase * (i + 1)), 0);
const fading = (age: number, seconds: number) => Math.exp(-age / seconds);
const brightening = (count: number, age: number, seconds: number, least: number) => Array.from({ length: count }, (_, i) => (1 / (i + 1)) * Math.exp(-i * (least + age / seconds)));

const TIMBRES: Readonly<Record<Lead, Timbre>> = {
  slap: { attack: 0.003, decay: 0.32, sustain: 0.15, wave: (phase, age) => partials(phase, brightening(9, age, 0.22, 0.16)) },
  round: { attack: 0.008, decay: 0.9, sustain: 0.35, wave: (phase) => partials(phase, [1, 0.28, 0.08]) },
  keys: { attack: 0.004, decay: 1.3, sustain: 0.12, wave: (phase, age) => Math.sin(phase + 1.1 * fading(age, 0.35) * Math.sin(phase)) + 0.12 * fading(age, 0.05) * Math.sin(phase * 7) },
  clav: { attack: 0.002, decay: 0.11, sustain: 0, wave: (phase, age) => partials(phase, [0.7, 0.55, 0.5, 0.3, 0.25, 0.12].map((share, i) => share * fading(age, 0.2 / (i + 1)))) },
  skank: { attack: 0.004, decay: 0.09, sustain: 0, wave: (phase) => partials(phase, [1, 0.5, 0.3, 0.12, 0.06]) },
  brass: { attack: 0.028, decay: 0.5, sustain: 0.7, wave: (phase, age) => partials(phase + 0.012 * Math.sin(age * 34), brightening(8, 0.02 / (age + 0.02), 1.4, 0.1)) },
  flute: { attack: 0.05, decay: 2, sustain: 0.75, wave: (phase, age) => partials(phase + 0.09 * Math.min(1, age * 3) * Math.sin(age * 32), [1, 0.16, 0.07]) },
  pulse: { attack: 0.003, decay: 0.5, sustain: 0.45, wave: (phase, age) => partials(phase + 0.05 * Math.min(1, age * 4) * Math.sin(age * 38), [1, 0.62, 0.3, 0, 0.18, 0.2, 0.13]) * 0.8 },
  square: { attack: 0.002, decay: 0.2, sustain: 0.3, wave: (phase) => partials(phase, [1, 0, 0.33, 0, 0.2, 0, 0.14]) },
};

const DRUMS: Readonly<Record<Drum, { readonly seconds: number; readonly strike: (age: number, hiss: number, dull: number) => number }>> = {
  kick: { seconds: 0.34, strike: (age, _hiss, dull) => 1.25 * Math.sin(TAU * (46 * age + 5.4 * (1 - Math.exp(-age / 0.028)))) * fading(age, 0.11) + dull * 0.3 * fading(age, 0.004) },
  snare: { seconds: 0.24, strike: (age, hiss, dull) => (0.5 * hiss + 0.6 * dull) * fading(age, 0.055) + 0.45 * Math.sin(TAU * 196 * age) * fading(age, 0.045) },
  clap: { seconds: 0.24, strike: (age, hiss, dull) => 0.8 * (hiss * 0.6 + dull) * (age < 0.028 ? 1 - (age % 0.0095) / 0.0095 : fading(age - 0.028, 0.05)) },
  hat: { seconds: 0.07, strike: (age, hiss) => 0.3 * hiss * fading(age, 0.014) },
  open: { seconds: 0.32, strike: (age, hiss) => 0.26 * hiss * fading(age, 0.085) },
  shaker: { seconds: 0.09, strike: (age, hiss) => 0.17 * hiss * Math.sin(Math.min(1, age / 0.045) * Math.PI * 0.5) * fading(age, 0.03) },
};

function pitchOf(name: string): number {
  return SEMITONES[name.slice(0, -1)]! + 12 * (Number(name.at(-1)) + 1);
}

export function notesOf({ bars }: Part): Note[] {
  const steps = bars.flatMap((bar) => bar.split(" "));
  return steps.flatMap((step, from) => {
    if (step === "." || step === "-") return [];
    const rest = steps.slice(from + 1).findIndex((next) => next !== "-");
    return [{ from, steps: 1 + (rest === -1 ? steps.length - from - 1 : rest), pitches: step.split("+").map(pitchOf) }];
  });
}

function loudness(age: number, seconds: number, { attack, decay, sustain }: Timbre): number {
  const body = Math.min(1, age / attack) * (sustain + (1 - sustain) * fading(age, decay));
  return age < seconds ? body : body * Math.max(0, 1 - (age - seconds) / RELEASE);
}

export function renderLoop(name: TuneName): Signal {
  const tune = TUNES[name];
  const { swing, drums, parts } = SCORES[name];
  const seconds = secondsOf(tune);
  const loop: Signal = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  const step = seconds / (tune.bars * STEPS_PER_BAR);
  const random = seeded(1999);
  const startOf = (at: number) => Math.round((at + (at % 2) * swing) * step * SAMPLE_RATE);
  const add = (start: number, length: number, sampleAt: (age: number) => number) => {
    for (let i = 0; i < length; i += 1) loop[(start + i) % loop.length]! += sampleAt(i / SAMPLE_RATE);
  };

  for (const { voice, level, bars } of parts) {
    const timbre = TIMBRES[voice];
    for (const { from, steps, pitches } of notesOf({ voice, level, bars })) {
      const held = steps * step * 0.94;
      for (const pitch of pitches) {
        const turning = TAU * hzOf(pitch);
        add(startOf(from), Math.round((held + RELEASE) * SAMPLE_RATE), (age) => (level / Math.sqrt(pitches.length)) * 0.5 * loudness(age, held, timbre) * timbre.wave(turning * age, age));
      }
    }
  }
  for (const [drum, pattern] of Object.entries(drums) as [Drum, string][]) {
    const { seconds: rings, strike } = DRUMS[drum];
    for (let at = 0; at < tune.bars * STEPS_PER_BAR; at += 1) {
      const hit = pattern[at % STEPS_PER_BAR]!;
      if (hit === ".") continue;
      let [last, dull] = [0, 0];
      add(startOf(at), Math.round(rings * SAMPLE_RATE), (age) => {
        const noise = random() * 2 - 1;
        const hiss = noise - last;
        last = noise;
        dull += (noise - dull) * 0.3;
        return (hit === "o" ? SOFT_HIT : 1) * 0.62 * strike(age, hiss, dull);
      });
    }
  }
  const power = Math.sqrt(loop.reduce((sum, value) => sum + value * value, 0) / loop.length);
  return loop.map((value) => Math.tanh((value * POWER) / power));
}
