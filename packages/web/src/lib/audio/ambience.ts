import {
  type Body,
  type Random,
  type Signal,
  addGrains,
  addImpact,
  addMode,
  addNoise,
  between,
  closeLoop,
  createBiquad,
  createNoiseSource,
  createRandom,
  levelTo,
  silence,
  SAMPLE_RATE,
} from "./dsp.ts";

interface AmbienceRecipe {
  readonly channels: 1 | 2;
  readonly seconds: number;
  readonly level: number;
  readonly reach: number;
  readonly hum?: readonly (readonly [hz: number, gain: number])[];
  readonly render: (out: Signal, random: Random, seconds: number) => void;
}

const LOOP_FADE_SECONDS = 0.25;
const SWELL_BLOCK = 64;
const EMBER: Body = { low: 350, high: 9000, modes: 24, tilt: -2, ring: 0.004, damping: 0.5 };

function addBreath(
  out: Signal,
  random: Random,
  { low, high, gain, sway, depth }: {
    readonly low: number;
    readonly high: number;
    readonly gain: number;
    readonly sway: number;
    readonly depth: number;
  },
): void {
  const next = createNoiseSource(random, low, high);
  const swell = createBiquad("lowpass", sway * SWELL_BLOCK);
  const lift = Math.sqrt(SAMPLE_RATE / SWELL_BLOCK / sway) * 1.4;
  const drift = () => gain * (1 + depth * Math.max(-1, Math.min(1.6, swell.process(random() * 2 - 1) * lift)));
  for (let i = 0; i < SAMPLE_RATE / SWELL_BLOCK; i += 1) swell.process(random() * 2 - 1);
  let level = drift();
  for (let block = 0; block < out.length; block += SWELL_BLOCK) {
    const slope = (drift() - level) / SWELL_BLOCK;
    for (let i = block; i < Math.min(block + SWELL_BLOCK, out.length); i += 1) {
      level += slope;
      out[i]! += level * next();
    }
  }
}

export const AMBIENCES = {
  rain: {
    channels: 2,
    seconds: 11,
    level: -30.5,
    reach: 400,
    render(out, random, seconds) {
      addBreath(out, random, { low: 350, high: 1600, gain: 0.05, sway: 0.4, depth: 0.12 });
      addBreath(out, random, { low: 1600, high: 9000, gain: 0.034, sway: 0.5, depth: 0.18 });
      for (let drop = 0; drop < seconds * 130; drop += 1) {
        const loudness = 0.012 / (0.12 + random());
        addNoise(out, random, {
          low: 1100,
          high: between(random, 3500, 8000),
          gain: loudness,
          decay: between(random, 0.0012, 0.004),
          at: random() * seconds,
        });
      }
      for (let plop = 0; plop < seconds * 9; plop += 1) {
        const hz = between(random, 480, 1300);
        addMode(out, { hz: hz * 1.5, fromHz: hz, gain: between(random, 0.006, 0.03), decay: 0.014, attack: 0.003, at: random() * seconds });
      }
    },
  },
  breeze: {
    channels: 2,
    seconds: 11,
    level: -42.8,
    reach: 400,
    render(out, random) {
      addBreath(out, random, { low: 140, high: 900, gain: 0.05, sway: 0.18, depth: 0.55 });
      addBreath(out, random, { low: 1400, high: 7000, gain: 0.014, sway: 0.3, depth: 0.7 });
    },
  },
  hearth: {
    channels: 1,
    seconds: 14,
    level: -47.5,
    reach: 13,
    render(out, random, seconds) {
      addBreath(out, random, { low: 60, high: 200, gain: 0.05, sway: 3, depth: 0.3 });
      addBreath(out, random, { low: 200, high: 1400, gain: 0.004, sway: 3, depth: 0.3 });
      addGrains(out, random, { at: 0, isSteady: true, seconds, low: 1500, high: 11000, gain: 0.12, count: seconds * 40, rough: 5 });
      for (let at = 0; at < seconds - 0.2; at += between(random, 0.15, 1.1)) {
        const gain = 0.04 + 0.26 * random() ** 2;
        addImpact(out, random, EMBER, { at, gain, contact: 0.00005, pitch: between(random, 0.8, 1.25) });
        addGrains(out, random, { at, seconds: 0.14, peak: 0.1, low: 900, high: 11000, gain, count: random() ** 2 * 16 });
      }
    },
  },
  car: {
    channels: 1,
    seconds: 6,
    level: -40.9,
    reach: 34,
    hum: [[37, 0.02], [74, 0.03], [111, 0.018], [148, 0.014], [222, 0.007]],
    render(out, random) {
      addBreath(out, random, { low: 110, high: 620, gain: 0.05, sway: 2, depth: 0.2 });
      addBreath(out, random, { low: 620, high: 2400, gain: 0.03, sway: 3, depth: 0.15 });
    },
  },
  workstation: {
    channels: 1,
    seconds: 6,
    level: -57.8,
    reach: 11,
    hum: [[118, 0.012], [236, 0.008], [826, 0.003], [1180, 0.002]],
    render(out, random) {
      addBreath(out, random, { low: 110, high: 480, gain: 0.05, sway: 1, depth: 0.08 });
      addBreath(out, random, { low: 480, high: 2200, gain: 0.02, sway: 1, depth: 0.05 });
    },
  },
} as const satisfies Record<string, AmbienceRecipe>;

export type AmbienceName = keyof typeof AMBIENCES;
export const AMBIENCE_NAMES = Object.keys(AMBIENCES) as AmbienceName[];

export function renderAmbience(name: AmbienceName): Signal[] {
  const recipe: AmbienceRecipe = AMBIENCES[name];
  const channels = Array.from({ length: recipe.channels }, (_, channel) => {
    const out = silence(recipe.seconds + LOOP_FADE_SECONDS);
    recipe.render(out, createRandom(4099 + channel * 101), out.length / SAMPLE_RATE);
    const loop = closeLoop(out, LOOP_FADE_SECONDS);
    for (const [hz, gain] of recipe.hum ?? []) {
      const turn = (2 * Math.PI * Math.round(hz * recipe.seconds)) / loop.length;
      for (let i = 0; i < loop.length; i += 1) loop[i]! += gain * Math.sin(turn * i);
    }
    return loop;
  });
  levelTo(channels, recipe.level, 0.4);
  return channels;
}

export function renderRoomEcho(): Signal[] {
  const seconds = 0.62;
  return [0, 1].map((channel) => {
    const random = createRandom(911 + channel);
    const out = silence(seconds);
    addNoise(out, random, { low: 150, high: 900, gain: 0.5, decay: 0.13, attack: 0.004 });
    addNoise(out, random, { low: 900, high: 2600, gain: 0.42, decay: 0.085, attack: 0.003 });
    addNoise(out, random, { low: 2600, high: 6000, gain: 0.2, decay: 0.045, attack: 0.002 });
    for (let reflection = 0; reflection < 7; reflection += 1) {
      out[Math.round(between(random, 0.004, 0.045) * SAMPLE_RATE)]! += between(random, -1, 1) * 2.2;
    }
    let energy = 0;
    for (const sample of out) energy += sample ** 2;
    return out.map((sample) => sample / Math.sqrt(energy));
  });
}
