import {
  type Body,
  type Random,
  type Signal,
  type Strike,
  addAir,
  addImpact,
  addMode,
  addNoise,
  addStrike,
  between,
  createBiquad,
  createNoiseSource,
  createRandom,
  fadeEdges,
  filter,
  getSwell,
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
  readonly echo?: number;
  readonly rest?: number;
  readonly crowd?: CrowdName;
  readonly isTuned?: boolean;
  readonly bus?: "weather" | "sfx";
  readonly render: (out: Signal, random: Random, variant: number) => void;
}

interface Ring {
  readonly hz: number;
  readonly partials: readonly number[];
  readonly split: number;
  readonly brightness: number;
  readonly ring: number;
}

const CARTOON_BOARD: Strike = {
  modes: [
    { hz: 104, gain: 0.5, decay: 0.0084, attack: 0.0024 },
    { hz: 158, gain: 0.5, decay: 0.009, attack: 0.0024 },
    { hz: 376, gain: 0.17, decay: 0.0018, attack: 0.0014 },
    { hz: 610, gain: 0.035, decay: 0.002, attack: 0.0014 },
  ],
  noise: [{ low: 500, high: 1600, gain: 0.002, decay: 0.012, attack: 0.0013 }],
};

const LAPTOP_CASE: Body = { low: 60, high: 3400, modes: 18, tilt: 0, ring: 0.006, damping: 0.41 };
const KEYCAP: Body = { low: 1700, high: 12600, modes: 36, tilt: 2.4, ring: 0.0035, damping: 0.21 };
const SWITCH: Body = { low: 500, high: 14000, modes: 36, tilt: 8, ring: 0.0028, damping: 0.3 };
const MOUSE_SWITCH: Body = { low: 2600, high: 14500, modes: 34, tilt: 2, ring: 0.0014, damping: 0.15 };
const STONE_FLOOR: Body = { low: 130, high: 1700, modes: 28, tilt: -3, ring: 0.009, damping: 0.3 };
const RUBBER_SOLE: Body = { low: 160, high: 8100, modes: 36, tilt: -2.3, ring: 0.003, damping: 0.56 };
const WOOD: Body = { low: 330, high: 7000, modes: 16, tilt: -2.5, ring: 0.007, damping: 1 };
const LATCH: Body = { low: 900, high: 12000, modes: 24, tilt: 1, ring: 0.004, damping: 0.25 };
const FURNITURE: Body = { low: 95, high: 7000, modes: 26, tilt: 0, ring: 0.014, damping: 0.6 };
const CHAIR_FRAME: Body = { low: 420, high: 6000, modes: 14, tilt: -4, ring: 0.007, damping: 0.6 };
const CUSHION: Body = { low: 70, high: 620, modes: 12, tilt: -4, ring: 0.012, damping: 0.6 };
const GROUND: Body = { low: 95, high: 700, modes: 12, tilt: -3.7, ring: 0.008, damping: 0.22 };
const BEAD: Body = { low: 1300, high: 6500, modes: 14, tilt: -1, ring: 0.007, damping: 0.6 };
const TIN: Body = { low: 380, high: 7600, modes: 15, tilt: -3, ring: 0.03, damping: 0.4 };
const CHESS_PIECE: Body = { low: 900, high: 3800, modes: 18, tilt: -1.5, ring: 0.009, damping: 0.7 };
const PING_PONG = [
  { hz: 870, share: 1, decay: 0.008 },
  { hz: 1090, share: 0.5, decay: 0.005 },
  { hz: 1270, share: 0.35, decay: 0.0045 },
  { hz: 1760, share: 0.55, decay: 0.006 },
  { hz: 3100, share: 0.12, decay: 0.002 },
  { hz: 9200, share: 0.08, decay: 0.0015 },
];
const QUARTER = [
  { hz: 1895, share: 0.6, decay: 0.014 },
  { hz: 3695, share: 0.9, decay: 0.012 },
  { hz: 4330, share: 0.25, decay: 0.01 },
  { hz: 5955, share: 1, decay: 0.012 },
  { hz: 7020, share: 0.8, decay: 0.012 },
  { hz: 8815, share: 0.5, decay: 0.006 },
  { hz: 9890, share: 0.25, decay: 0.006 },
  { hz: 12230, share: 0.3, decay: 0.005 },
];
const SHOP_BELL = [[1, 1, 0.098], [2.41, 0.62, 0.071], [3.89, 0.4, 0.048], [5.37, 0.22, 0.031]] as const;
const BIKE_BELL: Ring = { hz: 2350, partials: [1, 2.42, 4.17], split: 0.006, brightness: 0.65, ring: 0.2 };
const APPLE: Body = { low: 500, high: 11000, modes: 30, tilt: 1, ring: 0.004, damping: 0.5 };
const PAPER: Body = { low: 900, high: 13000, modes: 34, tilt: 2, ring: 0.0016, damping: 0.25 };

function addRing(out: Signal, random: Random, { hz, partials, split, brightness, ring }: Ring, at: number, gain: number, pitch = 1): void {
  partials.forEach((ratio, index) => {
    const partial = { gain: gain * brightness ** index * between(random, 0.7, 1), decay: ring / ratio ** 0.5, at, attack: 0.0004 };
    addMode(out, { ...partial, hz: hz * pitch * ratio });
    addMode(out, { ...partial, hz: hz * pitch * ratio * (1 + split), gain: partial.gain * 0.35 });
  });
  addImpact(out, random, LATCH, { at, gain: gain * 0.2, contact: 0.00005 });
}

function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function addBubble(out: Signal, hz: number, at: number, gain: number): void {
  addMode(out, { hz: hz * 1.7, fromHz: hz, glide: 0.028, gain, decay: 0.022, at, attack: 0.004 });
}

