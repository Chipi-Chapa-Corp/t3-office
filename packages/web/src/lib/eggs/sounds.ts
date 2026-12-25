import { hiss, ringOf, tone } from "../audio/rings.ts";

const note = (pitch: number, after: number, lasts: number, level: number, shape: OscillatorType = "triangle", to = pitch) => tone(pitch, level, lasts, { after, shape, to, attack: Math.min(0.03, lasts * 0.25) });
const burst = (after: number, lasts: number, level: number, pitch: number) => hiss(pitch, level, lasts, { after, width: 1.4, attack: 0.001 });

export const ALL_STAR = [[392, 0, 0.22], [587.33, 0.24, 0.14], [493.88, 0.38, 0.14], [493.88, 0.54, 0.18], [440, 0.74, 0.14], [392, 0.9, 0.14], [392, 1.06, 0.14], [523.25, 1.22, 0.22], [493.88, 1.46, 0.14], [493.88, 1.62, 0.14], [440, 1.78, 0.14], [440, 1.94, 0.14], [392, 2.1, 0.32]] as const;
const KONAMI = [[523.25, 0, 0.1], [659.25, 0.1, 0.1], [783.99, 0.2, 0.1], [1046.5, 0.3, 0.18], [783.99, 0.5, 0.1], [1046.5, 0.62, 0.36]] as const;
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
export const TARDIS_VWORP = ringOf(
  [0, 1, 2].flatMap((i) => [note(110 + i * 18, i * 0.55, 0.48, 0.11, "sawtooth", 68 + i * 12), note(220, i * 0.55 + 0.08, 0.35, 0.05, "sine", 145)]),
  [0, 1, 2].map((i) => burst(i * 0.55, 0.46, 0.14, 520 + i * 160)),
);
export const ZARATHUSTRA = ringOf([note(130.81, 0, 0.85, 0.14, "sawtooth"), note(196, 0.85, 0.85, 0.15, "sawtooth"), note(261.63, 1.7, 1.4, 0.16, "sawtooth"), note(329.63, 1.85, 1.25, 0.1)]);
export const ANGELIC_CHOIR = ringOf([261.63, 329.63, 392, 493.88, 587.33, 783.99].map((pitch, i) => note(pitch, i * 0.06, 2, 0.075, "sine")));
export const RED_PILL = ringOf([...[220, 261.63, 329.63, 440, 523.25, 659.25, 880].map((pitch, i) => note(pitch, i * 0.045, 0.16, 0.08, "sawtooth")), note(110, 0.25, 0.85, 0.16, "triangle", 48)]);
export const BLUE_PILL = ringOf([note(392, 0, 0.45, 0.08, "sine"), note(329.63, 0.2, 0.55, 0.07, "sine")]);
export const GOOSE_HONK = ringOf([note(430, 0, 0.22, 0.15, "sawtooth", 340), note(860, 0, 0.2, 0.08, "square", 660)]);
export const KONAMI_FANFARE = ringOf(KONAMI.map(([pitch, after, lasts]) => note(pitch, after, lasts, 0.11, "square")));
export const WASTED = ringOf([note(115, 0, 1.35, 0.22, "sine", 38), note(174, 0.04, 1.1, 0.12, "triangle", 72)], [burst(0, 0.4, 0.16, 260)]);
export const HOGWARTS_CHIME = ringOf(HOGWARTS.flatMap(([pitch, after, lasts]) => [note(pitch, after, lasts, 0.09, "sine"), note(pitch * 2, after, lasts * 0.6, 0.03)]));
export const DEADLOCK_SOUL = ringOf([note(587.33, 0, 0.18, 0.11, "triangle", 1174.66), note(880, 0.09, 0.28, 0.1, "sine", 1318.5), note(146.83, 0, 0.45, 0.14, "sine", 98)]);
export const VALHEIM_HORN = ringOf([note(146.83, 0, 1.4, 0.13, "sawtooth", 142), note(220, 0.15, 1.35, 0.1), note(293.66, 0.32, 1.2, 0.08, "sine")], [burst(0, 0.9, 0.06, 360)]);
export const SOUL_GAINED = ringOf([note(659.25, 0, 0.3, 0.06, "sine"), note(987.77, 0.07, 0.5, 0.05, "sine")]);
export const WIN = ringOf([523.25, 659.25, 783.99, 1046.5].map((pitch, i) => note(pitch, i * 0.09, 0.5, 0.08)));
export const WRONG = ringOf([note(196, 0, 0.22, 0.1, "triangle", 174.61), note(146.83, 0.16, 0.4, 0.1, "triangle", 130.81)]);
export const sung = (beat: number) => ringOf([note(ALL_STAR[beat]![0], 0, ALL_STAR[beat]![2] + 0.08, 0.11, "square"), note(ALL_STAR[beat]![0] / 2, 0, ALL_STAR[beat]![2] + 0.08, 0.08)]);
export const PHONE = ringOf([0, 0.5].flatMap((after) => Array.from({ length: 8 }, (_, i) => note(i % 2 ? 1320 : 1100, after + i * 0.045, 0.06, 0.13, "triangle"))));
export const PICK_UP = ringOf([note(420, 0, 0.05, 0.1, "square", 260)], [burst(0, 0.09, 0.14, 1900), burst(0.12, 0.7, 0.05, 2600)]);
export const SHOT = ringOf([note(160, 0, 0.3, 0.2, "triangle", 42)], [burst(0, 0.22, 0.3, 1300)]);
export const GLITCH = ringOf([note(90, 0, 0.35, 0.09, "sawtooth", 1400)], [burst(0, 0.3, 0.09, 3200)]);
export const TICK = ringOf([note(2100, 0, 0.03, 0.05, "square", 1500)], [burst(0, 0.025, 0.07, 4200)]);
export const TUMBLER = ringOf([note(240, 0, 0.09, 0.13, "triangle", 150)], [burst(0, 0.04, 0.08, 900)]);
export const GIGGLE = ringOf([660, 740, 620, 700, 560].map((pitch, i) => note(pitch, i * 0.13, 0.11, 0.07, "triangle", pitch * 1.25)));
export const POP = ringOf([note(520, 0, 0.09, 0.14, "triangle", 90)], [burst(0, 0.06, 0.3, 2400)]);
export const SHRIEK = ringOf([note(1400, 0, 0.9, 0.12, "sawtooth", 380), note(1510, 0, 0.9, 0.1, "sawtooth", 330)], [burst(0, 0.8, 0.16, 2200)]);
export const HISS = ringOf([], [burst(0, 0.7, 0.13, 3400)]);
export const BELL = ringOf([note(1975.5, 0, 0.5, 0.07, "sine"), note(2960, 0, 0.3, 0.04, "sine"), note(1975.5, 0.16, 0.6, 0.06, "sine")]);
export const WINGS = ringOf([], Array.from({ length: 5 }, (_, i) => burst(i * 0.05, 0.045, 0.05, 2800 + i * 120)));
export const SNATCHED = ringOf([note(1318.5, 0, 0.5, 0.08, "sine"), note(1975.5, 0.08, 0.7, 0.07, "sine")]);
export const HUM = ringOf([note(65.41, 0, 2.6, 0.13, "sawtooth", 69.3), note(98, 0, 2.6, 0.08)]);
export const TAP = ringOf([note(130.81, 0, 0.35, 0.16, "sine", 98), note(392, 0, 0.12, 0.05)]);
export const SIP = ringOf([], [burst(0, 0.28, 0.08, 1800), burst(0.4, 0.12, 0.05, 700)]);
export const CRACKLE = ringOf([], [0, 0.07, 0.19, 0.31].map((after, i) => burst(after, 0.03, 0.08, 900 + i * 700)));
export const TILL = ringOf([note(1567.98, 0, 0.14, 0.07, "square"), note(2093, 0.07, 0.4, 0.06, "square")]);
export const PAT = ringOf([note(300, 0, 0.09, 0.09, "sine", 220)], [burst(0, 0.06, 0.06, 1200)]);
export const MUNCH = ringOf([], [0, 0.13, 0.27].map((after) => burst(after, 0.07, 0.11, 700)));
export const BEAM = ringOf([note(220, 0, 1.3, 0.09, "sine", 880), note(226, 0, 1.3, 0.09, "sine", 910)]);
export const MOO = ringOf([note(147, 0, 1.1, 0.12, "sawtooth", 110), note(294, 0.05, 0.9, 0.05, "triangle", 220)]);
export const CLANG = ringOf([note(311, 0, 0.7, 0.13, "triangle"), note(787, 0, 0.5, 0.07)], [burst(0, 0.05, 0.2, 2600)]);
export const RUNES = [146.83, 174.61, 220, 293.66].map((pitch) => ringOf([note(pitch, 0, 1, 0.12, "sawtooth"), note(pitch * 2, 0.03, 0.8, 0.05)]));
export const LOG_NOTES = [220, 261.63, 329.63, 415.3].map((pitch) => ringOf([note(pitch, 0, 0.7, 0.11, "sine"), note(pitch / 2, 0, 0.7, 0.07)]));
