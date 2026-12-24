import { hiss, type Ring, ringOf, tone, varied } from "../audio/rings.ts";
import type { Material } from "./goodKinds.ts";
import { TOUCHES } from "./touches.ts";

const RALLY_SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24] as const;
const CATCH_NOTE = 523.25;
const LONG_SHOT_NOTES = [784, 1047, 1319, 1568] as const;

const between = (from: number, to: number): number => from + Math.random() * (to - from);
const times = <Part>(count: number, make: (i: number) => Part): Part[] => Array.from({ length: count }, (_, i) => make(i));

export const SCRAPE = varied(() => ringOf([], [hiss(between(3100, 4000), 0.09, 0.09, { to: 2600, width: 5, attack: 0.012 })]));
export const CLATTER = varied(() =>
  ringOf(
    [310, 742, 1180, 1935, 2890].map((pitch, i) => tone(pitch * between(0.92, 1.08), 0.12 - i * 0.017, between(0.1, 0.26), { after: i * 0.018 + between(0, 0.02), shape: "triangle", attack: 0.001 })),
    [hiss(2400, 0.16, 0.09, { to: 900, width: 0.8, attack: 0.001 })],
  ),
);
export const POP = ringOf([tone(520, 0.26, 0.07, { to: 210, shape: "triangle", attack: 0.001 })], [hiss(2100, 0.24, 0.05, { to: 900, width: 1.1, attack: 0.001 })]);
export const SIP = ringOf([tone(200, 0.07, 0.14, { after: 0.7, bend: { to: 118, after: 0.06 }, to: 215, attack: 0.02 })], [hiss(1900, 0.07, 0.3, { after: 0.34, to: 3400, width: 3.2, attack: 0.07 })]);
export const LICK = ringOf([tone(420, 0.05, 0.05, { after: 0.41, to: 980, attack: 0.004 })], [hiss(700, 0.06, 0.16, { after: 0.26, to: 2100, width: 2.4, attack: 0.04 })]);
export const UMBRELLA_OPENS = ringOf(
  [tone(1450, 0.05, 0.05, { after: 0.16, shape: "triangle", attack: 0.001 })],
  [hiss(500, 0.1, 0.16, { to: 1700, width: 0.9, attack: 0.1 }), hiss(1300, 0.3, 0.13, { after: 0.15, to: 180, width: 0.7, band: "lowpass", attack: 0.002 })],
);
export const PATTER = varied(() => {
  const pitch = between(260, 680);
  return ringOf([tone(pitch * 1.6, between(0.035, 0.075), 0.05, { to: pitch, attack: 0.001 })], [hiss(between(1400, 2300), 0.04, 0.03, { to: 800, width: 1.2, attack: 0.001 })]);
});
export const BLOW = ringOf([], [hiss(900, 0.05, 0.75, { after: 0.08, bend: { to: 1350, after: 0.3 }, to: 800, width: 1.1, attack: 0.16 })]);
export const CLAP = varied(() => ringOf([], [hiss(between(1300, 1800), 0.34, 0.07, { to: 800, width: 1.1, attack: 0.001 })]));
export const BUBBLE_POPS = varied(() => {
  const pitch = between(900, 2000);
  return ringOf([tone(pitch, 0.045, 0.045, { to: pitch * 1.9, attack: 0.001 })]);
});
export const BALLOON_SQUEAKS = ringOf([760, 980].map((pitch, i) => tone(pitch, 0.03, 0.09, { after: i * 0.09, bend: { to: pitch * 1.25, after: 0.04 }, to: pitch * 0.9, shape: "triangle", attack: 0.012 })));
export const BALLOON_POPS = ringOf([tone(330, 0.25, 0.08, { to: 90, attack: 0.001 })], [hiss(7000, 0.42, 0.09, { to: 500, width: 0.7, band: "lowpass", attack: 0.001 })]);
export const SPARKLER_LIGHTS = ringOf([], [hiss(1800, 0.09, 0.7, { bend: { to: 5200, after: 0.18 }, to: 3600, width: 0.7, band: "highpass", attack: 0.05 })]);
export const CRACKLE = varied(() => ringOf([], [hiss(between(3000, 6500), between(0.03, 0.1), between(0.02, 0.05), { to: 2400, width: 0.8, band: "highpass", attack: 0.001 })]));
export const COIN = varied(() => ringOf(([[2960, 0.07, 0.34], [4730, 0.045, 0.24], [7150, 0.02, 0.12]] as const).map(([pitch, level, lasts]) => tone(pitch * between(0.98, 1.02), level, lasts, { attack: 0.001 }))));
export const PLOP = ringOf(
  [
    tone(320, 0.2, 0.11, { to: 1180, attack: 0.003 }),
    tone(620, 0.09, 0.08, { after: 0.09, to: 1650, attack: 0.003 }),
    ...[1318, 1760, 2637].map((pitch, i) => tone(pitch, 0.035, 0.5, { after: 0.22 + i * 0.075 })),
  ],
  [hiss(3200, 0.08, 0.22, { to: 900, width: 0.8, attack: 0.002 })],
);
const binnedTo = (notes: readonly number[]): Ring =>
  ringOf(
    [tone(240, 0.22, 0.12, { to: 130, shape: "triangle", attack: 0.002 }), ...notes.map((pitch, i) => tone(pitch, 0.055, 0.2, { after: 0.1 + i * 0.07, shape: "triangle", attack: 0.004 }))],
    [0, 0.05, 0.11].map((after) => hiss(2600 - after * 9000, 0.14 - after, 0.07, { after, to: 700, width: 1.1, attack: 0.002 })),
  );
