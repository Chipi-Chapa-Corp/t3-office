import {
  type Random,
  type Signal,
  addMode,
  addNoise,
  between,
  createBiquad,
  createRandom,
  levelTo,
  silence,
  SAMPLE_RATE,
} from "./dsp.ts";
import { type Chord, type Song, getSongBars, parseChord, parseMelody } from "./score.ts";

interface Voice {
  readonly partials: readonly (readonly [ratio: number, gain: number, decay: number])[];
  readonly attack: number;
  readonly release: number;
  readonly isSustained?: boolean;
  readonly vibrato?: number;
}

const harmonics = (count: number, slope: number, decay: number, fall: number): Voice["partials"] =>
  Array.from({ length: count }, (_, index) => [index + 1, (index + 1) ** -slope, decay * (index + 1) ** -fall] as const);

export const VOICES = {
  electricPiano: {
    partials: [[1, 1, 1.2], [2, 0.2, 0.7], [3, 0.05, 0.4], [7.02, 0.06, 0.08], [14, 0.016, 0.03]],
    attack: 0.004,
    release: 0.12,
  },
  piano: {
    partials: [[1, 1, 1.5], [2.001, 0.42, 1], [3.004, 0.2, 0.7], [4.01, 0.11, 0.5], [5.02, 0.05, 0.35], [6.03, 0.025, 0.25]],
    attack: 0.003,
    release: 0.25,
  },
  bells: { partials: [[1, 1, 0.9], [2, 0.07, 0.6], [3.98, 0.22, 0.24], [10.2, 0.03, 0.06]], attack: 0.002, release: 0.5 },
  nylon: { partials: harmonics(7, 1.35, 0.75, 0.8), attack: 0.002, release: 0.09 },
  upright: { partials: [[1, 1, 0.8], [2, 0.42, 0.45], [3, 0.16, 0.25], [4, 0.06, 0.15]], attack: 0.006, release: 0.06 },
  pad: { partials: harmonics(6, 1.7, 1, 0), attack: 0.35, release: 0.5, isSustained: true },
  flute: { partials: [[1, 1, 1], [2, 0.14, 1], [3, 0.05, 1]], attack: 0.05, release: 0.09, isSustained: true, vibrato: 0.0045 },
  lead: { partials: harmonics(8, 1.25, 1, 0), attack: 0.03, release: 0.12, isSustained: true, vibrato: 0.004 },
  square: {
    partials: [[1, 1, 1], [3, 0.3, 1], [5, 0.14, 1], [7, 0.07, 1], [9, 0.04, 1]],
    attack: 0.003,
    release: 0.02,
    isSustained: true,
  },
  pluck: { partials: harmonics(8, 1.1, 0.22, 0.6), attack: 0.002, release: 0.05 },
  synthBass: { partials: harmonics(9, 1.1, 0.4, 0.7), attack: 0.004, release: 0.03 },
} as const satisfies Record<string, Voice>;

export type VoiceName = keyof typeof VOICES;

const DRUMS = {
  kick(out, random) {
    addMode(out, { hz: 47, fromHz: 135, glide: 0.022, gain: 0.9, decay: 0.1, attack: 0.002 });
    addNoise(out, random, { low: 400, high: 2400, gain: 0.06, decay: 0.004 });
  },
  snare(out, random) {
    addMode(out, { hz: 188, fromHz: 240, gain: 0.35, decay: 0.045 });
    addNoise(out, random, { low: 900, high: 6500, gain: 0.26, decay: 0.065 });
  },
  gatedSnare(out, random) {
    addMode(out, { hz: 176, fromHz: 230, gain: 0.4, decay: 0.06 });
    addNoise(out, random, { low: 500, high: 7000, gain: 0.26, decay: 0.025, hold: 0.15 });
  },
  hat(out, random) {
    addNoise(out, random, { low: 6500, high: 13500, gain: 0.14, decay: 0.018 });
  },
  ride(out, random) {
    addNoise(out, random, { low: 5000, high: 12000, gain: 0.07, decay: 0.13 });
    addMode(out, { hz: 3150, gain: 0.025, decay: 0.09 });
  },
  brush(out, random) {
    addNoise(out, random, { low: 1500, high: 6500, gain: 0.13, decay: 0.06, attack: 0.018 });
  },
  shaker(out, random) {
    addNoise(out, random, { low: 4500, high: 11000, gain: 0.1, decay: 0.022, attack: 0.014 });
  },
  rim(out, random) {
    addMode(out, { hz: 1720, gain: 0.22, decay: 0.008 });
    addMode(out, { hz: 486, gain: 0.2, decay: 0.014 });
    addNoise(out, random, { low: 1500, high: 5000, gain: 0.08, decay: 0.002 });
  },
  sleigh(out, random) {
    for (let bell = 0; bell < 8; bell += 1) {
      addMode(out, { hz: between(random, 4300, 8200), gain: 0.045, decay: 0.05, at: random() * 0.03 });
    }
  },
} as const satisfies Record<string, (out: Signal, random: Random) => void>;