function addFriction(
  out: Signal,
  random: Random,
  { at, seconds, peak = 0.5, low, high, gain, grain }: {
    readonly at: number;
    readonly seconds: number;
    readonly peak?: number;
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
  const lift = Math.sqrt(SAMPLE_RATE / grain) * 1.6;
  for (let i = 0; i < length; i += 1) {
    const flutter = Math.min(2.2, Math.abs(roughness.process(random() * 2 - 1)) * lift);
    out[start + i]! += gain * getSwell((i + 0.5) / length, peak) ** 1.5 * (0.35 + flutter * 0.65) * next();
  }
}

function addCreak(
  out: Signal,
  random: Random,
  body: Body,
  { at, seconds, fromHz, toHz, gain }: {
    readonly at: number;
    readonly seconds: number;
    readonly fromHz: number;
    readonly toHz: number;
    readonly gain: number;
  },
): void {
  const place = random() * 0x100000000;
  let share = 0;
  while (share < 1) {
    const slip = gain * Math.sin(Math.PI * share) * between(random, 0.4, 1);
    addImpact(out, createRandom(place), body, { at: at + share * seconds, gain: slip, contact: 0.00009, pitch: between(random, 0.97, 1.03) });
    share += between(random, 0.75, 1.25) / (fromHz + (toHz - fromHz) * share) / seconds;
  }
}

function addSqueak(
  out: Signal,
  random: Random,
  { at, seconds, path, rough, overtones, gain }: {
    readonly at: number;
    readonly seconds: number;
    readonly path: readonly [number, number, number];
    readonly rough: number;
    readonly overtones: readonly number[];
    readonly gain: number;
  },
): void {
  const start = Math.round(at * SAMPLE_RATE);
  const length = Math.round(seconds * SAMPLE_RATE);
  const shares = overtones.map((share) => share * between(random, 0.5, 1));
  let phase = 0;
  let drift = 1;
  let grip = 1;
  let nextGrip = 1;
  for (let i = 0; i < length; i += 1) {
    const share = (i / length) * 2;
    const hz = share < 1 ? path[0] + (path[1] - path[0]) * share : path[1] + (path[2] - path[1]) * (share - 1);
    phase += (hz * drift) / SAMPLE_RATE;
    if (phase >= 1) {
      phase -= 1;
      drift = between(random, 1 - rough, 1 + rough);
      grip = nextGrip;
      nextGrip = between(random, 1 - rough * 4, 1);
    }
    const edge = Math.min(1, i / (0.006 * SAMPLE_RATE), (length - i) / (0.012 * SAMPLE_RATE));
    const wave = shares.reduce((sum, overtone, index) => sum + overtone * Math.sin(2 * Math.PI * (index + 1) * phase), 0);
    out[start + i]! += gain * edge * (grip + (nextGrip - grip) * phase) * wave;
  }
}

function addQuarter(out: Signal, random: Random, at: number, gain: number, pitch = 1): void {
  for (const { hz, share, decay } of QUARTER) addMode(out, { hz: hz * pitch, gain: gain * share * random() ** 1.5, decay, at, attack: 0.0003 });
  addImpact(out, random, LATCH, { at, gain: gain * 0.35, contact: 0.00005 });
}

function addPingPong(out: Signal, random: Random, { at, gain = 1, pitch, ring = 1 }: { readonly at: number; readonly gain?: number; readonly pitch: number; readonly ring?: number }): void {
  for (const { hz, share, decay } of PING_PONG) {
    addMode(out, { hz: hz * pitch, gain: 0.2 * gain * share * between(random, 0.6, 1), decay: decay * ring, at, attack: 0.0004 });
  }
}

function addCrackle(out: Signal, random: Random, { at, seconds, count, gain }: { readonly at: number; readonly seconds: number; readonly count: number; readonly gain: number }): void {
  for (let spark = 0; spark < count; spark += 1) {
    addImpact(out, random, PAPER, { at: at + seconds * random(), gain: gain * between(random, 0.15, 1) ** 2, contact: between(random, 0.00005, 0.0002), pitch: between(random, 0.5, 1.2) });
  }
}

function addJet(out: Signal, random: Random, { seconds, rise, fall, low, high, drift, gain }: { readonly seconds: number; readonly rise: number; readonly fall: number; readonly low: number; readonly high: number; readonly drift: number; readonly gain: number }): void {
  const next = createNoiseSource(random, low, high);
  const past = new Float32Array(64);
  for (let i = 0; i < Math.round(seconds * SAMPLE_RATE); i += 1) {
    const at = i / SAMPLE_RATE;
    const delay = 14 + drift * Math.sin((Math.PI * at) / seconds) ** 2;
    const whole = Math.floor(delay);
    const near = past[(i + 64 - whole) % 64]!;
    const echo = near + (past[(i + 63 - whole) % 64]! - near) * (delay - whole);
    past[i % 64] = next();
    out[i]! += gain * Math.sin((Math.PI / 2) * Math.min(1, at / rise, (seconds - at) / fall)) * (past[i % 64]! + echo * 0.4);
  }
}

function addPiano(out: Signal, midi: number, at: number, gain: number, decay: number, attack = 0.003): void {
  for (const [ratio, share, ring] of [[1, 1, 1], [2, 0.2, 0.55], [4, 0.07, 0.28], [7.2, 0.05, 0.1]] as const) {
    addMode(out, { hz: midiToHz(midi) * ratio, gain: gain * share, decay: decay * ring, attack, at });
  }
}

function addThud(out: Signal, at: number, hz: number, gain: number, decay: number): void {
  addMode(out, { hz, fromHz: hz * 1.55, glide: 0.018, gain, decay, attack: 0.005, at });
  addMode(out, { hz: hz * 2.7, gain: gain * 0.3, decay: decay * 0.5, attack: 0.004, at });
}

function softenEdge(phase: number, step: number): number {
  if (phase < step) return -((1 - phase / step) ** 2);
  if (phase > 1 - step) return (1 - (1 - phase) / step) ** 2;
  return 0;
}

function addBlare(out: Signal, { at, seconds, hz, toHz = hz, gain, bright }: { readonly at: number; readonly seconds: number; readonly hz: number; readonly toHz?: number; readonly gain: number; readonly bright: number }): void {
  const tone = createBiquad("lowpass", bright, 1.1);
  const start = Math.round(at * SAMPLE_RATE);
  const length = Math.min(Math.round(seconds * SAMPLE_RATE), out.length - start);
  let phase = 0.5;
  for (let i = 0; i < length; i += 1) {
    const time = i / SAMPLE_RATE;
    const step = (hz + (toHz - hz) * (i / length)) / SAMPLE_RATE;
    phase = (phase + step) % 1;
    const swell = Math.min(1, time / 0.004, (seconds - time) / 0.018) * (1 - 0.35 * (i / length));
    out[start + i]! += gain * swell * tone.process(2 * phase - 1 - softenEdge(phase, step));
  }
}

function addAlarmBell(out: Signal, random: Random, { at, seconds, gain }: { readonly at: number; readonly seconds: number; readonly gain: number }): void {
  for (let strike = at; strike < at + seconds; strike += between(random, 0.043, 0.05)) {
    const force = gain * between(random, 0.7, 1);
    for (const { hz, share, decay } of ALARM_BELL) addMode(out, { hz, gain: force * share, decay, attack: 0.0006, at: strike });
  }
}

function addPayout(out: Signal, random: Random, { at, seconds, count, gain }: { readonly at: number; readonly seconds: number; readonly count: number; readonly gain: number }): void {
  let handful = 1;
  for (let coin = 0; coin < count; coin += 1) {
    if (coin % 9 === 0) handful = between(random, 0.45, 1);
    const moment = at + seconds * ((coin + random() * 1.5) / count);
    const force = gain * handful * between(random, 0.25, 1) ** 1.5 * (coin > count * 0.75 ? (count - coin) / (count * 0.25) : 1);
    addQuarter(out, random, moment, force, between(random, 0.86, 1.16));
    addImpact(out, random, TIN, { at: moment, gain: force * 0.5, contact: 0.0002, pitch: between(random, 0.8, 1.4) });
  }
}

function addBounces(
  out: Signal,
  random: Random,
  bodies: readonly Body[],
  { at, gap, count, contact }: { readonly at: number; readonly gap: number; readonly count: number; readonly contact: number },
): void {
  let moment = at;
  for (let bounce = 0; bounce < count; bounce += 1) {
    const gain = 0.45 ** bounce * between(random, 0.8, 1.1);
    for (const body of bodies) addImpact(out, random, body, { at: moment, gain, contact, pitch: between(random, 0.93, 1.08) });
    moment += gap * 0.74 ** bounce * between(random, 0.85, 1.15);
  }
}

function renderKey(pitch: number, weight: number) {
  return (out: Signal, random: Random): void => {
    const own = pitch * between(random, 0.8, 1.25);
    const bottom = 0.00096 + between(random, 0.0021, 0.0055);
    const release = bottom + between(random, 0.041, 0.077);
    addImpact(out, random, KEYCAP, { at: 0.001, gain: between(random, 0.15, 0.46), contact: 0.000082, pitch: own });
    addImpact(out, random, LAPTOP_CASE, { at: 0.001, gain: 0.3, contact: 0.00019, pitch: own });
    addImpact(out, random, KEYCAP, { at: bottom, gain: between(random, 0.38, 0.95), contact: 0.000032, pitch: own });
    addImpact(out, random, LAPTOP_CASE, { at: bottom, gain: weight, contact: 0.00015, pitch: own });
    addNoise(out, random, { low: 2500, high: 11000, gain: 0.08, decay: 0.025, at: bottom });
    addImpact(out, random, LAPTOP_CASE, { at: release, gain: between(random, 0.016, 0.26), contact: 0.0002, pitch: own * 1.1 });
    addImpact(out, random, KEYCAP, { at: release + between(random, 0, 0.012), gain: between(random, 0.011, 0.3), contact: 0.000072, pitch: own });
  };
}

const ALARM_BELL = [
  { hz: 1240, share: 0.5, decay: 0.09 },
  { hz: 2310, share: 1, decay: 0.08 },
  { hz: 3420, share: 0.7, decay: 0.05 },
  { hz: 5180, share: 0.35, decay: 0.03 },
];
const SYNTH_VOICINGS = [
  [53, 57, 60, 64, 67],
  [50, 53, 57, 60, 64],
  [46, 53, 57, 62, 64],
  [48, 55, 58, 62, 63],
] as const;

export const SOUNDS = {
  key: { variants: 10, seconds: 0.15, level: -44.4, reach: 15, crowd: "keys", render: renderKey(1, 1) },
  keyWide: { variants: 5, seconds: 0.16, level: -42.8, reach: 15, crowd: "keys", render: renderKey(0.8, 1.4) },
  mouse: {
    variants: 5,
    seconds: 0.13,
    level: -49.5,
    reach: 11,
    echo: 0.15,
    crowd: "keys",
    render(out, random) {
      const pitch = between(random, 0.95, 1.05);
      const release = between(random, 0.075, 0.105);
      addImpact(out, random, MOUSE_SWITCH, { at: 0.001, contact: 0.00005, pitch });
      addImpact(out, random, LAPTOP_CASE, { at: 0.001, gain: 0.05, contact: 0.0001, pitch: 2 });
      addImpact(out, random, MOUSE_SWITCH, { at: release, gain: between(random, 0.35, 0.6), contact: 0.00005, pitch: pitch * 1.12 });
    },
  },
  button: {
    variants: 4,
    seconds: 0.1,
    level: -48,
    reach: 14,
    echo: 0.2,
    render(out, random) {
      const pitch = between(random, 0.96, 1.04);
      addMode(out, { hz: 520 * pitch, fromHz: 640 * pitch, glide: 0.006, gain: 0.1, decay: 0.009, attack: 0.0015 });
      addMode(out, { hz: 1300 * pitch, gain: 0.02, decay: 0.004, attack: 0.001 });
      addImpact(out, random, CUSHION, { at: 0.001, gain: 0.06, contact: 0.0004, pitch: 2 });
    },
  },
  stepWood: {
    variants: 8,
    seconds: 0.2,
    level: -57.3,
    reach: 17,
    echo: 0.46,
    crowd: "steps",
    render(out, random) {
      const pitch = between(random, 0.76, 1.1);
      addStrike(out, random, CARTOON_BOARD, 0.0019, 1, pitch);
      addStrike(out, random, CARTOON_BOARD, between(random, 0.035, 0.06), between(random, 0.01, 0.035), pitch);
    },
  },
  stepStone: {
    variants: 8,
    seconds: 0.2,
    level: -59.5,
    reach: 19,
    echo: 0.06,
    crowd: "steps",
    render(out, random) {
      const pitch = between(random, 0.88, 1.08);
      const toe = between(random, 0.05, 0.07);
      addImpact(out, random, STONE_FLOOR, { at: 0.002, gain: 0.14, contact: 0.0003, pitch });
      addImpact(out, random, RUBBER_SOLE, { at: 0.002, gain: 1.9, contact: 0.00009, pitch });
      addImpact(out, random, RUBBER_SOLE, { at: toe, gain: between(random, 0.1, 0.22), contact: 0.00008, pitch: pitch * 1.8 });
      addFriction(out, random, { at: 0.004, seconds: between(random, 0.05, 0.08), peak: 0.2, low: 1800, high: 5200, gain: 0.012, grain: 200 });
    },
  },
  stepGrass: {
    variants: 8,
    seconds: 0.2,
    level: -58,
    reach: 13,
    echo: 0,
    crowd: "steps",
    render(out, random) {
      const press = { low: 260, high: 1500, grain: 180 };
      addImpact(out, random, GROUND, { at: 0.002, gain: 0.05, contact: 0.0028, pitch: between(random, 0.7, 0.95) });
      addFriction(out, random, { ...press, at: 0, seconds: between(random, 0.09, 0.12), peak: 0.3, gain: 0.05 });
      addFriction(out, random, { ...press, at: between(random, 0.04, 0.06), seconds: between(random, 0.07, 0.1), peak: 0.4, gain: between(random, 0.015, 0.03) });
    },
  },
  stepWater: {
    variants: 8,
    seconds: 0.34,
    level: -54,
    reach: 15,
    echo: 0,
    crowd: "steps",
    render(out, random) {
      addFriction(out, random, { at: 0, seconds: between(random, 0.16, 0.22), peak: 0.25, low: 380, high: 2600, gain: 0.09, grain: 60 });
      for (let at = between(random, 0.03, 0.06); at < 0.24; at += between(random, 0.03, 0.08)) {
        const hz = between(random, 420, 980);
        addMode(out, { hz: hz * 1.9, fromHz: hz, glide: 0.04, gain: between(random, 0.01, 0.04), decay: 0.01, attack: 0.004, at });
      }
    },
  },
  sit: {
    variants: 3,
    seconds: 0.42,
    level: -48,
    reach: 13,
    echo: 0.3,
    render(out, random) {
      addFriction(out, random, { at: 0, seconds: between(random, 0.26, 0.32), peak: 0.3, low: 180, high: 2600, gain: 0.05, grain: 70 });
      addCreak(out, random, CHAIR_FRAME, { at: between(random, 0.1, 0.13), seconds: between(random, 0.09, 0.12), fromHz: 70, toHz: 40, gain: 0.16 });
    },
  },
  stand: {
    variants: 3,
    seconds: 0.32,
    level: -51,
    reach: 13,
    echo: 0.3,
    render(out, random) {
      addFriction(out, random, { at: 0, seconds: between(random, 0.2, 0.26), peak: 0.6, low: 260, high: 3000, gain: 0.05, grain: 80 });
      addCreak(out, random, CHAIR_FRAME, { at: between(random, 0.05, 0.07), seconds: between(random, 0.07, 0.09), fromHz: 40, toHz: 70, gain: 0.13 });
    },
  },
  doorOpen: {
    variants: 3,
    seconds: 0.42,
    level: -55,
    reach: 13,
    echo: 0.4,
    render(out, random) {
      addAir(out, random, { at: 0, seconds: between(random, 0.34, 0.4), peak: 0.28, hz: 620, sweep: 1.2, focus: 0.7, gain: 0.08 });
    },
  },
  doorClose: {
    variants: 3,
    seconds: 0.5,
    level: -55,
    reach: 13,
    echo: 0.4,
    render(out, random) {
      const seal = between(random, 0.2, 0.24);
      addAir(out, random, { at: 0, seconds: seal + 0.08, peak: 0.7, hz: 520, sweep: 1, focus: 0.7, gain: 0.3 });
      addImpact(out, random, CUSHION, { at: seal, gain: 0.03, contact: 0.0016 });
      addFriction(out, random, { at: seal - 0.01, seconds: 0.09, peak: 0.2, low: 300, high: 2400, gain: 0.02, grain: 90 });
    },
  },
  teleport: {
    variants: 1,
    seconds: 0.75,
    level: -47,
    reach: 24,
    echo: 0.5,
    render(out) {
      [1, 0.3, 0.1].forEach((share, index) => {
        const at = index * 0.15;
        for (const [ratio, part] of [[1, 1], [2, 0.16], [3, 0.05]] as const) {
          addMode(out, { hz: 980 * ratio, fromHz: 190 * ratio, glide: 0.1, gain: 0.09 * share * part, decay: 0.008, attack: 0.15, at });
          addMode(out, { hz: 1175 * ratio, fromHz: 520 * ratio, glide: 0.012, gain: 0.12 * share * part, decay: 0.028 / ratio, attack: 0.002, at: at + 0.165 });
        }
      });
    },
  },
  throw: {
    variants: 3,
    seconds: 0.32,
    level: -50,
    reach: 20,
    echo: 0.3,
    render(out, random) {
      addAir(out, random, { at: 0, seconds: 0.28, peak: 0.42, hz: between(random, 560, 680), sweep: 1.7, focus: 1.8, gain: 0.3 });
    },
  },
  bodyFall: {
    variants: 3,
    seconds: 0.5,
    level: -44,
    reach: 24,
    echo: 0.3,
    render(out, random) {
      const settle = between(random, 0.13, 0.17);
      addThud(out, 0.002, 76, 0.35, 0.04);
      addImpact(out, random, CUSHION, { at: 0.002, gain: 0.7, contact: 0.0012 });
      addThud(out, settle, 92, 0.14, 0.03);
      addImpact(out, random, CUSHION, { at: settle, gain: 0.35, contact: 0.0012, pitch: 1.25 });
      addFriction(out, random, { at: 0.02, seconds: 0.32, peak: 0.25, low: 300, high: 1700, gain: 0.018, grain: 60 });
    },
  },
  furnitureCrash: {
    variants: 3,
    seconds: 0.45,
    level: -45,
    reach: 26,
    echo: 0.4,
    render(out, random) {
      for (const [at, gain] of [[0.002, 1], [between(random, 0.1, 0.13), 0.42], [between(random, 0.18, 0.22), 0.2]] as const) {
        addImpact(out, random, FURNITURE, { at, gain, contact: 0.0007, pitch: between(random, 0.95, 1.15) });
        addImpact(out, random, WOOD, { at, gain: gain * 0.22, contact: 0.0003, pitch: between(random, 0.7, 0.85) });
      }
      addThud(out, 0.002, 98, 0.12, 0.028);
    },
  },
  bonk: {
    variants: 3,
    seconds: 0.8,
    level: -46,
    reach: 26,
    echo: 0.4,
    isTuned: true,
    render(out, random) {
      const pitch = between(random, 0.97, 1.03);
      addMode(out, { hz: 340 * pitch, fromHz: 450 * pitch, glide: 0.014, gain: 0.26, decay: 0.028, attack: 0.002 });
      addMode(out, { hz: 790 * pitch, gain: 0.06, decay: 0.01, attack: 0.001 });
      addThud(out, 0, 120, 0.12, 0.022);
      [76, 72, 79].forEach((midi, index) => addPiano(out, midi, 0.12 + index * 0.09, 0.055 * 0.8 ** index, 0.09, 0.006));
    },
  },
  error: {
    variants: 1,
    seconds: 0.6,
    level: -58,
    reach: 15,
    echo: 0.4,
    isTuned: true,
    render(out) {
      addPiano(out, 57, 0, 0.1, 0.05, 0.004);
      addPiano(out, 58, 0.004, 0.035, 0.04, 0.004);
      addPiano(out, 57, 0.14, 0.08, 0.07, 0.004);
      addPiano(out, 58, 0.144, 0.03, 0.05, 0.004);
    },
  },
  slotSpin: {
    variants: 1,
    seconds: 0.5,
    level: -47,
    reach: 20,
    echo: 0.3,
    render(out, random) {
      addThud(out, 0.002, 150, 0.1, 0.022);
      addImpact(out, random, LATCH, { at: 0.002, gain: 0.12, contact: 0.0003, pitch: 0.55 });
      [0.07, 0.115, 0.165, 0.225, 0.3].forEach((at, index) => addImpact(out, random, WOOD, { at, gain: 0.34 * 0.82 ** index, contact: 0.0002, pitch: 1.15 - index * 0.05 }));
    },
  },
  slotTick: {
    variants: 5,
    seconds: 0.07,
    level: -58,
    reach: 15,
    echo: 0.2,
    render(out, random) {
      addImpact(out, random, WOOD, { at: 0.001, contact: 0.00025, pitch: between(random, 0.85, 1.05) });
    },
  },
  slotJackpot: {
    variants: 1,
    seconds: 3.6,
    level: -36,
    reach: 32,
    echo: 0.15,
    isTuned: true,
    render(out, random) {
      [0, 0, 2, 2, 4, 4, 5, 5, 7, 7].forEach((shift, round) => {
        [72, 76, 79, 84].forEach((midi, note) => {
          const at = 0.002 + round * 0.2 + note * 0.05;
          for (const [octave, gain] of [[0, 0.06], [12, 0.035]] as const) addBlare(out, { at, seconds: 0.055, hz: midiToHz(midi + shift + octave), gain, bright: 6000 });
        });
        addBlare(out, { at: 0.002 + round * 0.2, seconds: 0.09, hz: midiToHz(36 + shift), gain: 0.065, bright: 900 });
        addThud(out, 0.002 + round * 0.2, 58, 0.1, 0.035);
        addNoise(out, random, { low: 6000, high: 13000, gain: 0.012, decay: 0.012, at: 0.102 + round * 0.2 });
      });
      for (const [at, seconds] of [[2.002, 0.08], [2.152, 0.08], [2.302, 0.5]] as const) {
        for (const midi of [48, 60, 67, 72, 76, 79, 84]) addBlare(out, { at, seconds, hz: midiToHz(midi), gain: 0.062, bright: 5200 });
        addThud(out, at, 58, 0.13, 0.05);
      }
      addNoise(out, random, { low: 4500, high: 13000, gain: 0.035, decay: 0.16, at: 2.302 });
      addPayout(out, random, { at: 0.8, seconds: 2.6, count: 110, gain: 0.15 });
      addAlarmBell(out, random, { at: 2.302, seconds: 0.75, gain: 0.042 });
    },
  },
  slotWin: {
    variants: 1,
    seconds: 1.1,
    level: -46,
    reach: 22,
    echo: 0.5,
    isTuned: true,
    render(out) {
      [72, 76, 79, 84].forEach((midi, index) => addPiano(out, midi, index * 0.085, 0.1, index === 3 ? 0.24 : 0.14));
    },
  },
  slotLose: {
    variants: 1,
    seconds: 0.6,
    level: -50,
    reach: 16,
    echo: 0.3,
    isTuned: true,
    render(out) {
      addPiano(out, 57, 0, 0.1, 0.07);
      addPiano(out, 52, 0.15, 0.1, 0.1);
    },
  },
  coffee: {
    variants: 2,
    seconds: 1.7,
    level: -48,
    reach: 13,
    echo: 0.4,
    render(out, random) {
      for (const [hz, gain] of [[200, 0.012], [300, 0.02], [350, 0.012], [400, 0.02], [450, 0.01]] as const) {
        addMode(out, { hz, gain, decay: 0.05, attack: 0.09, hold: 0.85 });
      }
      addFriction(out, random, { at: 0, seconds: 1.15, peak: 0.3, low: 220, high: 1500, gain: 0.03, grain: 100 });
      for (let at = 0.35; at < 1.4; at += between(random, 0.03, 0.07)) {
        addBubble(out, between(random, 420, 900), at, 0.06 * getSwell((at - 0.35) / 1.05, 0.5) * between(random, 0.4, 1));
      }
    },
  },
  steam: {
    variants: 3,
    seconds: 0.6,
    level: -49,
    reach: 13,
    echo: 0.4,
    render(out, random) {
      addImpact(out, random, LATCH, { at: 0.002, gain: 0.08, contact: 0.0001, pitch: 0.8 });
      addNoise(out, random, { low: 2200, high: 12000, gain: 0.2, decay: 0.035, at: 0.02, attack: 0.03 });
      addNoise(out, random, { low: 2600, high: 9000, gain: 0.025, decay: 0.12, at: 0.05, attack: 0.03 });
    },
  },
  paper: {
    variants: 4,
    seconds: 0.6,
    level: -51,
    reach: 11,
    echo: 0.2,
    render(out, random) {
      const down = between(random, 0.19, 0.23);
      addImpact(out, random, PAPER, { at: 0.01, gain: 0.3, contact: 0.00008 });
      addImpact(out, random, PAPER, { at: between(random, 0.07, 0.1), gain: 0.16, contact: 0.00008, pitch: 1.2 });
      addFriction(out, random, { at: 0, seconds: down, peak: 0.5, low: 700, high: 4500, gain: 0.05, grain: 50 });
      for (const [at, gain] of [[down, 1], [down + between(random, 0.11, 0.14), 0.5]] as const) {
        addImpact(out, random, PAPER, { at, gain: 0.5 * gain, contact: 0.0002, pitch: 0.6 });
        addImpact(out, random, WOOD, { at, gain: 0.12 * gain, contact: 0.0007 });
      }
    },
  },
  page: {
    variants: 4,
    seconds: 0.5,
    level: -52,
    reach: 11,
    echo: 0.2,
    render(out, random) {
      const lift = between(random, 0.06, 0.08);
      const landing = lift + between(random, 0.11, 0.17);
      addImpact(out, random, PAPER, { at: lift - between(random, 0.015, 0.05), gain: 0.12, contact: 0.00005, pitch: 1.3 });
      addImpact(out, random, PAPER, { at: lift, gain: between(random, 0.6, 0.9), contact: 0.00005, pitch: 1.15 });
      addFriction(out, random, { at: 0, seconds: landing + 0.02, peak: 0.6, low: 900, high: 6000, gain: 0.075, grain: 60 });
      addImpact(out, random, PAPER, { at: landing, gain: 1, contact: 0.00008, pitch: 0.85 });
      addFriction(out, random, { at: landing, seconds: between(random, 0.08, 0.12), peak: 0.2, low: 900, high: 5000, gain: 0.11, grain: 80 });
    },
  },
  leaves: {
    variants: 4,
    seconds: 0.6,
    level: -57,
    reach: 11,
    echo: 0.2,
    render(out, random) {
      const back = between(random, 0.22, 0.28);
      for (const [at, seconds, weight] of [[0, 0.2, 1], [back, 0.17, 0.6]] as const) {
        addFriction(out, random, { at, seconds, peak: 0.5, low: 1200, high: 5200, gain: 0.025 * weight, grain: 32 });
        addFriction(out, random, { at: at + between(random, 0.02, 0.06), seconds: 0.09, peak: 0.3, low: 240, high: 1200, gain: 0.04 * weight, grain: 60 });
        for (let leaf = 0; leaf < 3; leaf += 1) {
          addImpact(out, random, PAPER, { at: at + seconds * between(random, 0.1, 0.9), gain: weight * 0.08 * random() ** 2, contact: 0.00015, pitch: between(random, 0.6, 1) });
        }
      }
    },
  },
  lampOn: {
    variants: 3,
    seconds: 0.12,
    level: -50,
    reach: 13,
    echo: 0.3,
    render(out, random) {
      const snap = between(random, 0.02, 0.026);
      addImpact(out, random, SWITCH, { at: 0.001, gain: 0.05, contact: 0.0001, pitch: 0.8 });
      addImpact(out, random, SWITCH, { at: snap, gain: 0.25, contact: 0.00008, pitch: 0.85 });
      addImpact(out, random, WOOD, { at: snap, gain: 0.3, contact: 0.0003, pitch: 1.1 });
    },
  },
  lampOff: {
    variants: 3,
    seconds: 0.12,
    level: -52,
    reach: 13,
    echo: 0.3,
    render(out, random) {
      const snap = between(random, 0.028, 0.034);
      addImpact(out, random, SWITCH, { at: 0.001, gain: 0.08, contact: 0.0001, pitch: 0.7 });
      addImpact(out, random, SWITCH, { at: snap, gain: 0.2, contact: 0.00011, pitch: 0.65 });
      addImpact(out, random, WOOD, { at: snap, gain: 0.4, contact: 0.0004, pitch: 0.85 });
    },
  },
  marker: {
    variants: 4,
    seconds: 0.62,
    level: -58,
    reach: 11,
    echo: 0.2,
    render(out, random) {
      const paths = [[3900, 2700, 1500], [2100, 2700, 3000], [3200, 3150, 2900], [2900, 3600, 2300]] as const;
      const first = Math.floor(random() * paths.length);
      let at = 0.004;
      for (const [stroke, weight] of [1, 0.45, 0.8].entries()) {
        const seconds = (stroke === 1 ? 0.5 : 1) * between(random, 0.065, 0.1);
        addImpact(out, random, GROUND, { at, gain: 0.004 * weight, contact: 0.0012 });
        addSqueak(out, random, { at, seconds, path: paths[(first + stroke) % paths.length]!, rough: 0.06, overtones: [0.6, 1, 0.55, 0.4], gain: 0.02 * weight });
        addFriction(out, random, { at, seconds: seconds * 1.15, peak: 0.35, low: 2200, high: 12000, gain: 0.009 * weight, grain: 150 });
        at += seconds + (stroke === 1 ? 0.12 : 0.04) * between(random, 0.7, 1.3);
      }
    },
  },
  coin: {
    variants: 4,
    seconds: 0.56,
    level: -47,
    reach: 15,
    echo: 0.4,
    render(out, random) {
      for (const [at, gain] of [[0.002, 0.8], [0.036, 1], [0.05, 0.6], [0.098, 0.4]] as const) addQuarter(out, random, at * between(random, 0.93, 1.07), gain * 0.2);
      [659.25, 783.99, 987.77, 1318.51].forEach((hz, index) => {
        const hold = index === 3 ? 0.06 : 0.03;
        for (const overtone of [1, 3, 5]) {
          addMode(out, { hz: hz * overtone, gain: 0.035 / overtone ** 1.6, decay: index === 3 ? 0.04 : 0.008, attack: 0.004, hold, at: 0.13 + index * 0.055 });
        }
      });
    },
  },
  laser: {
    variants: 4,
    seconds: 0.18,
    level: -47,
    reach: 13,
    echo: 0.4,
    render(out, random) {
      const pitch = between(random, 0.93, 1.07);
      for (let overtone = 1; overtone <= 7; overtone += 1) {
        addMode(out, { hz: 230 * pitch * overtone, fromHz: 1700 * pitch * overtone, glide: 0.03, gain: 0.2 / overtone ** 1.25, decay: 0.035, hold: 0.03, attack: 0.002 });
      }
    },
  },
  paddle: {
    variants: 6,
    seconds: 0.09,
    level: -48,
    reach: 13,
    echo: 0.4,
    render(out, random) {
      addPingPong(out, random, { at: 0.001, pitch: between(random, 0.94, 1.06) });
    },
  },
  rally: {
    variants: 3,
    seconds: 1.1,
    level: -48,
    reach: 13,
    echo: 0.4,
    render(out, random) {
      let at = 0.002;
      for (let hit = 0; hit < 3; hit += 1) {
        addPingPong(out, random, { at, pitch: between(random, 0.95, 1.05) });
        addPingPong(out, random, { at: at + between(random, 0.15, 0.18), gain: 0.5, pitch: between(random, 1.3, 1.38), ring: 0.6 });
        at += between(random, 0.36, 0.42);
      }
    },
  },
  bubbles: {
    variants: 4,
    seconds: 0.9,
    level: -50,
    reach: 13,
    echo: 0.3,
    render(out, random) {
      for (let at = 0.004; at < 0.72; at += between(random, 0.035, 0.115)) {
        const hz = between(random, 480, 880);
        const size = 600 / hz;
        addMode(out, { hz: hz * 2.6, fromHz: hz, glide: 0.055 * size, gain: 0.1 * between(random, 0.25, 1), decay: 0.007, attack: 0.005, hold: 0.018 * size, at });
      }
    },
  },
  fireLight: {
    variants: 3,
    seconds: 1,
    level: -49,
    reach: 15,
    echo: 0.4,
    render(out, random) {
      addFriction(out, random, { at: 0, seconds: 0.11, peak: 0.75, low: 1800, high: 9000, gain: 0.2, grain: 200 });
      addFriction(out, random, { at: 0.06, seconds: 0.5, peak: 0.2, low: 110, high: 700, gain: 0.09, grain: 26 });
      addFriction(out, random, { at: 0.05, seconds: 0.12, peak: 0.3, low: 400, high: 5000, gain: 0.2, grain: 40 });
      addCrackle(out, random, { at: 0.16, seconds: 0.72, count: 7, gain: 0.35 });
    },
  },
  fireOut: {
    variants: 3,
    seconds: 0.8,
    level: -52,
    reach: 15,
    echo: 0.4,
    render(out, random) {
      addFriction(out, random, { at: 0, seconds: 0.4, peak: 0.15, low: 160, high: 1300, gain: 0.08, grain: 40 });
      addCrackle(out, random, { at: 0.14, seconds: 0.18, count: 3, gain: 0.3 });
      addCrackle(out, random, { at: 0.36, seconds: 0.36, count: 2, gain: 0.12 });
    },
  },
  chess: {
    variants: 5,
    seconds: 0.14,
    level: -50,
    reach: 13,
    echo: 0.3,
    render(out, random) {
      const pitch = between(random, 0.94, 1.06);
      addImpact(out, random, CHESS_PIECE, { at: 0.001, contact: 0.00014, pitch });
      addImpact(out, random, CHESS_PIECE, { at: between(random, 0.006, 0.01), gain: 0.6, contact: 0.0002, pitch: pitch * 0.92 });
      addImpact(out, random, WOOD, { at: 0.002, gain: 0.5, contact: 0.0007, pitch: 0.7 });
    },
  },
  vending: {
    variants: 2,
    seconds: 1.5,
    level: -35.5,
    reach: 18,
    render(out, random) {
      addImpact(out, random, SWITCH, { at: 0.002, gain: 0.2, contact: 0.0001, pitch: 0.8 });
      addCreak(out, random, CHAIR_FRAME, { at: 0.08, seconds: 0.62, fromHz: 34, toHz: 58, gain: 0.16 });
      addBounces(out, random, [TIN, FURNITURE], { at: 0.78, gap: 0.16, count: 5, contact: 0.0002 });
    },
  },
  synth: {
    variants: SYNTH_VOICINGS.length,
    seconds: 1.5,
    level: -47,
    reach: 15,
    echo: 0.7,
    isTuned: true,
    render(out, random, variant) {
      SYNTH_VOICINGS[variant]!.forEach((midi, index) => {
        const hz = midiToHz(midi);
        const gain = between(random, 0.07, 0.1);
        for (const [ratio, share, decay] of [[1, 1, 0.42], [2, 0.22, 0.22], [3, 0.1, 0.12], [4, 0.05, 0.08], [7.2, 0.05, 0.03]] as const) {
          addMode(out, { hz: hz * ratio, gain: gain * share, decay, attack: 0.003, at: index * 0.013 });
        }
      });
    },
  },
  hit: {
    variants: 1,
    seconds: 0.5,
    level: -48,
    reach: 13,
    echo: 0.4,
    isTuned: true,
    render(out) {
      for (const [midi, at, gain] of [[69, 0, 0.8], [76, 0.03, 1]] as const) {
        for (const [ratio, share, decay] of [[1, 1, 0.1], [2, 0.2, 0.06], [4, 0.08, 0.03], [7.2, 0.06, 0.012]] as const) {
          addMode(out, { hz: midiToHz(midi) * ratio, gain: 0.1 * gain * share, decay, attack: 0.002, at });
        }
      }
    },
  },
  miss: {
    variants: 3,
    seconds: 0.14,
    level: -50,
    reach: 13,
    echo: 0.3,
    render(out, random) {
      for (const [hz, share, decay] of [[165, 1, 0.02], [330, 0.45, 0.014], [495, 0.2, 0.01], [1190, 0.05, 0.005]] as const) {
        addMode(out, { hz: hz * between(random, 0.985, 1.015), gain: 0.1 * share, decay, attack: 0.002 });
      }
      addImpact(out, random, CUSHION, { at: 0.001, gain: 0.05, contact: 0.0008, pitch: 1.6 });
    },
  },
  mop: {
    variants: 6,
    seconds: 0.36,
    level: -54,
    reach: 11,
    echo: 0.2,
    rest: 0.32,
    render(out, random, variant) {
      const isBack = variant % 2 === 1;
      const seconds = between(random, 0.29, 0.34);
      addAir(out, random, { at: 0, seconds, peak: isBack ? 0.6 : 0.35, hz: isBack ? 760 : 1150, sweep: 1.3, focus: 1.4, gain: 0.16 });
      addFriction(out, random, { at: 0.03, seconds: seconds - 0.05, peak: isBack ? 0.65 : 0.3, low: 1800, high: 5200, gain: 0.012, grain: 28 });
      for (let drop = 0; drop < 3; drop += 1) {
        const hz = between(random, 420, 760);
        addMode(out, { hz: hz * 2.2, fromHz: hz, glide: 0.05, gain: between(random, 0.015, 0.05), decay: 0.007, attack: 0.005, hold: 0.014, at: seconds * between(random, 0.15, 0.85) });
      }
    },
  },
  spray: {
    variants: 6,
    seconds: 0.36,
    level: -54,
    reach: 13,
    echo: 0.2,
    rest: 0.18,
    render(out, random, variant) {
      addJet(out, random, { seconds: 0.36, rise: 0.05, fall: 0.16, low: 1700, high: 7000, drift: variant % 2 === 0 ? 12 : -7, gain: 0.1 });
      if (variant % 3 !== 0) return;
      const at = between(random, 0.05, 0.14);
      addImpact(out, random, BEAD, { at, gain: 0.5, contact: 0.00008 });
      addImpact(out, random, BEAD, { at: at + between(random, 0.05, 0.09), gain: 0.2, contact: 0.00008, pitch: 1.1 });
    },
  },
  shopBell: {
    variants: 3,
    seconds: 1.4,
    level: -41,
    reach: 18,
    echo: 0.4,
    render(out, random) {
      for (const [at, gain] of [[0, 1], [0.11, 0.55], [0.2, 0.7], [0.34, 0.34], [0.45, 0.2]] as const) {
        const hz = 1870 * between(random, 0.997, 1.003);
        for (const [ratio, share, decay] of SHOP_BELL) addMode(out, { hz: hz * ratio, gain: 0.05 * gain * share, decay, attack: 0.002, at });
      }
    },
  },
  bikeBell: {
    variants: 3,
    seconds: 1,
    level: -40,
    reach: 24,
    echo: 0.3,
    render(out, random) {
      for (const at of [0.002, 0.19]) {
        for (let tap = 0; tap < 4; tap += 1) addRing(out, random, { ...BIKE_BELL, hz: 2050, brightness: 0.45, ring: 0.13 }, at + tap * between(random, 0.026, 0.03), 0.2 * 0.7 ** tap);
      }
    },
  },
  whistle: {
    variants: 3,
    seconds: 1,
    level: -30,
    reach: 40,
    echo: 0.5,
    render(out, random) {
      const pitch = between(random, 0.96, 1.04);
      for (const [at, fromHz, hz, hold] of [[0.01, 1450, 2650, 0.1], [0.26, 2850, 1700, 0.3]] as const) {
        for (const [ratio, share] of [[1, 1], [2.01, 0.07]] as const) addMode(out, { hz: hz * pitch * ratio, fromHz: fromHz * pitch * ratio, glide: hold * 0.5, gain: 0.2 * share, decay: 0.03, attack: 0.018, hold, at });
        addAir(out, random, { at, seconds: hold + 0.06, peak: 0.5, hz: 2600, sweep: 1.1, focus: 1.4, gain: 0.02 });
      }
    },
  },
  bite: {
    variants: 4,
    seconds: 0.6,
    level: -46,
    reach: 10,
    echo: 0.1,
    render(out, random) {
      let at = 0.24;
      for (const gain of [0.5, 1, 0.55, 0.7, 0.3]) {
        for (let crack = 0; crack < 6; crack += 1) {
          addImpact(out, random, APPLE, { at: at + 0.022 * random() ** 1.5, gain: gain * between(random, 0.1, 1) ** 2, contact: between(random, 0.00005, 0.00015), pitch: between(random, 0.6, 1.05) });
        }
        addMode(out, { hz: between(random, 260, 420), gain: 0.012 * gain, decay: 0.007, at });
        at += between(random, 0.035, 0.07);
      }
    },
  },
  ballKnock: {
    variants: 4,
    seconds: 0.25,
    level: -42,
    reach: 18,
    echo: 0.4,
    render(out, random) {
      const pitch = between(random, 0.95, 1.05);
      addMode(out, { hz: 132 * pitch, fromHz: 180 * pitch, glide: 0.014, gain: 0.3, decay: 0.026, attack: 0.0025 });
      addMode(out, { hz: 405 * pitch, gain: 0.09, decay: 0.015, attack: 0.0015 });
      addMode(out, { hz: 790 * pitch, gain: 0.035, decay: 0.009, attack: 0.001 });
      addMode(out, { hz: 1650 * pitch, gain: 0.012, decay: 0.003 });
    },
  },
  jump: {
    variants: 3,
    seconds: 0.26,
    level: -50,
    reach: 15,
    echo: 0.2,
    render(out, random) {
      const pitch = between(random, 0.94, 1.06);
      addMode(out, { hz: 330 * pitch, fromHz: 170 * pitch, glide: 0.05, gain: 0.2, decay: 0.028, attack: 0.03, hold: 0.02 });
      addMode(out, { hz: 660 * pitch, fromHz: 340 * pitch, glide: 0.05, gain: 0.03, decay: 0.02, attack: 0.03, hold: 0.02 });
    },
  },
  trick: {
    variants: 3,
    seconds: 1.05,
    level: -46,
    reach: 24,
    echo: 0.3,
    render(out, random) {
      addImpact(out, random, WOOD, { at: 0.002, gain: 1, contact: 0.0002, pitch: 0.8 });
      addThud(out, 0.002, 165, 0.05, 0.016);
      const land = 0.72;
      for (const [at, gain] of [[land, 1], [land + between(random, 0.03, 0.05), 0.6]] as const) {
        addImpact(out, random, FURNITURE, { at, gain: gain * 0.8, contact: 0.0006, pitch: between(random, 1, 1.15) });
        addImpact(out, random, WOOD, { at, gain: gain * 0.3, contact: 0.0003, pitch: 0.7 });
      }
      addFriction(out, random, { at: land + 0.05, seconds: 0.26, peak: 0.15, low: 250, high: 1500, gain: 0.02, grain: 45 });
    },
  },
  needleDrop: {
    variants: 3,
    seconds: 0.2,
    level: -50,
    reach: 15,
    echo: 0.3,
    render(out, random) {
      addMode(out, { hz: 46, fromHz: 122, glide: 0.031, gain: 0.052, decay: 0.01, attack: 0.002 });
      addNoise(out, random, { low: 1900, high: 2900, gain: 0.0035, decay: 0.0016, attack: 0.0006 });
      for (const at of [0.028, 0.085]) {
        const hz = between(random, 1850, 2750);
        addNoise(out, random, { low: hz * 0.83, high: hz * 1.2, gain: 0.0015, decay: 0.0009, attack: 0.0005, at });
      }
    },
  },
  needleLift: {
    variants: 3,
    seconds: 0.1,
    level: -56,
    reach: 15,
    echo: 0.3,
    render(out, random) {
      addNoise(out, random, { low: 1700, high: 2700, gain: 0.0033, decay: 0.0018, attack: 0.0006 });
      addMode(out, { hz: 180, fromHz: 340, glide: 0.0125, gain: 0.024, decay: 0.004, attack: 0.001 });
      addMode(out, { hz: 62, fromHz: 112, glide: 0.018, gain: 0.02, decay: 0.0055, attack: 0.002, at: 0.038 });
    },
  },
  thunder: {
    variants: 3,
    seconds: 6.5,
    level: -50,
    bus: "weather",
    echo: 0,
    reach: 400,
    render(out, random) {
      let crack = 0.02;
      for (let clap = 0; clap < 6; clap += 1) {
        addNoise(out, random, { low: 60, high: between(random, 350, 800), gain: 0.3 * 0.75 ** clap, attack: 0.012, decay: between(random, 0.05, 0.12), at: crack });
        crack += between(random, 0.05, 0.16);
      }
      let at = 0.3;
      while (at < 4.2) {
        addNoise(out, random, { low: 38, high: between(random, 90, 220), gain: between(random, 0.12, 0.45) * Math.exp(-at / 1.9), attack: between(random, 0.08, 0.25), decay: between(random, 0.25, 0.6), at });
        at += between(random, 0.18, 0.5);
      }
      filter(out, "lowpass", 900);
      fadeEdges(out, 0.01, 0.6);
    },
  },
  bird: {
    variants: 7,
    seconds: 1.3,
    level: -41,
    bus: "weather",
    echo: 0,
    reach: 60,
    render(out, random) {
      const base = between(random, 2300, 3300);
      const notes = 2 + Math.floor(random() * 3);
      const isRising = random() < 0.5;
      let at = 0.01;
      for (let note = 0; note < notes; note += 1) {
        const hz = base * between(random, 0.88, 1.14);
        const bend = between(random, 1.12, 1.35);
        addMode(out, { hz: isRising ? hz * bend : hz, fromHz: isRising ? hz : hz * bend, glide: 0.03, decay: between(random, 0.016, 0.034), at, attack: 0.018, gain: 0.2 * between(random, 0.5, 1) });
        at += between(random, 0.1, 0.22);
      }
    },
  },
  cricket: {
    variants: 6,
    seconds: 0.4,
    level: -48,
    bus: "weather",
    echo: 0,
    reach: 60,
    render(out, random, variant) {
      const hz = variant % 2 === 0 ? between(random, 4170, 4380) : between(random, 3970, 4150);
      const beat = between(random, 36, 56);
      const pulse = between(random, 0.028, 0.042);
      const step = pulse + between(random, 0.022, 0.036);
      const count = variant < 3 ? 3 : 4;
      for (let index = 0; index < count; index += 1) {
        const gain = index === 0 || index === count - 1 ? 0.84 : 1;
        const shape = { decay: pulse * 0.12, attack: pulse * 0.34, at: index * step };
        addMode(out, { ...shape, hz, gain: 0.072 * gain });
        addMode(out, { ...shape, hz: hz + beat, gain: 0.028 * gain });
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
