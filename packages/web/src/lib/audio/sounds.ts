import {
  type Random,
  type Signal,
  type Strike,
  addMode,
  addNoise,
  addStrike,
  between,
  createBiquad,
  createNoiseSource,
  createRandom,
  fadeEdges,
  filter,
  levelTo,
  silence,
  SAMPLE_RATE,
} from "./dsp.ts";

export type CrowdName = "keys" | "steps";

export interface SoundRecipe {
  readonly variants: number;
  readonly seconds: number;
  readonly level: number;
  readonly reach: number;
  readonly rest?: number;
  readonly crowd?: CrowdName;
  readonly isTuned?: boolean;
  readonly bus?: "weather" | "sfx";
  readonly render: (out: Signal, random: Random, variant: number) => void;
}

const LAPTOP_KEY: Strike = {
  modes: [
    { hz: 57, gain: 0.13, decay: 0.019 },
    { hz: 188, gain: 0.055, decay: 0.016 },
    { hz: 298, gain: 0.05, decay: 0.018 },
    { hz: 605, gain: 0.15, decay: 0.0099 },
  ],
  noise: [
    { low: 500, high: 1000, gain: 0.051, decay: 0.0065, attack: 0.0013 },
    { low: 1000, high: 2000, gain: 0.048, decay: 0.0042, attack: 0.0011 },
    { low: 2000, high: 4000, gain: 0.059, decay: 0.0031, attack: 0.001 },
    { low: 4000, high: 8000, gain: 0.22, decay: 0.0027, attack: 0.00082 },
    { low: 8000, high: 14000, gain: 0.038, decay: 0.0027, attack: 0.00078 },
    { low: 300, high: 6000, gain: 0.0075, decay: 0.037, attack: 0.0015 },
  ],
};

const CARTOON_BOARD: Strike = {
  modes: [
    { hz: 92, gain: 0.6, decay: 0.0084, attack: 0.0015 },
    { hz: 142, gain: 0.4, decay: 0.008, attack: 0.0015 },
    { hz: 376, gain: 0.3, decay: 0.0013 },
  ],
  noise: [
    { low: 200, high: 1000, gain: 0.0016, decay: 0.0011, attack: 0.0013 },
  ],
};

const RUBBER_ON_STONE: Strike = {
  modes: [
    { hz: 194, gain: 0.22, decay: 0.1 },
    { hz: 220, gain: 1.1, decay: 0.012 },
    { hz: 244, gain: 0.29, decay: 0.08 },
    { hz: 409, gain: 0.26, decay: 0.0072 },
    { hz: 454, gain: 0.16, decay: 0.091 },
    { hz: 625, gain: 0.14, decay: 0.038 },
  ],
  noise: [
    { low: 500, high: 1500, gain: 0.3, decay: 0.0053, attack: 0.00059 },
    { low: 1500, high: 4500, gain: 0.23, decay: 0.0033, attack: 0.00057 },
    { low: 4500, high: 9000, gain: 0.024, decay: 0.024, attack: 0.0017 },
    { low: 140, high: 1100, gain: 0.025, decay: 0.16, attack: 0.013 },
  ],
};

const WOODEN_BLOCK: Strike = {
  modes: [
    { hz: 215, gain: 0.5, decay: 0.021 },
    { hz: 590, gain: 0.34, decay: 0.012 },
    { hz: 1240, gain: 0.2, decay: 0.006 },
    { hz: 2310, gain: 0.07, decay: 0.003 },
  ],
  noise: [{ low: 700, high: 4200, gain: 0.2, decay: 0.0025 }],
};

const DOOR_LEAF: Strike = {
  modes: [
    { hz: 742, gain: 0.09, decay: 0.022 },
    { hz: 1630, gain: 0.045, decay: 0.014 },
    { hz: 88, gain: 0.5, decay: 0.042, attack: 0.003 },
    { hz: 163, gain: 0.42, decay: 0.03, attack: 0.002 },
    { hz: 318, gain: 0.24, decay: 0.018 },
    { hz: 540, gain: 0.12, decay: 0.012 },
  ],
  noise: [
    { low: 150, high: 1100, gain: 0.3, decay: 0.016 },
    { low: 1100, high: 4200, gain: 0.05, decay: 0.008 },
  ],
};

const LATCH: Strike = {
  modes: [
    { hz: 1380, gain: 0.12, decay: 0.008 },
    { hz: 2640, gain: 0.07, decay: 0.006 },
  ],
  noise: [{ low: 900, high: 5200, gain: 0.2, decay: 0.0035 }],
};

