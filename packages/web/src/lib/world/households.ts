import * as THREE from "three";
import { KEEPSAKES } from "./patterns/dressings.ts";
import { type Color, ROOMS } from "./patterns/sheet.ts";
import { fract, smoothstep } from "./patterns/shapes.ts";
import { HABIT, HOUSEHOLDS, NIGHT_OWLS } from "./windows.ts";

const HABITS = 4;
const DARK_SHARE = { homely: 0.34, drowsy: 0.78 } as const;
const SCREEN: Color = [0.4, 0.62, 1];
const OUT_OF_SIGHT = 99;

const habits = new Float32Array(HOUSEHOLDS * HABITS * 4);
const texture = new THREE.DataTexture(habits, HOUSEHOLDS, HABITS, THREE.RGBAFormat, THREE.FloatType);
export const householdUniforms = { uHouseholds: { value: texture } };

function note(habit: number, household: number, x: number, y: number, z: number, w: number): void {
  const at = (habit * HOUSEHOLDS + household) * 4;
  habits[at] = x;
  habits[at + 1] = y;
  habits[at + 2] = z;
  habits[at + 3] = w;
}

function whim(x: number, seed: number): number {
  return fract(Math.sin(x * 12.9898 + seed * 78.233) * 43758.5453);
}

interface Household {
  readonly keepsake: number;
  readonly keepsakeShift: number;
  readonly hanging: "curtain" | "blind" | "none";
  readonly open: number;
  readonly draws: readonly [from: number, to: number] | null;
  readonly evening: readonly [from: number, to: number];
  readonly morning: readonly [from: number, to: number] | null;
  readonly mood: number;
  readonly lamp: Color;
  readonly reel: number;
  readonly pace: number;
  readonly start: number;
  readonly mind: number;
}

const LOW_LIGHT: Color = [0.52, 0.29, 0.13];

function settle(household: number): Household {
  const seed = (household + 0.5) / HOUSEHOLDS;
  const taste = fract(seed * 3.17);
  const cloth = taste < 0.42 ? Math.floor(fract(seed * 29) * 5) : taste < 0.54 ? 5 : 6 + Math.round(fract(seed * 17));
  note(HABIT.home, household, Math.floor(fract(seed * 5.31) * ROOMS), Math.floor(fract(seed * 13.7) * 4), cloth, fract(seed * 37) < 0.5 ? 1 : -1);
  const isOwl = seed > 1 - NIGHT_OWLS;
  const mood = isOwl ? 0.5 + 0.5 * fract(seed * 57) : fract(seed * 57);
  const [warmth, strength] = [fract(seed * 23), 0.8 + 0.7 * fract(seed * 91)];
  const wakes = 0.68 + 0.07 * fract(seed * 19);
  return {
    keepsake: Math.floor(fract(seed * 71) * KEEPSAKES * 2),
    keepsakeShift: (fract(seed * 43) - 0.5) / 2,
    hanging: taste < 0.42 ? "curtain" : taste < 0.7 ? "blind" : "none",
    open: 1 - (taste < 0.54 ? 0.75 : 0.45) * fract(seed * 7.9),
    draws: fract(seed * 83) < 0.5 ? [0.25 + 0.17 * fract(seed * 47), 0.74 + 0.05 * fract(seed * 59)] : null,
    evening: [0.215 + 0.1 * fract(seed * 31), isOwl ? 0.8 : 0.45 + 0.2 * fract(seed * 73)],
    morning: fract(seed * 131) > 0.8 ? [wakes, 0.78] : null,
    mood,
    lamp: mood < 0.6 ? LOW_LIGHT : [strength, (0.66 + 0.2 * warmth) * strength, (0.32 + 0.32 * warmth) * strength],
    reel: seed * 90,
    pace: 1 / (17 + 14 * fract(seed * 87)),
    start: seed * 61,
    mind: seed * 97,
  };
}

const households = Array.from({ length: HOUSEHOLDS }, (_, i) => settle(i));

function during(hour: number, [from, to]: readonly [from: number, to: number], change: number): number {
  if (hour <= from || hour >= to + change) return 0;
  return smoothstep(from, from + change, hour) * (1 - smoothstep(to, to + change, hour));
}

function flicker({ reel }: Household, timeSec: number): number {
  const at = timeSec * 1.7 + reel;
  const scene = Math.floor(at);
  const now = whim(scene, reel);
  return 0.3 + 0.75 * (now + (whim(scene + 1, reel) - now) * smoothstep(0.75, 1, at - scene));
}

function strolling({ pace, start, mind }: Household, timeSec: number): number {
  const beat = timeSec * pace + start;
  const walk = fract(beat) * 5;
  if (walk > 1) return OUT_OF_SIGHT;
  const plan = whim(Math.floor(beat), mind);
  return plan > 0.4 ? OUT_OF_SIGHT : (walk * 2 - 1) * (plan < 0.2 ? -1 : 1);
}

function dress(at: number, { hanging, open, draws, keepsake, keepsakeShift }: Household, hour: number): void {
  const drawn = draws === null ? 0 : during(hour, draws, 0.006);
  if (hanging === "curtain") note(HABIT.dressing, at, 1 / (0.56 + 1.14 * drawn), 0, keepsake, keepsakeShift);
  else note(HABIT.dressing, at, 1, hanging === "none" ? 2 : open * (1 - drawn), keepsake, keepsakeShift);
}

function light(at: number, household: Household, power: number, timeSec: number): void {
  const { mood, lamp } = household;
  const isWatching = mood < 0.46;
  const [red, green, blue] = isWatching ? SCREEN : lamp;
  const glow = isWatching ? power * flicker(household, timeSec) : power;
  const along = strolling(household, timeSec);
  const homely = mood < DARK_SHARE.homely ? 0 : glow;
  const drowsy = mood < DARK_SHARE.drowsy ? 0 : glow;
  note(HABIT.evening, at, red * homely, green * homely, blue * homely, along);
  note(HABIT.drowsyEvening, at, red * drowsy, green * drowsy, blue * drowsy, along);
}

export function wakeHouseholds(night: number, hour: number, timeSec: number): void {
  const dark = smoothstep(0.1, 0.45, night);
  for (let at = 0; at < HOUSEHOLDS; at += 1) {
    const household = households[at]!;
    const { evening, morning } = household;
    dress(at, household, hour);
    const power = dark === 0 ? 0 : dark * Math.max(during(hour, evening, 0.002), morning === null ? 0 : during(hour, morning, 0.002));
    if (power > 0) light(at, household, power, timeSec);
    else {
      note(HABIT.evening, at, 0, 0, 0, OUT_OF_SIGHT);
      note(HABIT.drowsyEvening, at, 0, 0, 0, OUT_OF_SIGHT);
    }
  }
  texture.needsUpdate = true;
}
