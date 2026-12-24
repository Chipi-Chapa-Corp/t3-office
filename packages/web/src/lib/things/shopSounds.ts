import { hiss, ringOf, tone } from "../homes/fittings/rings.ts";

const SEMITONE = 2 ** (1 / 12);
const MIDDLE_C = 261.63;
const note = (steps: number) => MIDDLE_C * SEMITONE ** steps;
const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12] as const;
const ODE_TO_JOY = [4, 4, 5, 7, 7, 5, 4, 2, 0] as const;
const WALTZ = [[7, 0, 2], [12, 2, 1], [16, 3, 2], [14, 5, 1], [12, 6, 2], [9, 8, 1], [7, 9, 3], [4, 12, 2], [9, 14, 1], [7, 15, 2], [5, 17, 1], [4, 18, 3]] as const;
const WALTZ_BEAT = 0.27;
const BASS = [0, 5, 0, 7, 0, 7, 0] as const;

export const KA_CHING = ringOf(
  [tone(190, 0.16, 0.08, { shape: "triangle", to: 120 }), tone(2093, 0.13, 1.1, { after: 0.09 }), tone(3136, 0.08, 0.8, { after: 0.09 }), tone(5274, 0.03, 0.3, { after: 0.1 })],
  [hiss(6200, 0.09, 0.05, { after: 0.16, width: 4 }), hiss(7400, 0.07, 0.05, { after: 0.21, width: 4 }), hiss(5600, 0.05, 0.06, { after: 0.29, width: 4 }), hiss(500, 0.12, 0.14, { after: 2.55 })],
);

export const clicksAt = (moments: readonly number[], pitch: number) => ringOf([], moments.map((after, i) => hiss(pitch, 0.1 - (0.05 * i) / moments.length, 0.022, { after, width: 3 })));

export const chainOf = (ticks: readonly number[], bellAt: number) =>
  ringOf(
    [tone(2350, 0.09, 0.9, { after: bellAt }), tone(3520, 0.05, 0.6, { after: bellAt }), tone(2350, 0.09, 1.1, { after: bellAt + 0.16 }), tone(3520, 0.05, 0.7, { after: bellAt + 0.16 })],
    [hiss(1500, 0.05, 1.6, { width: 0.7 }), ...ticks.map((after) => hiss(3300, 0.06, 0.02, { after, width: 3 }))],
  );

export const GRAMOPHONE = ringOf(
  [
    ...WALTZ.map(([steps, beat, long]) => tone(note(steps + 12), 0.055, long * WALTZ_BEAT + 0.12, { after: 0.4 + beat * WALTZ_BEAT, shape: "triangle" })),
    ...WALTZ.map(([steps, beat, long]) => tone(note(steps + 12) * 1.006, 0.02, long * WALTZ_BEAT, { after: 0.4 + beat * WALTZ_BEAT, shape: "sawtooth" })),
    ...BASS.flatMap((steps, bar) => [0, 1, 2].map((beat) => tone(note(beat ? steps + 4 + beat : steps - 5), 0.035, 0.2, { after: 0.4 + (bar * 3 + beat) * WALTZ_BEAT, shape: "triangle" }))),
  ],
  [hiss(4200, 0.02, 7), ...Array.from({ length: 26 }, (_, i) => hiss(5200, 0.05, 0.012, { after: i * 0.26 + ((i * 7) % 5) * 0.03, width: 2 }))],
);

export const CONCERT_PITCH = ringOf([tone(440, 0.2, 4.4), tone(440.6, 0.1, 3.6), tone(2756, 0.05, 0.4)], [hiss(2600, 0.07, 0.02)]);

export const DRAWER_NOTES = ODE_TO_JOY.map((steps) =>
  ringOf([tone(note(steps + 12), 0.15, 0.9), tone(note(steps + 24), 0.05, 0.4), tone(note(steps + 12) * 3.9, 0.025, 0.12)], [hiss(800, 0.06, 0.2)]),
);

export const TICK = ringOf([tone(1500, 0.05, 0.03, { shape: "triangle", to: 900 })], [hiss(2600, 0.06, 0.02, { width: 2 })]);
export const FIRST_BEAT = ringOf([tone(2637, 0.09, 0.35), tone(1500, 0.05, 0.03, { shape: "triangle", to: 900 })]);
export const PENDULUM = [ringOf([tone(620, 0.035, 0.04, { shape: "triangle", to: 420 })]), ringOf([tone(500, 0.03, 0.05, { shape: "triangle", to: 340 })])] as const;

export const strikesOf = (hour: number) =>
  ringOf(Array.from({ length: Math.floor(hour) % 12 || 12 }, (_, i) => [tone(392, 0.16, 2.4, { after: i * 1.25 }), tone(987, 0.06, 1.4, { after: i * 1.25 }), tone(1640, 0.03, 0.7, { after: i * 1.25 }), tone(197, 0.07, 1.8, { after: i * 1.25 })]).flat());