export const BINNED = binnedTo(LONG_SHOT_NOTES.slice(0, 2));
export const BINNED_FROM_AFAR = binnedTo(LONG_SHOT_NOTES);
export const CRUMBS = varied(() => ringOf([], times(6, (i) => hiss(between(2200, 4200), 0.05, 0.03, { after: 0.12 + i * 0.045 + between(0, 0.03), to: 1700, width: 0.8, band: "highpass", attack: 0.001 }))));
export const PECK = varied(() => ringOf([0.2, 0.6].map((after) => tone(between(1500, 2200), 0.035, 0.025, { after, to: 800, shape: "triangle", attack: 0.001 }))));
export const COO = varied(() => {
  const pitch = between(330, 390);
  return ringOf(
    ([[0, 0.16, 0.9], [0.22, 0.42, 1.12], [0.7, 0.2, 0.86]] as const).flatMap(([after, lasts, share]) => [
      tone(pitch * share * 0.92, 0.05, lasts, { after, bend: { to: pitch * share, after: lasts * 0.4 }, to: pitch * share * 0.85, attack: 0.04 }),
      ...times(Math.ceil(lasts / 0.045), (beat) => tone(pitch * share * 0.5, 0.022, 0.032, { after: after + beat * 0.045, shape: "triangle", attack: 0.008 })),
    ]),
  );
});
export const FLUTTER = ringOf([], times(7, (i) => hiss(1500, 0.075 * (1 - i / 9), 0.055, { after: i * 0.072, to: 520, width: 0.9, attack: 0.012 })));
export const PARTY_POPPER = varied(() =>
  ringOf(
    [tone(420, 0.25, 0.12, { to: 80, attack: 0.001 })],
    [
      hiss(9000, 0.38, 0.13, { to: 420, width: 0.7, band: "lowpass", attack: 0.001 }),
      ...times(9, (i) => hiss(between(4200, 6800), 0.028 * (1 - i / 10), 0.05, { after: 0.15 + i * 0.09 + between(0, 0.06), to: 3200, width: 0.7, band: "highpass", attack: 0.008 })),
    ],
  ),
);
export const SPLASH = varied(() =>
  ringOf(
    [
      tone(260, 0.28, 0.12, { to: 70, attack: 0.002 }),
      ...times(8, (i) => {
        const pitch = between(700, 1600);
        return tone(pitch, 0.05 * (1 - i / 10), 0.05, { after: 0.16 + i * 0.07 + between(0, 0.05), to: pitch * 1.7, attack: 0.002 });
      }),
    ],
    [hiss(6500, 0.34, 0.06, { to: 900, width: 0.7, band: "lowpass", attack: 0.001 }), hiss(2600, 0.36, 0.42, { after: 0.015, to: 620, width: 0.6, attack: 0.012 })],
  ),
);
export const SLOSH = ringOf([], [520, 380].map((pitch, i) => hiss(pitch, 0.24, 0.17, { after: i * 0.13, bend: { to: pitch * 1.9, after: 0.07 }, to: pitch * 0.8, width: 3, attack: 0.03 })));
export const PAPER = ringOf([], ([[0, 2600], [0.07, 3700], [0.12, 3000]] as const).map(([after, pitch]) => hiss(pitch, 0.07, 0.07, { after, to: pitch * 0.7, width: 1.1, attack: 0.01 })));
export const CHALK = varied(() => {
  const pitch = between(2300, 3200);
  return ringOf([], [hiss(pitch, 0.06, 0.09, { to: pitch * 0.8, width: 1.6, attack: 0.02 })]);
});
export const SHUTTER = ringOf(
  [tone(128, 0.035, 0.62, { after: 0.22, to: 152, shape: "sawtooth", attack: 0.03 }), tone(5200, 0.007, 0.9, { to: 7400, attack: 0.3 })],
  [
    hiss(3400, 0.26, 0.028, { to: 2040, width: 1.1, attack: 0.001 }),
    hiss(2300, 0.26, 0.028, { after: 0.055, to: 1380, width: 1.1, attack: 0.001 }),
    hiss(900, 0.05, 0.62, { after: 0.22, to: 1300, width: 2.4, attack: 0.05 }),
  ],
);
export const HEAVE = ringOf(
  ([[1, 0.09], [2.02, 0.05], [3.1, 0.02]] as const).map(([share, level]) => tone(148 * share, level, 0.24, { to: 104 * share, shape: "triangle", attack: 0.03 })),
  [hiss(520, 0.24, 0.2, { to: 780, width: 5, attack: 0.04 })],
);
export const PIN = ringOf([tone(310, 0.13, 0.07, { to: 170, shape: "triangle", attack: 0.001 })], [hiss(2100, 0.16, 0.03, { to: 900, width: 1.2, attack: 0.001 })]);
export const CASSETTE = ringOf(
  [1500, 1050].map((pitch, i) => tone(pitch / 5, 0.14, 0.05, { after: i * 0.11, to: pitch / 9, shape: "triangle", attack: 0.001 })),
  [1500, 1050].map((pitch, i) => hiss(pitch * 2, 0.2, 0.03, { after: i * 0.11, to: pitch, width: 1.4, attack: 0.001 })),
);
export const WHOOSH = ringOf([], [hiss(480, 0.12, 0.24, { bend: { to: 1500, after: 0.09 }, to: 600, width: 1.3, attack: 0.05 })]);
export const SWISH = ringOf([], [hiss(5200, 0.3, 0.26, { to: 1700, width: 1.1, attack: 0.03 }), hiss(3400, 0.1, 0.2, { after: 0.13, to: 6000, width: 0.7, band: "highpass", attack: 0.02 })]);
export const CASTORS_ROLL = ringOf([], [hiss(760, 0.11, 0.34, { to: 380, width: 1.6, attack: 0.05 })]);
export const CHAIR_SPINS = ringOf([], [hiss(1500, 0.075, 0.95, { to: 380, width: 1.6, attack: 0.05 })]);
export const BOULES_CLACK = ringOf([tone(1850, 0.1, 0.09, { to: 1620, shape: "triangle", attack: 0.001 }), tone(180, 0.2, 0.1, { to: 95, attack: 0.002 })], [hiss(2600, 0.06, 0.07, { to: 1200, width: 0.9, attack: 0.001 })]);