export type DrumName = keyof typeof DRUMS;

const ECHO_COMBS = [0.0297, 0.0371, 0.0411, 0.0437] as const;
const ECHO_PASSES = [0.005, 0.0017] as const;

function addEcho(dry: Signal, stretch: number, amount: number): void {
  const length = dry.length;
  const wet = new Float32Array(length);
  for (const seconds of ECHO_COMBS) {
    const line = new Float32Array(Math.round(seconds * stretch * SAMPLE_RATE));
    let position = 0;
    let damped = 0;
    for (let i = -Math.min(length, SAMPLE_RATE * 2); i < length; i += 1) {
      const delayed = line[position]!;
      damped += 0.45 * (delayed - damped);
      line[position] = dry[i < 0 ? i + length : i]! + damped * 0.8;
      position = (position + 1) % line.length;
      if (i >= 0) wet[i]! += delayed * 0.25;
    }
  }
  for (const seconds of ECHO_PASSES) {
    const line = new Float32Array(Math.round(seconds * stretch * SAMPLE_RATE));
    let position = 0;
    for (let i = 0; i < length; i += 1) {
      const delayed = line[position]!;
      const input = wet[i]! + delayed * 0.6;
      line[position] = input;
      wet[i] = delayed - input * 0.6;
      position = (position + 1) % line.length;
    }
  }
  for (let i = 0; i < length; i += 1) dry[i]! += wet[i]! * amount;
}

export class Band {
  readonly left: Signal;
  readonly right: Signal;
  readonly random: Random;
  readonly #song: Song;
  readonly #secondsPerBeat: number;
  readonly #drums = new Map<DrumName, Signal>();

