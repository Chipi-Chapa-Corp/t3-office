import { hiss, ringOf, tone } from "../audio/rings.ts";

const note = (pitch: number, after: number, lasts: number, level: number, shape: OscillatorType = "triangle", to = pitch) => tone(pitch, level, lasts, { after, shape, to, attack: Math.min(0.03, lasts * 0.25) });
const burst = (after: number, lasts: number, level: number, pitch: number) => hiss(pitch, level, lasts, { after, width: 1.4, attack: 0.001 });

const ALL_STAR = [[392, 0, 0.22], [587.33, 0.24, 0.14], [493.88, 0.38, 0.14], [493.88, 0.54, 0.18], [440, 0.74, 0.14], [392, 0.9, 0.14], [392, 1.06, 0.14], [523.25, 1.22, 0.22], [493.88, 1.46, 0.14], [493.88, 1.62, 0.14], [440, 1.78, 0.14], [440, 1.94, 0.14], [392, 2.1, 0.32]] as const;
const KONAMI = [[523.25, 0, 0.1], [659.25, 0.1, 0.1], [783.99, 0.2, 0.1], [1046.5, 0.3, 0.18], [783.99, 0.5, 0.1], [1046.5, 0.62, 0.36]] as const;
const TWIN_PEAKS = [[174.61, 0, 0.55], [220, 0.35, 0.55], [261.63, 0.7, 0.65], [329.63, 1.05, 0.9], [293.66, 1.5, 0.9]] as const;
const HOGWARTS = [[493.88, 0, 0.24], [659.25, 0.22, 0.36], [783.99, 0.54, 0.16], [739.99, 0.7, 0.24], [659.25, 0.94, 0.42], [987.77, 1.32, 0.24], [880, 1.56, 0.55], [739.99, 2.08, 0.65]] as const;

export const TIME_JUMP = ringOf(
  [note(180, 0, 0.55, 0.14, "sawtooth", 1480), note(360, 0.05, 0.5, 0.1, "sine", 2400), note(95, 0.48, 0.75, 0.2, "triangle", 36)],
  [burst(0.48, 0.7, 0.26, 420)],
);
export const PORTAL_WHOOSH = ringOf([note(240, 0, 0.28, 0.12, "sine", 780), note(720, 0.12, 0.28, 0.1, "triangle", 260)], [burst(0, 0.34, 0.1, 1100)]);
export const BONFIRE_LIT = ringOf(
  ([[220, 0, 0.12], [329.63, 0.04, 0.1], [440, 0.08, 0.1], [659.25, 0.14, 0.08], [880, 0.2, 0.06]] as const).map(([pitch, after, level]) => note(pitch, after, 2.2, level, "sine")),
  [burst(0, 0.85, 0.14, 650)],
);
export const ALL_STAR_RIFF = ringOf(ALL_STAR.flatMap(([pitch, after, lasts]) => [note(pitch, after, lasts, 0.12, "square"), note(pitch / 2, after, lasts, 0.08)]));
export const TARDIS_VWORP = ringOf(
  [0, 1, 2].flatMap((i) => [note(110 + i * 18, i * 0.55, 0.48, 0.11, "sawtooth", 68 + i * 12), note(220, i * 0.55 + 0.08, 0.35, 0.05, "sine", 145)]),
  [0, 1, 2].map((i) => burst(i * 0.55, 0.46, 0.14, 520 + i * 160)),
);
export const ZARATHUSTRA = ringOf([note(130.81, 0, 0.85, 0.14, "sawtooth"), note(196, 0.85, 0.85, 0.15, "sawtooth"), note(261.63, 1.7, 1.4, 0.16, "sawtooth"), note(329.63, 1.85, 1.25, 0.1)]);
export const ANGELIC_CHOIR = ringOf([261.63, 329.63, 392, 493.88, 587.33, 783.99].map((pitch, i) => note(pitch, i * 0.06, 2, 0.075, "sine")));
export const RED_PILL = ringOf([...[220, 261.63, 329.63, 440, 523.25, 659.25, 880].map((pitch, i) => note(pitch, i * 0.045, 0.16, 0.08, "sawtooth")), note(110, 0.25, 0.85, 0.16, "triangle", 48)]);
export const BLUE_PILL = ringOf([note(392, 0, 0.45, 0.08, "sine"), note(329.63, 0.2, 0.55, 0.07, "sine")]);
export const GOOSE_HONK = ringOf([note(430, 0, 0.22, 0.15, "sawtooth", 340), note(860, 0, 0.2, 0.08, "square", 660)]);
export const THIS_IS_FINE = ringOf([note(523.25, 0.08, 0.18, 0.09, "sine"), note(659.25, 0.24, 0.3, 0.09, "sine")], [burst(0, 0.5, 0.09, 1400)]);
export const STONKS = ringOf([330, 392, 494, 587, 784, 1046.5].map((pitch, i) => note(pitch, i * 0.06, 0.2, 0.09)));
export const RED_ROOM = ringOf([220, 261.63, 329.63, 415.3].map((pitch, i) => note(pitch, i * 0.22, 1.4, 0.08, "sine")));
export const KONAMI_FANFARE = ringOf(KONAMI.map(([pitch, after, lasts]) => note(pitch, after, lasts, 0.11, "square")));
export const WASTED = ringOf([note(115, 0, 1.35, 0.22, "sine", 38), note(174, 0.04, 1.1, 0.12, "triangle", 72)], [burst(0, 0.4, 0.16, 260)]);
export const MEME_POP = ringOf([note(360, 0, 0.12, 0.1, "triangle", 640), note(540, 0.1, 0.16, 0.09, "sine", 820)]);
export const TWIN_PEAKS_THEME = ringOf(TWIN_PEAKS.flatMap(([pitch, after, lasts]) => [note(pitch, after, lasts, 0.11, "sine"), note(pitch / 2, after, lasts, 0.07)]));
export const HOGWARTS_CHIME = ringOf(HOGWARTS.flatMap(([pitch, after, lasts]) => [note(pitch, after, lasts, 0.09, "sine"), note(pitch * 2, after, lasts * 0.6, 0.03)]));
export const DEADLOCK_SOUL = ringOf([note(587.33, 0, 0.18, 0.11, "triangle", 1174.66), note(880, 0.09, 0.28, 0.1, "sine", 1318.5), note(146.83, 0, 0.45, 0.14, "sine", 98)]);
export const VALHEIM_HORN = ringOf([note(146.83, 0, 1.4, 0.13, "sawtooth", 142), note(220, 0.15, 1.35, 0.1), note(293.66, 0.32, 1.2, 0.08, "sine")], [burst(0, 0.9, 0.06, 360)]);
