import {
  type Random,
  type Signal,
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
  readonly render: (out: Signal, random: Random, seconds: number) => void;
}

const LOOP_FADE_SECONDS = 0.25;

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
  const swell = createBiquad("lowpass", sway);
  const lift = Math.sqrt(SAMPLE_RATE / sway) * 1.4;
  for (let i = -SAMPLE_RATE; i < 0; i += 1) swell.process(random() * 2 - 1);
  for (let i = 0; i < out.length; i += 1) {
    const moved = 1 + depth * Math.max(-1, Math.min(1.6, swell.process(random() * 2 - 1) * lift));
    out[i]! += gain * moved * next();
  }
}

export const AMBIENCES = {
  rain: {
    channels: 2,
    seconds: 8,
    level: -30,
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
    seconds: 10,
    level: -40,
    reach: 400,
    render(out, random) {
      addBreath(out, random, { low: 140, high: 620, gain: 0.05, sway: 0.18, depth: 0.55 });
      addBreath(out, random, { low: 1300, high: 5200, gain: 0.014, sway: 0.25, depth: 0.8 });
    },
  },
  hearth: {
    channels: 1,
    seconds: 9,
    level: -31,
    reach: 13,
    render(out, random, seconds) {
      addBreath(out, random, { low: 60, high: 260, gain: 0.05, sway: 3, depth: 0.45 });
      addBreath(out, random, { low: 260, high: 1100, gain: 0.018, sway: 5, depth: 0.6 });
      for (let at = 0; at < seconds; at += between(random, 0.1, 0.9)) {
        const pops = 1 + Math.floor(random() ** 3 * 6);
        const loudness = 0.03 / (0.1 + random());
        for (let pop = 0; pop < pops; pop += 1) {
          const when = at + random() * 0.12;
          addNoise(out, random, { low: 900, high: between(random, 2600, 6500), gain: loudness, decay: between(random, 0.0008, 0.0035), at: when });
          addMode(out, { hz: between(random, 380, 950), gain: loudness * 0.5, decay: 0.006, at: when });
        }
      }
    },
  },
  car: {
    channels: 1,
    seconds: 6,
    level: -27,
    reach: 34,
    render(out, random, seconds) {
      addBreath(out, random, { low: 110, high: 620, gain: 0.05, sway: 2, depth: 0.2 });
      addBreath(out, random, { low: 620, high: 2400, gain: 0.03, sway: 3, depth: 0.15 });
      for (const [partial, gain] of [[1, 0.02], [2, 0.03], [3, 0.018], [4, 0.014], [6, 0.007]] as const) {
        const turn = (2 * Math.PI * Math.round(37 * partial * seconds)) / seconds / SAMPLE_RATE;
        for (let i = 0; i < out.length; i += 1) out[i]! += gain * Math.sin(turn * i);
      }
    },
  },
  workstation: {
    channels: 1,
    seconds: 6,
    level: -47,
    reach: 11,
    render(out, random, seconds) {
      addBreath(out, random, { low: 150, high: 900, gain: 0.05, sway: 1, depth: 0.08 });
      for (const [hz, gain] of [[118, 0.008], [236, 0.006], [472, 0.002]] as const) {
        const turn = (2 * Math.PI * Math.round(hz * seconds)) / seconds / SAMPLE_RATE;
        for (let i = 0; i < out.length; i += 1) out[i]! += gain * Math.sin(turn * i);
      }
    },
  },
} as const satisfies Record<string, AmbienceRecipe>;

export type AmbienceName = keyof typeof AMBIENCES;
export const AMBIENCE_NAMES = Object.keys(AMBIENCES) as AmbienceName[];

export function renderAmbience(name: AmbienceName): Signal[] {
  const recipe: AmbienceRecipe = AMBIENCES[name];
  const channels = Array.from({ length: recipe.channels }, (_, channel) => {
    const out = silence(recipe.seconds + LOOP_FADE_SECONDS);
    recipe.render(out, createRandom(4099 + channel * 101), recipe.seconds);
    return closeLoop(out, LOOP_FADE_SECONDS);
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