const HOLLOW_FURNITURE: Strike = {
  modes: [
    { hz: 118, gain: 0.55, decay: 0.05, attack: 0.002 },
    { hz: 242, gain: 0.45, decay: 0.036 },
    { hz: 431, gain: 0.3, decay: 0.022 },
    { hz: 910, gain: 0.14, decay: 0.01 },
  ],
  noise: [
    { low: 200, high: 1800, gain: 0.34, decay: 0.012 },
    { low: 1800, high: 6000, gain: 0.06, decay: 0.005 },
  ],
};

const TIN_CAN: Strike = {
  modes: [
    { hz: 412, gain: 0.3, decay: 0.03 },
    { hz: 1130, gain: 0.22, decay: 0.04 },
    { hz: 1875, gain: 0.13, decay: 0.03 },
    { hz: 3120, gain: 0.05, decay: 0.018 },
  ],
  noise: [{ low: 600, high: 5000, gain: 0.22, decay: 0.006 }],
};

const PLASTIC_CLICK: Strike = {
  modes: [
    { hz: 940, gain: 0.2, decay: 0.006 },
    { hz: 2150, gain: 0.12, decay: 0.004 },
  ],
  noise: [{ low: 1200, high: 6500, gain: 0.26, decay: 0.002 }],
};

const PADDLE: Strike = {
  modes: [
    { hz: 1010, gain: 0.5, decay: 0.012 },
    { hz: 1690, gain: 0.2, decay: 0.007 },
    { hz: 420, gain: 0.25, decay: 0.012 },
  ],
  noise: [{ low: 700, high: 4000, gain: 0.25, decay: 0.0025 }],
};

function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function addMallet(out: Signal, midi: number, at: number, gain: number, decay = 0.16): void {
  const hz = midiToHz(midi);
  addMode(out, { hz, gain, decay, at, attack: 0.003 });
  addMode(out, { hz: hz * 2, gain: gain * 0.12, decay: decay * 0.6, at, attack: 0.003 });
  addMode(out, { hz: hz * 3.93, gain: gain * 0.2, decay: decay * 0.26, at, attack: 0.002 });
}

function addBrushed(
  out: Signal,
  random: Random,
  { at, seconds, low, high, gain, grain }: {
    readonly at: number;
    readonly seconds: number;
    readonly low: number;
    readonly high: number;
    readonly gain: number;
    readonly grain: number;
  },
): void {
  const next = createNoiseSource(random, low, high);
  const start = Math.round(at * SAMPLE_RATE);
  const length = Math.min(Math.round(seconds * SAMPLE_RATE), out.length - start);
  const roughness = createBiquad("lowpass", grain);
  for (let i = 0; i < length; i += 1) {
    const flutter = Math.min(2.2, Math.abs(roughness.process(random() * 2 - 1)) * Math.sqrt(SAMPLE_RATE / grain) * 1.6);
    out[start + i]! += gain * Math.sin((Math.PI * (i + 0.5)) / length) ** 1.5 * (0.35 + flutter * 0.65) * next();
  }
}

function addBubble(out: Signal, hz: number, at: number, gain: number): void {
  addMode(out, { hz: hz * 1.7, fromHz: hz, glide: 0.028, gain, decay: 0.022, at, attack: 0.004 });
}

function renderFootstep(strike: Strike, spread: number, toeGap: readonly [number, number], toeGain: number) {
  return (out: Signal, random: Random): void => {
    const pitch = between(random, 1 - spread, 1 + spread);
    addStrike(out, random, strike, 0.002, 1, pitch);
    addStrike(out, random, strike, between(random, ...toeGap), toeGain * between(random, 0.7, 1.2), pitch * 1.12);
  };
}

function renderKey(pitch: number, weight: number) {
  return (out: Signal, random: Random): void => {
    const own = pitch * between(random, 0.93, 1.08);
    const bottom = between(random, 0.008, 0.012);
    addStrike(out, random, LAPTOP_KEY, 0.001, 0.32, own * 1.12);
    addStrike(out, random, LAPTOP_KEY, bottom, weight, own);
    addStrike(out, random, LAPTOP_KEY, bottom + between(random, 0.062, 0.088), 0.11, own * 1.18);
  };
}

