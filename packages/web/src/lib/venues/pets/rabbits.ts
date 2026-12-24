import type { Vec } from "../../world/sculptor.ts";
import { chanceOf, type Note, sinceOf } from "./clockwork.ts";
import { HURDLES, RUN } from "./sizes.ts";
import { headingTo, lerp, strollAt, type Whereabouts } from "./stroll.ts";

export const RABBITS = ["Thistle", "Dot", "Button"] as const;
export type Mood = "sniff" | "stand" | "groom" | "flop" | "binky" | "thump" | "leap";

export interface RabbitDoing extends Whereabouts {
  readonly mood: Mood;
  readonly share: number;
  readonly lift: number;
}

const REST = { seconds: 13, pace: 0.9 } as const;
const COURSE = { pace: 1.7, apart: 4.6, gather: 2, tidy: 14, start: -4.3, end: 2.05 } as const;
const JUMP = 0.46;
const CLEARS = 0.1;
const KNOCKS = 0.22;
const THUMPS = 5;
const MOODS: readonly (readonly [Mood, number])[] = [["binky", 0.18], ["flop", 0.42], ["stand", 0.6], ["groom", 0.82], ["sniff", 1]];
const LASTS: Readonly<Record<Mood, number>> = { sniff: 20, stand: 3.4, groom: 5, flop: 9, binky: 0.75, thump: THUMPS, leap: 1 };
const STILL = { mood: "sniff", share: 0, lift: 0 } as const;
const LAWN = { x0: -4.35, x1: 1.95, z0: -10.55, z1: -9.15 } as const;

const lawnAt = (i: number, count: number): Vec => {
  const third = (LAWN.x1 - LAWN.x0) / RABBITS.length;
  const plot = (i + Math.floor(count / 3)) % RABBITS.length;
  return [LAWN.x0 + (plot + 0.15 + chanceOf(i, count, 11) * 0.7) * third, 0, LAWN.z0 + chanceOf(i, count, 12) * (LAWN.z1 - LAWN.z0)];
};

const moodOf = (i: number, count: number): Mood => {
  const chance = chanceOf(i, count, 13);
  return MOODS.find(([, below]) => chance < below)![0];
};

export const isKnocked = (course: Note, rabbit: number, hurdle: number): boolean => course !== null && chanceOf(Math.floor(course.at / 1000), rabbit, hurdle, 14) < KNOCKS * (0.4 + hurdle * 0.4);

const START: Vec = [COURSE.start, 0, RUN.course];
const END: Vec = [COURSE.end, 0, RUN.course];
const OVER = (COURSE.end - COURSE.start) / COURSE.pace;
const reaches = (i: number, x: number): number => i * COURSE.apart + COURSE.gather + (x - COURSE.start) / COURSE.pace;
export const COURSE_SECONDS = COURSE.apart * RABBITS.length + OVER + COURSE.tidy;

function leap(i: number, x: number, course: Note): Pick<RabbitDoing, "mood" | "share" | "lift"> {
  const hurdle = HURDLES.findIndex((hurdle) => Math.abs(x - hurdle.x) < JUMP);
  if (hurdle < 0) return STILL;
  const away = (x - HURDLES[hurdle]!.x) / JUMP;
  return { mood: "leap", share: away, lift: (HURDLES[hurdle]!.high + (isKnocked(course, i, hurdle) ? -0.04 : CLEARS)) * (1 - away * away) };
}

function runCourse(i: number, course: Note, clock: number, home: Whereabouts): RabbitDoing | null {
  const since = sinceOf(course, clock) - i * COURSE.apart;
  if (since < 0 || since > COURSE.gather * 2 + OVER) return null;
  if (since < COURSE.gather) return { at: lerp(home.at, START, since / COURSE.gather), look: headingTo(home.at, START), ...STILL };
  const x = COURSE.start + (since - COURSE.gather) * COURSE.pace;
  if (x < COURSE.end) return { at: [x, 0, RUN.course], look: Math.PI / 2, ...leap(i, x, course) };
  return { at: lerp(END, home.at, (since - COURSE.gather - OVER) / COURSE.gather), look: headingTo(END, home.at), ...STILL };
}

export function rabbitAt(i: number, clock: number, { course, alarm }: { readonly course: Note; readonly alarm: Note }): RabbitDoing {
  const { count, rested, at, look } = strollAt(clock, REST.seconds, i * 0.37, REST.pace, (turn) => lawnAt(i, turn));
  const race = runCourse(i, course, clock, { at, look });
  if (race) return race;
  const danger = sinceOf(alarm, clock);
  if (rested > 0 && danger >= 0 && danger < THUMPS) return { at, look, mood: "thump", share: danger, lift: 0 };
  const mood = moodOf(i, count);
  const share = Math.max(0, rested) / LASTS[mood];
  if (rested <= 0 || share > 1) return { at, look, ...STILL };
  return { at, look, mood, share, lift: mood === "binky" ? 0.38 * 4 * share * (1 - share) : 0 };
}

export function barFell(hurdle: number, course: Note, clock: number): number {
  const since = sinceOf(course, clock);
  if (since < 0 || since > COURSE_SECONDS) return 0;
  const first = Math.min(...RABBITS.flatMap((_, i) => (isKnocked(course, i, hurdle) ? [reaches(i, HURDLES[hurdle]!.x)] : [])));
  return Math.max(0, since - first);
}
