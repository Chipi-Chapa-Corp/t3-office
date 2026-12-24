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
  readonly hum?: readonly (readonly [hz: number, gain: number])[];
  readonly render: (out: Signal, random: Random, seconds: number) => void;
}

const LOOP_FADE_SECONDS = 0.25;
const SWELL_BLOCK = 64;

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
    level: -42,
    reach: 400,
    render(out, random, seconds) {
      addBreath(out, random, { low: 300, high: 1300, gain: 0.014, sway: 0.4, depth: 0.35 });
      addBreath(out, random, { low: 1300, high: 5000, gain: 0.005, sway: 0.5, depth: 0.4 });
      for (let drop = 0; drop < seconds * 90; drop += 1) {
        addNoise(out, random, { low: 900, high: between(random, 2500, 5500), gain: 0.008 / (0.09 + random()), decay: between(random, 0.0015, 0.005), at: random() * seconds });
      }
      for (let plop = 0; plop < seconds * 8; plop += 1) {
        const hz = between(random, 480, 1200);
        addMode(out, { hz: hz * 1.5, fromHz: hz, gain: between(random, 0.006, 0.025), decay: 0.014, attack: 0.003, at: random() * seconds });
      }
    },
  },
  rainInside: {
    channels: 2,
    seconds: 11,
    level: -49,
    reach: 400,
    render(out, random, seconds) {
      addBreath(out, random, { low: 180, high: 800, gain: 0.012, sway: 0.4, depth: 0.4 });
      for (let drop = 0; drop < seconds * 45; drop += 1) {
        const hz = between(random, 260, 900);
        addMode(out, { hz, fromHz: hz * 1.25, glide: 0.006, gain: 0.006 / (0.12 + random()), decay: between(random, 0.006, 0.014), attack: 0.0015, at: random() * seconds });
      }
      for (let tap = 0; tap < seconds * 35; tap += 1) {
        addNoise(out, random, { low: 700, high: between(random, 1800, 3600), gain: 0.006 / (0.09 + random()), decay: between(random, 0.002, 0.005), at: random() * seconds });
      }
    },
  },
  breeze: {
    channels: 2,
    seconds: 11,
    level: -59,
    reach: 400,
    render(out, random) {
      addBreath(out, random, { low: 140, high: 750, gain: 0.05, sway: 0.2, depth: 0.85 });
      addBreath(out, random, { low: 1400, high: 4800, gain: 0.008, sway: 0.35, depth: 0.95 });
    },
  },
  hearth: {
    channels: 1,
    seconds: 14,
    level: -68,
    reach: 13,
    render(out, random, seconds) {
      addBreath(out, random, { low: 35, high: 220, gain: 0.05, sway: 1, depth: 0.1 });
      addBreath(out, random, { low: 280, high: 1000, gain: 0.0075, sway: 1, depth: 0.1 });
      for (let at = 0.05; at < seconds - 0.1; at += between(random, 0.22, 0.86)) {
        const hz = between(random, 2300, 4600);
        const gain = between(random, 0.03, 0.065);
        addNoise(out, random, { low: hz * 0.86, high: hz * 1.16, gain, decay: 0.0014, attack: 0.0005, at });
        if (random() < 0.45) {
          addNoise(out, random, { low: hz * 0.9, high: hz * 1.25, gain: gain * 0.65, decay: 0.0012, attack: 0.0005, at: at + between(random, 0.018, 0.05) });
          addMode(out, { hz: 95, fromHz: between(random, 210, 290), glide: 0.009, gain: 0.12, decay: 0.003, at: at + 0.004 });
        }
      }
    },
  },
  car: {
    channels: 1,
    seconds: 6,
    level: -51,
    reach: 34,
    hum: [[62, 0.05], [124, 0.034], [186, 0.008], [248, 0.005]],
    render(out, random) {
      addBreath(out, random, { low: 110, high: 480, gain: 0.014, sway: 2, depth: 0.35 });
      addBreath(out, random, { low: 480, high: 1300, gain: 0.005, sway: 3, depth: 0.3 });
    },
  },
  workstation: {
    channels: 1,
    seconds: 6,
    level: -69,
    reach: 11,
    render(out, random) {
      addBreath(out, random, { low: 160, high: 900, gain: 0.03, sway: 0.5, depth: 0.35 });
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