  constructor(song: Song, seed: number) {
    this.#song = song;
    this.#secondsPerBeat = 60 / song.bpm;
    this.random = createRandom(seed);
    this.left = silence(getSongBars(song) * song.meter * this.#secondsPerBeat);
    this.right = new Float32Array(this.left.length);
  }

  #startOf(beat: number): number {
    const { grid, amount } = this.#song.swing;
    const step = Math.floor(beat / (grid * 2)) * grid * 2;
    const share = (beat - step) / (grid * 2);
    const swung = share < 0.5 ? share * (1 + amount) : (1 + amount) / 2 + (share - 0.5) * (1 - amount);
    const loose = between(this.random, 0, 0.007);
    return Math.round(((step + swung * grid * 2) * this.#secondsPerBeat + loose) * SAMPLE_RATE);
  }

  drum(name: DrumName, beat: number, gain = 1, pan = 0): void {
    let hit = this.#drums.get(name);
    if (!hit) {
      hit = silence(0.6);
      DRUMS[name](hit, this.random);
      this.#drums.set(name, hit);
    }
    const start = this.#startOf(beat);
    const loudness = gain * between(this.random, 0.82, 1.08);
    const length = this.left.length;
    for (let i = 0; i < hit.length; i += 1) {
      const target = (start + i) % length;
      this.left[target]! += hit[i]! * loudness * (1 - Math.max(0, pan));
      this.right[target]! += hit[i]! * loudness * (1 + Math.min(0, pan));
    }
  }

  note(name: VoiceName, midi: number, beat: number, beats: number, gain: number, pan = 0): void {
    const voice: Voice = VOICES[name];
    const start = this.#startOf(beat);
    const held = beats * this.#secondsPerBeat * SAMPLE_RATE;
    const rise = voice.attack * SAMPLE_RATE;
    const releasing = Math.exp(-1 / (voice.release * SAMPLE_RATE));
    const hz = 440 * 2 ** ((midi - 69) / 12);
    const loudness = gain * between(this.random, 0.88, 1.06);
    const leftGain = Math.sqrt((1 - pan) / 2);
    const rightGain = Math.sqrt((1 + pan) / 2);
    const total = this.left.length;
    for (const [ratio, partialGain, decay] of voice.partials) {
      const partialHz = hz * ratio;
      if (partialHz > SAMPLE_RATE * 0.42) continue;
      const turn = (2 * Math.PI * partialHz) / SAMPLE_RATE;
      const fade = voice.isSustained ? 1 : Math.exp(-1 / (decay * (220 / hz) ** 0.35 * SAMPLE_RATE));
      const vibrato = voice.vibrato ?? 0;
      let turnSin = Math.sin(turn);
      let turnCos = Math.cos(turn);
      let sin = 0;
      let cos = 1;
      let level = partialGain * loudness;
      for (let i = 0; level > 0.00004; i += 1) {
        if (vibrato > 0 && i % 64 === 0) {
          const wobble = turn * (1 + vibrato * Math.min(1, i / 9000) * Math.sin((i / SAMPLE_RATE) * 2 * Math.PI * 5.1));
          turnSin = Math.sin(wobble);
          turnCos = Math.cos(wobble);
        }
        const sample = sin * level * (i < rise ? i / rise : 1);
        const target = (start + i) % total;
        this.left[target]! += sample * leftGain;
        this.right[target]! += sample * rightGain;
        level *= i > held ? releasing : fade;
        const nextSin = sin * turnCos + cos * turnSin;
        cos = cos * turnCos - sin * turnSin;
        sin = nextSin;
      }
    }
  }

  melody(voice: VoiceName, gain: number, { from = 0, transpose = 0, pan = 0 } = {}): void {
    let beat = from * this.#song.meter;
    for (const { midi, beats } of parseMelody(this.#song.melody)) {
      if (midi !== null) this.note(voice, midi + transpose, beat, beats * 0.96, gain, pan);
      beat += beats;
    }
  }

  master(): Signal[] {
    const { warmth, echo } = this.#song;
    const channels = [this.left, this.right];
    channels.forEach((channel, side) => {
      addEcho(channel, side === 0 ? 1 : 1.07, echo);
      const lowpass = createBiquad("lowpass", warmth);
      const highpass = createBiquad("highpass", 34);
      for (let i = -SAMPLE_RATE / 2; i < 0; i += 1) lowpass.process(highpass.process(channel[i + channel.length]!));
      for (let i = 0; i < channel.length; i += 1) channel[i] = lowpass.process(highpass.process(channel[i]!));
    });
    levelTo(channels, -15, 3);
    for (const channel of channels) {
      for (let i = 0; i < channel.length; i += 1) channel[i] = Math.tanh(channel[i]! * 1.1);
      const seconds = channel.length / SAMPLE_RATE;
      for (let tick = 0; tick < seconds * 4; tick += 1) {
        const gain = 0.004 / (0.08 + this.random());
        addNoise(channel, this.random, { low: 900, high: 6000, gain, decay: 0.0009, at: this.random() * (seconds - 0.05) });
      }
    }
    levelTo(channels, -24, 3);
    return channels;
  }

  forEachBar(play: (bar: Bar) => void): void {
    const { chords, meter } = this.#song;
    const symbols = chords.trim().split(/\s+/);
    for (let index = 0; index < getSongBars(this.#song); index += 1) {
      const halves = symbols[index % symbols.length]!.split("|").map(parseChord);
      const next = parseChord(symbols[(index + 1) % symbols.length]!.split("|")[0]!);
      play({ index, start: index * meter, halves, next, chordAt: (beat) => halves[halves.length > 1 && beat >= meter / 2 ? 1 : 0]! });
    }
  }
}

export interface Bar {
  readonly index: number;
  readonly start: number;
  readonly halves: readonly Chord[];
  readonly next: Chord;
  chordAt(beat: number): Chord;
}

export function voiceChord(chord: Chord, low: number): number[] {
  return chord.intervals
    .map((interval) => low + ((((chord.root + interval - low) % 12) + 12) % 12))
    .sort((a, b) => a - b);
}

export function bassNote(pitchClass: number, low = 28): number {
  return low + ((((pitchClass - low) % 12) + 12) % 12);
}
