import {
  type Random,
  type Signal,
  type Strike,
  SAMPLE_RATE,
  addMode,
  addNoise,
  addStrike,
  between,
  createBiquad,
  createRandom,
  levelTo,
  silence,
} from "./dsp.ts";
import { type Score, type Timeline, TICKS_PER_BEAT, getTimeline, mixInto, readNotes } from "./record.ts";

export interface Harmony {
  readonly bass: number;
  readonly chord: readonly number[];
}

interface TensionLayer {
  readonly from: number;
  readonly to: number;
  readonly level: number;
  readonly bars?: number;
  readonly render: (out: Signal, score: Score, timeline: Timeline, random: Random) => void;
}

const CALM_ROOMS = 4;
const TENSE_ROOMS = 7;
const HARMONY_BEATS = 2;
const LOWEST_BASS = 28;

export function getTension(rooms: number): number {
  return 1 - Math.exp(-Math.max(0, rooms - CALM_ROOMS) / TENSE_ROOMS);
}

export function readHarmony(score: Score): Harmony[] {
  const span = HARMONY_BEATS * TICKS_PER_BEAT;
  const steps = (score.bars * score.beatsPerBar * TICKS_PER_BEAT) / span;
  const heard = Array.from({ length: steps }, () => ({ low: new Float32Array(12), all: new Float32Array(12) }));
  for (const { notes } of score.parts) {
    for (const { tick, midi, ticks, gain } of readNotes(notes)) {
      for (let step = Math.floor(tick / span); step < Math.min(steps, (tick + ticks) / span); step += 1) {
        const { low, all } = heard[step]!;
        const weight = gain * Math.sqrt(Math.min(tick + ticks, (step + 1) * span) - Math.max(tick, step * span));
        all[midi % 12]! += weight;
        if (midi < 52) low[midi % 12]! += weight;
      }
    }
  }
  return heard.map(({ low, all }) => {
    const tone = (root: number, interval: number) => all[(root + interval) % 12]!;
    const total = all.reduce((sum, weight) => sum + weight, 0);
    const lowTotal = low.reduce((sum, weight) => sum + weight, total * 0.05);
    let chosen = { fit: -1, bass: 0, third: 4 };
    for (let bass = 0; bass < 12; bass += 1) {
      const third = tone(bass, 3) > tone(bass, 4) ? 3 : 4;
      const triad = tone(bass, 0) + 0.8 * tone(bass, 7) + 0.7 * tone(bass, third);
      const fit = triad / total + (0.5 * low[bass]!) / lowTotal;
      if (fit > chosen.fit) chosen = { fit, bass, third };
    }
    return { bass: chosen.bass, chord: [chosen.third, 7, 0].map((interval) => (chosen.bass + interval) % 12) };
  });
}

const toHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
const raiseTo = (pitchClass: number, low: number): number => low + ((pitchClass - low + 120) % 12);

function playSaw(
  out: Signal,
  { start, seconds, hz, gain, bright, bite, growl }: {
    readonly start: number;
    readonly seconds: number;
    readonly hz: number;
    readonly gain: number;
    readonly bright: number;
    readonly bite: number;
    readonly growl: number;
  },
): void {
  const length = Math.round(seconds * SAMPLE_RATE);
  let phase = 0;
  let twin = 0.37;
  let first = 0;
  let second = 0;
  for (let i = 0; i < length; i += 1) {
    const time = i / SAMPLE_RATE;
    phase = (phase + hz / SAMPLE_RATE) % 1;
    twin = (twin + (hz * 1.007) / SAMPLE_RATE) % 1;
    const open = Math.min(0.9, (2 * Math.PI * (bright * Math.exp(-time / bite) + hz * 2)) / SAMPLE_RATE);
    first += open * (phase + twin - 1 - first);
    second += open * (first - second);
    const envelope = Math.min(1, time / 0.003) * Math.min(1, (seconds - time) / 0.012);
    out[(start + i) % out.length]! += gain * envelope * Math.tanh(second * growl);
  }
}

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

function repeatStrike(
  out: Signal,
  random: Random,
  strike: Strike,
  beats: readonly number[],
  { barFrames, tickFrames }: Timeline,
  gain: number,
): void {
  const sound = silence(0.7);
  addStrike(sound, random, strike);
  for (let bar = 0; bar < out.length; bar += barFrames) {
    for (const beat of beats) mixInto(out, sound, Math.round(bar + beat * TICKS_PER_BEAT * tickFrames), gain);
  }
}

function distort(out: Signal, drive: number): void {
  for (let i = 0; i < out.length; i += 1) out[i] = Math.tanh(out[i]! * drive);
}