const JACKPOT_MELODY = [72, 76, 79, 84, 79, 84, 88, 91] as const;
const SYNTH_VOICINGS = [
  [45, 60, 64, 67, 71],
  [41, 57, 60, 64, 67],
  [48, 55, 59, 64, 67],
  [43, 58, 62, 65, 69],
] as const;

export const SOUNDS = {
  key: { variants: 10, seconds: 0.15, level: -43, reach: 15, crowd: "keys", render: renderKey(1, 1) },
  keyWide: { variants: 5, seconds: 0.16, level: -41.5, reach: 15, crowd: "keys", render: renderKey(0.8, 1.25) },
  mouse: {
    variants: 5,
    seconds: 0.12,
    level: -45,
    reach: 11,
    crowd: "keys",
    render(out, random) {
      addStrike(out, random, PLASTIC_CLICK, 0.001, 0.8);
      addStrike(out, random, PLASTIC_CLICK, between(random, 0.06, 0.085), 0.4, 1.2);
    },
  },
  button: {
    variants: 3,
    seconds: 0.09,
    level: -40,
    reach: 14,
    render(out, random) {
      addStrike(out, random, WOODEN_BLOCK, 0.001, 0.8, 1.7);
      addStrike(out, random, PLASTIC_CLICK, 0.001, 0.2);
    },
  },
  stepWood: { variants: 8, seconds: 0.2, level: -48, reach: 17, crowd: "steps", render: renderFootstep(CARTOON_BOARD, 0.2, [0.038, 0.055], 0.08) },
  stepStone: { variants: 8, seconds: 0.26, level: -48.5, reach: 19, crowd: "steps", render: renderFootstep(RUBBER_ON_STONE, 0.07, [0.042, 0.07], 0.2) },
  stepGrass: {
    variants: 8,
    seconds: 0.24,
    level: -51,
    reach: 13,
    crowd: "steps",
    render(out, random) {
      addMode(out, { hz: between(random, 88, 108), gain: 0.3, decay: 0.022, attack: 0.006 });
      addNoise(out, random, { low: 120, high: 520, gain: 0.2, decay: 0.02, attack: 0.006 });
      const rustle = { low: 900, high: 5200, gain: 0.07, grain: 260 };
      addBrushed(out, random, { ...rustle, at: 0.002, seconds: between(random, 0.09, 0.13) });
      addBrushed(out, random, { ...rustle, at: between(random, 0.08, 0.1), seconds: 0.11, gain: 0.04 });
    },
  },
  sit: {
    variants: 3,
    seconds: 0.62,
    level: -36,
    reach: 13,
    render(out, random) {
      addMode(out, { hz: 96, fromHz: 128, gain: 0.32, decay: 0.045, attack: 0.012 });
      addNoise(out, random, { low: 180, high: 900, gain: 0.26, decay: 0.05, attack: 0.02 });
      addBrushed(out, random, { at: 0.03, seconds: 0.5, low: 320, high: 1900, gain: 0.1, grain: 90 });
      addStrike(out, random, HOLLOW_FURNITURE, between(random, 0.07, 0.11), 0.2, 1.5);
      addMode(out, { hz: 385, fromHz: 330, glide: 0.08, gain: 0.05, decay: 0.06, at: 0.12, attack: 0.03 });
    },
  },
  stand: {
    variants: 3,
    seconds: 0.46,
    level: -38,
    reach: 13,
    render(out, random) {
      addBrushed(out, random, { at: 0, seconds: 0.36, low: 380, high: 2300, gain: 0.13, grain: 110 });
      addMode(out, { hz: 420, fromHz: 340, glide: 0.07, gain: 0.05, decay: 0.05, at: 0.05, attack: 0.03 });
      addStrike(out, random, HOLLOW_FURNITURE, between(random, 0.17, 0.22), 0.16, 1.7);
    },
  },
  doorOpen: {
    variants: 3,
    seconds: 0.62,
    level: -36,
    reach: 21,
    render(out, random) {
      addStrike(out, random, LATCH, 0.002, 0.8);
      addStrike(out, random, DOOR_LEAF, 0.028, 0.5, 1.25);
      addBrushed(out, random, { at: 0.03, seconds: 0.55, low: 160, high: 850, gain: 0.09, grain: 40 });
    },
  },
  doorClose: {
    variants: 3,
    seconds: 0.5,
    level: -33.5,
    reach: 22,
    render(out, random) {
      addBrushed(out, random, { at: 0, seconds: 0.14, low: 160, high: 700, gain: 0.05, grain: 40 });
      addStrike(out, random, DOOR_LEAF, 0.1, 1);
      addStrike(out, random, LATCH, 0.122, 0.5);
      addStrike(out, random, DOOR_LEAF, between(random, 0.17, 0.2), 0.13, 1.4);
    },
  },
  teleport: {
    variants: 2,
    seconds: 1.5,
    level: -37,
    reach: 24,
    render(out, random) {
      addBrushed(out, random, { at: 0, seconds: 0.62, low: 260, high: 1500, gain: 0.22, grain: 60 });
      addBrushed(out, random, { at: 0.16, seconds: 0.55, low: 1500, high: 4200, gain: 0.05, grain: 60 });
      [72, 76, 79, 84, 88].forEach((midi, index) => addMallet(out, midi, 0.26 + index * 0.062, 0.12 - index * 0.012, 0.24));
    },
  },
  throw: {
    variants: 3,
    seconds: 0.42,
    level: -36,
    reach: 20,
    render(out, random) {
      const pitch = between(random, 0.9, 1.1);
      addBrushed(out, random, { at: 0, seconds: 0.4, low: 240 * pitch, high: 1100 * pitch, gain: 0.25, grain: 45 });
      addBrushed(out, random, { at: 0.08, seconds: 0.26, low: 1100 * pitch, high: 3000 * pitch, gain: 0.07, grain: 45 });
    },
  },
  bodyFall: {
    variants: 3,
    seconds: 0.6,
    level: -30,
    reach: 24,
    render(out, random) {
      addMode(out, { hz: 74, fromHz: 128, gain: 0.55, decay: 0.07, attack: 0.004 });
      addNoise(out, random, { low: 110, high: 780, gain: 0.4, decay: 0.035, attack: 0.004 });
      addStrike(out, random, CARTOON_BOARD, 0.004, 0.7);
      addNoise(out, random, { low: 200, high: 1300, gain: 0.12, decay: 0.05, at: between(random, 0.13, 0.17), attack: 0.008 });
      addStrike(out, random, CARTOON_BOARD, between(random, 0.15, 0.19), 0.3, 1.2);
    },
  },
  furnitureCrash: {
    variants: 3,
    seconds: 0.75,
    level: -30,
    reach: 26,
    render(out, random) {
      let at = 0.002;
      let gain = 1;
      for (let bounce = 0; bounce < 4; bounce += 1) {
        addStrike(out, random, HOLLOW_FURNITURE, at, gain, between(random, 0.88, 1.15) * (1 + bounce * 0.06));
        at += between(random, 0.12, 0.17) * 0.78 ** bounce;
        gain *= 0.42;
      }
    },
  },
  bonk: {
    variants: 3,
    seconds: 0.7,
    level: -30,
    reach: 26,
    render(out, random) {
      const pitch = between(random, 0.94, 1.06);
      addStrike(out, random, WOODEN_BLOCK, 0.002, 1, 1.15 * pitch);
      addMode(out, { hz: 320 * pitch, fromHz: 560 * pitch, glide: 0.06, gain: 0.3, decay: 0.09, at: 0.004 });
      [88, 91, 86].forEach((midi, index) => addMallet(out, midi, 0.14 + index * 0.11, 0.05, 0.07));
    },
  },
  error: {
    variants: 3,
    seconds: 1.1,
    level: -38,
    reach: 15,
    render(out, random) {
      for (let spark = 0; spark < 7; spark += 1) {
        addNoise(out, random, { low: 700, high: 2600, gain: between(random, 0.03, 0.12), decay: 0.004, at: random() * 0.16 });
      }
      addMallet(out, 64, 0.1, 0.24, 0.15);
      addMallet(out, 60, 0.27, 0.28, 0.2);
    },
  },
  slotSpin: {
    variants: 1,
    seconds: 1.05,
    level: -34,
    reach: 20,
    render(out, random) {
      addStrike(out, random, LATCH, 0.002, 1, 0.6);
      addStrike(out, random, HOLLOW_FURNITURE, 0.05, 0.6);
      addBrushed(out, random, { at: 0.06, seconds: 0.95, low: 260, high: 1500, gain: 0.12, grain: 30 });
    },
  },
  slotTick: {
    variants: 4,
    seconds: 0.07,
    level: -42,
    reach: 15,
    render(out, random) {
      addStrike(out, random, WOODEN_BLOCK, 0.001, 0.8, 1.6);
    },
  },
  slotJackpot: {
    variants: 1,
    seconds: 2.4,
    level: -31,
    reach: 32,
    isTuned: true,
    render(out, random) {
      JACKPOT_MELODY.forEach((midi, index) => addMallet(out, midi, index * 0.105, 0.2, 0.22));
      for (const midi of [60, 67, 72, 76, 84]) addMallet(out, midi, 0.86, 0.12, 0.5);
      for (let coin = 0; coin < 16; coin += 1) {
        const hz = between(random, 2100, 3300);
        addMode(out, { hz, gain: 0.02, decay: 0.06, at: between(random, 0.5, 1.7) });
        addMode(out, { hz: hz * 1.48, gain: 0.012, decay: 0.045, at: between(random, 0.5, 1.7) });
      }
    },
  },
  slotWin: {
    variants: 1,
    seconds: 1.1,
    level: -33,
    reach: 22,
    isTuned: true,
    render(out) {
      [72, 76, 79, 84].forEach((midi, index) => addMallet(out, midi, index * 0.085, 0.2, 0.2));
    },
  },
  slotLose: {
    variants: 1,
    seconds: 0.95,
    level: -36,
    reach: 16,
    isTuned: true,
    render(out) {
      [67, 63, 60].forEach((midi, index) => addMallet(out, midi, index * 0.14, 0.2, 0.15));
    },
  },
  steam: {
    variants: 2,
    seconds: 1.7,
    level: -37,
    reach: 17,
    render(out, random) {
      addStrike(out, random, LATCH, 0.002, 0.7, 0.8);
      addBrushed(out, random, { at: 0.06, seconds: 1.5, low: 900, high: 4200, gain: 0.11, grain: 400 });
      addBrushed(out, random, { at: 0.2, seconds: 1.4, low: 180, high: 700, gain: 0.12, grain: 70 });
      for (let drop = 0; drop < 9; drop += 1) addBubble(out, between(random, 240, 420), between(random, 0.35, 1.45), 0.05);
    },
  },
  paper: {
    variants: 3,
    seconds: 0.62,
    level: -39,
    reach: 11,
    render(out, random) {
      let at = 0;
      while (at < 0.38) {
        const seconds = between(random, 0.07, 0.17);
        addBrushed(out, random, { at, seconds, low: 700, high: 4600, gain: between(random, 0.05, 0.13), grain: 300 });
        at += seconds * 0.7;
      }
      addNoise(out, random, { low: 350, high: 1700, gain: 0.12, decay: 0.012, at: 0.42 });
    },
  },
  page: {
    variants: 3,
    seconds: 0.5,
    level: -39,
    reach: 11,
    render(out, random) {
      addBrushed(out, random, { at: 0, seconds: 0.32, low: 600, high: 3400, gain: 0.1, grain: 180 });
      addNoise(out, random, { low: 220, high: 1300, gain: 0.22, decay: 0.016, at: between(random, 0.27, 0.32), attack: 0.002 });
    },
  },
  leaves: {
    variants: 3,
    seconds: 0.6,
    level: -39,
    reach: 11,
    render(out, random) {
      for (let leaf = 0; leaf < 8; leaf += 1) {
        const low = between(random, 700, 1500);
        const seconds = between(random, 0.05, 0.13);
        addBrushed(out, random, { at: random() * 0.4, seconds, low, high: low * 3.2, gain: between(random, 0.04, 0.12), grain: 220 });
      }
    },
  },
  lampOn: {
    variants: 2,
    seconds: 0.12,
    level: -37,
    reach: 14,
    render(out, random) {
      addStrike(out, random, PLASTIC_CLICK, 0.001, 0.4, 0.9);
      addStrike(out, random, WOODEN_BLOCK, 0.014, 0.7, 1.35);
    },
  },
  lampOff: {
    variants: 2,
    seconds: 0.12,
    level: -38,
    reach: 14,
    render(out, random) {
      addStrike(out, random, PLASTIC_CLICK, 0.001, 0.3, 0.7);
      addStrike(out, random, WOODEN_BLOCK, 0.012, 0.7, 1);
    },
  },
  marker: {
    variants: 3,
    seconds: 0.72,
    level: -40,
    reach: 11,
    render(out, random) {
      let at = 0;
      for (let stroke = 0; stroke < 4; stroke += 1) {
        const seconds = between(random, 0.1, 0.17);
        const hz = between(random, 900, 1250);
        addBrushed(out, random, { at, seconds, low: 700, high: 2600, gain: 0.12, grain: 160 });
        addMode(out, { hz, fromHz: hz * 0.86, glide: 0.05, gain: 0.018, decay: 0.03, at: at + 0.02, attack: 0.03 });
        at += seconds + between(random, 0.01, 0.05);
      }
    },
  },
  coin: {
    variants: 2,
    seconds: 0.95,
    level: -35,
    reach: 18,
    render(out, random) {
      addStrike(out, random, TIN_CAN, 0.002, 0.5, 1.9);
      addStrike(out, random, TIN_CAN, 0.075, 0.25, 2.2);
      addMallet(out, 79, 0.17, 0.2, 0.09);
      addMallet(out, 86, 0.26, 0.22, 0.2);
    },
  },
  laser: {
    variants: 3,
    seconds: 0.2,
    level: -39,
    reach: 15,
    render(out, random) {
      const pitch = between(random, 0.93, 1.07);
      addMode(out, { hz: 210 * pitch, fromHz: 1350 * pitch, glide: 0.032, gain: 0.3, decay: 0.045, attack: 0.002 });
      addMode(out, { hz: 420 * pitch, fromHz: 2700 * pitch, glide: 0.028, gain: 0.07, decay: 0.03, attack: 0.002 });
    },
  },
  paddle: {
    variants: 6,
    seconds: 0.11,
    level: -37,
    reach: 17,
    render(out, random) {
      addStrike(out, random, PADDLE, 0.001, 1, between(random, 0.88, 1.12));
    },
  },
  rally: {
    variants: 2,
    seconds: 1.5,
    level: -37,
    reach: 17,
    render(out, random) {
      for (let hit = 0; hit < 3; hit += 1) {
        const at = 0.002 + hit * 0.46;
        addStrike(out, random, PADDLE, at, 1, between(random, 0.95, 1.1));
        addStrike(out, random, PADDLE, at + between(random, 0.2, 0.24), 0.6, 0.72);
      }
    },
  },
  bubbles: {
    variants: 3,
    seconds: 1.2,
    level: -38,
    reach: 13,
    render(out, random) {
      addNoise(out, random, { low: 350, high: 2200, gain: 0.07, decay: 0.05, attack: 0.01 });
      for (let bubble = 0; bubble < 11; bubble += 1) {
        addBubble(out, between(random, 280, 780), 0.05 + random() ** 1.4 * 0.95, between(random, 0.05, 0.16));
      }
    },
  },
  fireLight: {
    variants: 2,
    seconds: 1,
    level: -35,
    reach: 17,
    render(out, random) {
      addBrushed(out, random, { at: 0, seconds: 0.16, low: 1200, high: 4500, gain: 0.1, grain: 500 });
      addBrushed(out, random, { at: 0.12, seconds: 0.8, low: 90, high: 620, gain: 0.34, grain: 28 });
      for (let crack = 0; crack < 6; crack += 1) {
        addNoise(out, random, { low: 900, high: 4200, gain: between(random, 0.08, 0.24), decay: 0.003, at: between(random, 0.3, 0.9) });
      }
    },
  },
  fireOut: {
    variants: 2,
    seconds: 1,
    level: -38,
    reach: 15,
    render(out, random) {
      addNoise(out, random, { low: 1200, high: 5200, gain: 0.12, decay: 0.2, attack: 0.03 });
      addNoise(out, random, { low: 150, high: 700, gain: 0.14, decay: 0.12, attack: 0.02 });
    },
  },
  chess: {
    variants: 5,
    seconds: 0.18,
    level: -37,
    reach: 13,
    render(out, random) {
      const pitch = between(random, 0.9, 1.12);
      addBrushed(out, random, { at: 0, seconds: 0.05, low: 400, high: 1800, gain: 0.05, grain: 200 });
      addStrike(out, random, WOODEN_BLOCK, 0.04, 1, pitch);
      addStrike(out, random, WOODEN_BLOCK, 0.04 + between(random, 0.016, 0.03), 0.25, pitch * 1.3);
    },
  },
  vending: {
    variants: 2,
    seconds: 1.5,
    level: -34,
    reach: 18,
    render(out, random) {
      addStrike(out, random, PLASTIC_CLICK, 0.002, 0.5, 0.8);
      addBrushed(out, random, { at: 0.08, seconds: 0.6, low: 140, high: 620, gain: 0.12, grain: 24 });
      let at = 0.78;
      let gain = 1;
      for (let bounce = 0; bounce < 5; bounce += 1) {
        addStrike(out, random, TIN_CAN, at, gain, between(random, 0.93, 1.08));
        addStrike(out, random, DOOR_LEAF, at, gain * 0.4, 1.6);
        at += 0.17 * 0.72 ** bounce;
        gain *= 0.46;
      }
    },
  },
  synth: {
    variants: SYNTH_VOICINGS.length,
    seconds: 2.6,
    level: -34,
    reach: 22,
    isTuned: true,
    render(out, _random, variant) {
      SYNTH_VOICINGS[variant]!.forEach((midi, index) => {
        for (const detune of [-0.05, 0.05]) {
          const hz = midiToHz(midi + detune);
          for (let partial = 1; partial <= 5; partial += 1) {
            addMode(out, { hz: hz * partial, gain: 0.09 / partial ** 1.7, decay: 0.55 / partial ** 0.4, at: index * 0.018, attack: 0.025 });
          }
        }
      });
    },
  },
  sipSoda: {
    variants: 3,
    seconds: 0.5,
    level: -41,
    reach: 8,
    render(out, random) {
      addBrushed(out, random, { at: 0, seconds: 0.26, low: 500, high: 2400, gain: 0.1, grain: 60 });
      for (let gulp = 0; gulp < 2; gulp += 1) addBubble(out, between(random, 230, 300), 0.27 + gulp * 0.11, 0.2);
      addNoise(out, random, { low: 3000, high: 7000, gain: 0.015, decay: 0.12, attack: 0.02 });
    },
  },
  sipCoffee: {
    variants: 3,
    seconds: 0.5,
    level: -41,
    reach: 8,
    render(out, random) {
      addBrushed(out, random, { at: 0, seconds: 0.34, low: 650, high: 2900, gain: 0.12, grain: 45 });
      addBubble(out, between(random, 200, 250), 0.36, 0.22);
    },
  },
  hit: {
    variants: 1,
    seconds: 0.45,
    level: -36,
    reach: 15,
    isTuned: true,
    render(out) {
      addMallet(out, 76, 0, 0.22, 0.08);
      addMallet(out, 83, 0.045, 0.15, 0.1);
    },
  },
  miss: {
    variants: 1,
    seconds: 0.35,
    level: -37,
    reach: 13,
    render(out, random) {
      addMode(out, { hz: 175, fromHz: 290, glide: 0.05, gain: 0.3, decay: 0.06, attack: 0.004 });
      addMode(out, { hz: 350, fromHz: 580, glide: 0.05, gain: 0.12, decay: 0.045, attack: 0.004 });
      addNoise(out, random, { low: 250, high: 1200, gain: 0.08, decay: 0.02 });
    },
  },
  mop: {
    variants: 5,
    seconds: 0.28,
    level: -39,
    reach: 13,
    rest: 0.16,
    render(out, random) {
      addBrushed(out, random, { at: 0, seconds: 0.27, low: 260, high: 1500, gain: 0.2, grain: 120 });
      addBubble(out, between(random, 420, 640), between(random, 0.05, 0.2), 0.03);
    },
  },
  spray: {
    variants: 4,
    seconds: 0.17,
    level: -40,
    reach: 13,
    render(out, random) {
      addNoise(out, random, { low: 1700, high: 7500, gain: 0.12, attack: 0.012, hold: 0.08, decay: 0.018 });
      addNoise(out, random, { low: 500, high: 1700, gain: 0.05, attack: 0.012, hold: 0.08, decay: 0.018 });
    },
  },
  jump: {
    variants: 3,
    seconds: 0.3,
    level: -38,
    reach: 15,
    render(out, random) {
      const pitch = between(random, 0.93, 1.07);
      addMode(out, { hz: 390 * pitch, fromHz: 190 * pitch, glide: 0.055, gain: 0.26, decay: 0.05, attack: 0.012 });
      addBrushed(out, random, { at: 0, seconds: 0.22, low: 350, high: 1700, gain: 0.1, grain: 90 });
    },
  },
  trick: {
    variants: 3,
    seconds: 1.05,
    level: -32,
    reach: 24,
    render(out, random) {
      addStrike(out, random, WOODEN_BLOCK, 0.002, 1, 0.95);
      addBrushed(out, random, { at: 0.06, seconds: 0.5, low: 300, high: 1500, gain: 0.09, grain: 26 });
      addStrike(out, random, HOLLOW_FURNITURE, 0.72, 0.8, 1.1);
      addStrike(out, random, WOODEN_BLOCK, 0.735, 0.5, 0.8);
    },
  },
  needleDrop: {
    variants: 2,
    seconds: 0.9,
    level: -39,
    reach: 15,
    render(out, random) {
      addStrike(out, random, PLASTIC_CLICK, 0.002, 0.3, 0.7);
      addMode(out, { hz: 68, gain: 0.3, decay: 0.035, at: 0.22, attack: 0.004 });
      addNoise(out, random, { low: 300, high: 2600, gain: 0.12, decay: 0.012, at: 0.22 });
      for (let tick = 0; tick < 12; tick += 1) {
        addNoise(out, random, { low: 900, high: 5000, gain: between(random, 0.01, 0.06), decay: 0.0012, at: between(random, 0.25, 0.85) });
      }
    },
  },
  needleLift: {
    variants: 1,
    seconds: 0.5,
    level: -40,
    reach: 15,
    render(out, random) {
      addBrushed(out, random, { at: 0, seconds: 0.13, low: 500, high: 2600, gain: 0.12, grain: 90 });
      addStrike(out, random, PLASTIC_CLICK, 0.2, 0.3, 0.6);
    },
  },
  thunder: {
    variants: 3,
    seconds: 6.5,
    level: -30,
    bus: "weather",
    reach: 400,
    render(out, random) {
      addNoise(out, random, { low: 90, high: 620, gain: 0.18, decay: 0.16, attack: 0.05, at: 0.05 });
      let at = 0;
      while (at < 3.4) {
        addNoise(out, random, {
          low: 32,
          high: between(random, 130, 320),
          gain: between(random, 0.12, 0.42) * Math.exp(-at / 2.2),
          attack: between(random, 0.05, 0.25),
          decay: between(random, 0.3, 0.7),
          at,
        });
        at += between(random, 0.18, 0.55);
      }
    },
  },
  bird: {
    variants: 7,
    seconds: 1.3,
    level: -37,
    bus: "weather",
    reach: 60,
    render(out, random) {
      const base = between(random, 2300, 3700);
      const notes = 2 + Math.floor(random() * 4);
      const rises = random() < 0.5;
      let at = 0.01;
      for (let note = 0; note < notes; note += 1) {
        const hz = base * between(random, 0.86, 1.18);
        const bend = between(random, 1.12, 1.4);
        const decay = between(random, 0.018, 0.042);
        const chirp = { hz: rises ? hz * bend : hz, fromHz: rises ? hz : hz * bend, glide: 0.03, decay, at, attack: 0.014 };
        addMode(out, { ...chirp, gain: 0.2 });
        addMode(out, { ...chirp, hz: chirp.hz * 2, fromHz: chirp.fromHz * 2, gain: 0.018 });
        at += between(random, 0.09, 0.2);
      }
    },
  },
  cricket: {
    variants: 4,
    seconds: 0.7,
    level: -44,
    bus: "weather",
    reach: 60,
    render(out, random) {
      const hz = between(random, 3900, 4500);
      for (let pulse = 0; pulse < 3 + Math.floor(random() * 3); pulse += 1) {
        for (let tooth = 0; tooth < 3; tooth += 1) {
          addMode(out, { hz, gain: 0.1, decay: 0.006, attack: 0.005, at: 0.01 + pulse * 0.115 + tooth * 0.019 });
        }
      }
    },
  },
} as const satisfies Record<string, SoundRecipe>;

export type SoundName = keyof typeof SOUNDS;
export const SOUND_NAMES = Object.keys(SOUNDS) as SoundName[];

export function renderSound(name: SoundName): Signal[] {
  const recipe: SoundRecipe = SOUNDS[name];
  const seed = [...name].reduce((hash, letter) => Math.imul(hash, 31) + letter.charCodeAt(0), 7);
  return Array.from({ length: recipe.variants }, (_, variant) => {
    const out = silence(recipe.seconds);
    recipe.render(out, createRandom(seed + variant * 7919), variant);
    filter(out, "highpass", 38);
    fadeEdges(out, 0.0006, Math.min(0.12, recipe.seconds * 0.2));
    levelTo([out], recipe.level);
    return out;
  });
}