const catchOf = (steps: number): Ring => {
  const pitch = CATCH_NOTE * 2 ** (steps / 12);
  return ringOf(
    [tone(260, 0.24, 0.09, { to: 120, attack: 0.001 }), tone(pitch, 0.09, 0.32, { after: 0.02, shape: "triangle", attack: 0.004 }), tone(pitch * 2, 0.035, 0.32, { after: 0.02, shape: "triangle", attack: 0.004 })],
    [hiss(2100, 0.34, 0.06, { to: 700, width: 0.8, attack: 0.001 })],
  );
};
const CATCHES = RALLY_SCALE.map(catchOf);
export const catchIn = (rally: number): Ring => CATCHES[Math.min(rally, CATCHES.length) - 1]!;

export const touch = (material: Material): Ring => {
  const { rings, rustle: [from, to, level, lasts] } = TOUCHES[material];
  return varied(() =>
    ringOf(
      rings.map(([pitch, peak, seconds]) => tone(pitch * between(0.96, 1.04), peak, seconds, { to: pitch * 0.92, attack: 0.002 })),
      [hiss(from, level, lasts, { to, width: 0.7, attack: 0.002 })],
    ),
  );
};

const GULP = { soda: { pitch: 185, throat: 520 }, coffee: { pitch: 168, throat: 440 } } as const;

function gulp(kind: keyof typeof GULP, after: number, level: number, sway: number) {
  const pitch = GULP[kind].pitch * sway * between(0.96, 1.04);
  return {
    voice: [
      tone(pitch * 1.18, 0.032 * level, 0.145, { after, bend: { to: pitch * 0.72, after: 0.068 }, to: pitch * 1.28, attack: 0.026 }),
      tone(pitch * 2.05, 0.008 * level, 0.115, { after: after + 0.012, bend: { to: pitch * 1.35, after: 0.055 }, to: pitch * 1.85, shape: "triangle", attack: 0.024 }),
    ],
    throat: hiss(GULP[kind].throat * sway, 0.036 * level, 0.16, { after, bend: { to: 270 * sway, after: 0.085 }, to: 380 * sway, width: 2.6, grain: "brown", attack: 0.034 }),
  };
}

export const DRINKS = {
  soda: varied(() => {
    const sway = between(0.94, 1.06);
    const gulps = [gulp("soda", 0, 1, sway), gulp("soda", 0.24, 0.86, sway)];
    return ringOf(gulps.flatMap(({ voice }) => voice), [...gulps.map(({ throat }) => throat), hiss(3600, 0.0045, 0.36, { after: 0.02, to: 2800, width: 1.4, attack: 0.06 })]);
  }),
  coffee: varied(() => {
    const sway = between(0.94, 1.06);
    const { voice, throat } = gulp("coffee", 0, 0.92, sway);
    return ringOf(voice, [throat, hiss(780 * sway, 0.022, 0.24, { to: 420 * sway, width: 2.1, grain: "brown", attack: 0.045 })]);
  }),
} as const;
