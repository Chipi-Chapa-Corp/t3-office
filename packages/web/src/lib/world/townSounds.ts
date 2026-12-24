import { hiss, ringOf, tone, varied } from "../audio/rings.ts";

const HORN = 370;

export const HEARD_FROM = { tram: 60, horn: 45, towerBell: 160, burner: 60, quack: 24, cellarDoor: 18, scissors: 9, clap: 14 } as const;

export const TRAM_BELL = ringOf(
  [0, 0.24].flatMap((after) => ([[784, 1, 1.5], [1893, 0.5, 0.8], [3210, 0.26, 0.4], [4790, 0.12, 0.2]] as const).map(([pitch, share, lasts]) => tone(pitch, 0.13 * share, lasts, { after, attack: 0.002 }))),
);
export const HONK = ringOf(
  ([[0, 0.11], [0.19, 0.26]] as const).flatMap(([after, lasts]) => ([[HORN, 0.07], [HORN * 1.26, 0.055]] as const).map(([pitch, level]) => tone(pitch, level, lasts, { after, shape: "sawtooth", attack: 0.012 }))),
);
export const BURNER = ringOf([], [hiss(260, 0.3, 1.7, { to: 420, width: 0.7, band: "lowpass", attack: 0.14 }), hiss(900, 0.07, 1.7, { to: 640, width: 0.7, attack: 0.14 })]);
export const TOWER_BELL = ringOf(
  ([[98, 0.5, 7], [196, 1, 6], [233, 0.6, 4], [294, 0.4, 3], [392, 0.5, 2.4], [587, 0.2, 1.2]] as const).map(([pitch, share, lasts]) => tone(pitch, 0.035 * share, lasts, { attack: 0.004 })),
);
export const QUACK = varied(() =>
  ringOf(
    [0, 1, 2].flatMap((i) => {
      const [after, pitch] = [0.35 + i * 0.17 + Math.random() * 0.03, 300 + Math.random() * 40 - i * 12];
      return [
        tone(pitch * 1.25, 0.045, 0.11, { after, to: pitch * 0.8, shape: "sawtooth", attack: 0.008 }),
        tone(pitch * 2.5, 0.018, 0.1, { after, to: pitch * 1.7, shape: "square", attack: 0.008 }),
      ];
    }),
  ),
);