export const TENSION_LAYERS = {
  pulse: {
    from: 0.02,
    to: 0.4,
    level: -30,
    bars: 2,
    render(out, { beatsPerBar }, timeline, random) {
      const sixteenths = beatsPerBar * 4;
      for (let step = 0; step < sixteenths * 2; step += 1) {
        const accent = step % 4 === 2 ? 1 : step % 2 === 0 ? 0.5 : 0.28;
        const tick = silence(0.09);
        addNoise(tick, random, { low: 5200, high: 12500, gain: 0.2 * accent * between(random, 0.8, 1.1), decay: step % 8 === 6 ? 0.04 : 0.012 });
        addMode(tick, { hz: 2870, gain: 0.03 * accent, decay: 0.006 });
        mixInto(out, tick, Math.round((step * TICKS_PER_BEAT * timeline.tickFrames) / 4), 1);
      }
      repeatStrike(out, random, HEARTBEAT, [0, 0.5], timeline, 0.7);
    },
  },
  drive: {
    from: 0.15,
    to: 0.65,
    level: -25,
    render(out, score, { tickFrames }, random) {
      const eighth = TICKS_PER_BEAT / 2;
      readHarmony(score).forEach(({ bass }, step) => {
        const midi = raiseTo(bass, LOWEST_BASS);
        for (let hit = 0; hit < HARMONY_BEATS * 2; hit += 1) {
          const start = Math.round((step * HARMONY_BEATS * TICKS_PER_BEAT + hit * eighth) * tickFrames);
          const isPush = hit === HARMONY_BEATS * 2 - 1 && step % 2 === 1;
          playSaw(out, {
            start,
            seconds: (eighth * tickFrames * 0.82) / SAMPLE_RATE,
            hz: toHz(midi + (isPush ? 12 : 0)),
            gain: hit % 2 === 0 ? 0.5 : 0.36,
            bright: between(random, 1100, 2100),
            bite: 0.06,
            growl: 3.4,
          });
        }
      });
    },
  },
  dread: {
    from: 0.35,
    to: 0.9,
    level: -29,
    render(out, score, { tickFrames }, random) {
      const harmony = readHarmony(score);
      const span = HARMONY_BEATS * TICKS_PER_BEAT * tickFrames;
      const phrase = 8;
      harmony.forEach(({ bass, chord }, step) => {
        const swell = 0.35 + 0.65 * ((step % phrase) / (phrase - 1)) ** 1.5;
        const isEdge = step % phrase >= phrase - 2;
        const voices = [bass, ...chord.slice(0, 2), ...(isEdge ? [bass + 1, bass + 6] : [])];
        voices.forEach((pitchClass, voice) => {
          const midi = raiseTo(pitchClass, voice === 0 ? 40 : 57 + voice * 4);
          for (let bow = 0; bow < HARMONY_BEATS * 4; bow += 1) {
            playSaw(out, {
              start: Math.round(step * span + (bow * span) / HARMONY_BEATS / 4),
              seconds: (span / HARMONY_BEATS / 4 / SAMPLE_RATE) * 1.02,
              hz: toHz(midi) * between(random, 0.997, 1.003),
              gain: swell * (bow % 2 ? 0.1 : 0.15),
              bright: 900 + 1500 * swell,
              bite: 0.5,
              growl: 1.6,
            });
          }
        });
      });
    },
  },
  machine: {
    from: 0.45,
    to: 0.95,
    level: -23,
    bars: 2,
    render(out, { beatsPerBar }, timeline, random) {
      const beats = Array.from({ length: beatsPerBar }, (_, beat) => beat);
      repeatStrike(out, random, PISTON, beats, timeline, 0.8);
      repeatStrike(out, random, GIRDER, beats.filter((beat) => beat % 2 === 1), timeline, 0.55);
      repeatStrike(out, random, GIRDER, [beatsPerBar - 0.25], timeline, 0.22);
      for (const beat of beats) {
        const steam = silence(0.3);
        addNoise(steam, random, { low: 2600, high: 11000, gain: 0.1, decay: 0.045, attack: 0.03 });
        mixInto(out, steam, Math.round((beat + 0.5) * TICKS_PER_BEAT * timeline.tickFrames), 1);
      }
      distort(out, 2.2);
    },
  },
} as const satisfies Record<string, TensionLayer>;

export type TensionLayerName = keyof typeof TENSION_LAYERS;
export const TENSION_LAYER_NAMES = Object.keys(TENSION_LAYERS) as TensionLayerName[];

export function getLayerGain(name: TensionLayerName, tension: number): number {
  const { from, to } = TENSION_LAYERS[name];
  const share = Math.min(1, Math.max(0, (tension - from) / (to - from)));
  return share * share * (3 - 2 * share);
}

export function renderTension(name: TensionLayerName, score: Score): Signal[] {
  const layer: TensionLayer = TENSION_LAYERS[name];
  const timeline = getTimeline(score);
  const out = new Float32Array(layer.bars ? layer.bars * timeline.barFrames : timeline.frames);
  layer.render(out, score, timeline, createRandom(name.length * 7919 + score.bars));
  const highpass = createBiquad("highpass", 32);
  for (let i = -SAMPLE_RATE / 2; i < 0; i += 1) highpass.process(out[i + out.length]!);
  for (let i = 0; i < out.length; i += 1) out[i] = highpass.process(out[i]!);
  levelTo([out], layer.level, 0.4);
  return [out];
}