export const DRUMS = {
  kick: ringOf([tone(130, 0.55, 0.28, { to: 42 })], [hiss(2400, 0.06, 0.015)]),
  snare: ringOf([tone(230, 0.2, 0.12, { to: 160, shape: "triangle" })], [hiss(3400, 0.3, 0.17, { width: 0.5 })]),
  high: ringOf([tone(260, 0.35, 0.3, { to: 165 })], [hiss(1800, 0.06, 0.02)]),
  middle: ringOf([tone(200, 0.38, 0.34, { to: 124 })], [hiss(1600, 0.06, 0.02)]),
  floor: ringOf([tone(140, 0.42, 0.42, { to: 84 })], [hiss(1300, 0.06, 0.02)]),
  crash: ringOf([tone(3140, 0.02, 1.1, { shape: "square" })], [hiss(7600, 0.26, 1.7, { width: 0.4 }), hiss(4300, 0.1, 0.9, { width: 0.8 })]),
  ride: ringOf([tone(4180, 0.025, 0.7, { shape: "square" }), tone(5230, 0.03, 0.9)], [hiss(9000, 0.09, 0.45, { width: 1.2 })]),
} as const;

const WHISTLE = [659, 784, 988].flatMap((pitch) => [tone(pitch, 0.05, 0.5, { shape: "triangle", to: pitch * 0.97 }), tone(pitch, 0.05, 0.9, { after: 0.55, shape: "triangle", to: pitch * 0.95 })]);
const puff = (i: number, after: number) => hiss(i % 2 ? 1500 : 1100, 0.07, 0.09, { after });

export const trainOf = (puffs: number, apart: number) => ringOf(WHISTLE, Array.from({ length: puffs }, (_, i) => puff(i, 1.2 + i * apart)));

const TUMBLE = [[0, 420], [0.17, 610], [0.31, 350], [0.42, 760], [0.6, 480], [0.67, 900], [0.75, 300]] as const;
export const derailedAfter = (seconds: number) =>
  ringOf(
    [...WHISTLE.slice(0, 5), ...TUMBLE.map(([after, pitch]) => tone(pitch, 0.13, 0.09, { after: seconds + after, shape: "triangle", to: pitch * 0.7 })), tone(2350, 0.05, 0.8, { after: seconds + 0.44 })],
    [...Array.from({ length: 34 }, (_, i) => puff(i, 0.6 + (seconds - 0.6) * ((i + 1) / 34) ** 0.6)), ...TUMBLE.map(([after]) => hiss(2300, 0.12, 0.04, { after: seconds + after })), hiss(700, 0.05, 1.6, { after: seconds + 0.9, width: 0.6 })],
  );
export const PUT_ON_RAILS = ringOf([0, 0.13, 0.62, 0.7].map((after, i) => tone(520 + i * 90, 0.09, 0.07, { after, shape: "triangle", to: 380 })), [hiss(3100, 0.07, 0.03, { after: 0.7 })]);

export const HANG_UP = ringOf([tone(1568, 0.05, 0.7, { after: 0.42 }), tone(2093, 0.03, 0.5, { after: 0.44 })], [hiss(1500, 0.13, 0.03, { after: 0.38, width: 2 }), hiss(900, 0.1, 0.04, { after: 0.44 })]);
export const ENGAGED = ringOf([0, 1, 2, 3].map((i) => tone(425, 0.05, 0.42, { after: 0.5 + i * 0.8, shape: "triangle" })), [hiss(1700, 0.09, 0.03, { width: 2 })]);
export const FOR_SERVICE = ringOf([tone(2637, 0.16, 1.8), tone(2650, 0.08, 1.5), tone(5290, 0.05, 0.7), tone(7100, 0.02, 0.3)], [hiss(4200, 0.07, 0.015)]);

export const CLASP = [ringOf([tone(1800, 0.06, 0.12, { to: 1500 }), tone(2700, 0.04, 0.2)], [hiss(500, 0.08, 0.16, { after: 0.12 })]), ringOf([tone(2300, 0.07, 0.16, { after: 0.35 }), tone(3400, 0.04, 0.22, { after: 0.35 })])] as const;
export const FIZZ = ringOf([tone(520, 0.05, 0.6, { to: 980 })], [hiss(900, 0.09, 0.7, { width: 0.7 }), hiss(6800, 0.09, 1.5, { after: 0.5, width: 0.6 })]);
export const STEAM = ringOf([tone(1870, 0.03, 0.2, { after: 1.5 }), tone(2800, 0.02, 0.15, { after: 1.5 })], [hiss(3600, 0.14, 1.3, { width: 0.5 }), hiss(700, 0.05, 1.1, { after: 0.1 })]);
export const SCOOP = ringOf([tone(300, 0.06, 0.16, { to: 210, shape: "triangle" }), tone(1900, 0.03, 0.1, { after: 0.55 })], [hiss(1200, 0.12, 0.42, { width: 0.6 }), hiss(700, 0.1, 0.08, { after: 0.5 })]);
export const POPPING = ringOf(
  Array.from({ length: 15 }, (_, i) => tone(420 + ((i * 97) % 260), 0.11, 0.05, { after: i * 0.085 + ((i * 5) % 7) * 0.013, to: 900 })),
  [hiss(2600, 0.03, 1.6)],
);
export const JINGLE = ringOf(MAJOR.slice(0, 6).flatMap((steps, i) => [tone(note(steps + 36), 0.06, 0.5, { after: i * 0.09 }), tone(note(steps + 36) * 1.47, 0.03, 0.3, { after: i * 0.09 + 0.02 })]));
