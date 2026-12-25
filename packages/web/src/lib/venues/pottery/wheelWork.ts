import { mix } from "../../world/sculptor.ts";
import type { SeatKey } from "../venue.ts";
import { type Clay, readClay, RINGS, writeClay } from "./clay.ts";

const DIGITS = 36;
const FOLLOWS = 9;
const UNSEEN = 0.0004;
const SHAPE = RINGS + 1;

export interface WheelWork {
  readonly clay: Clay;
  readonly level: number;
  readonly pressure: number;
}

export interface Pressing {
  readonly up: number;
  readonly out: number;
}

const digit = (share: number) => Math.round(share * (DIGITS - 1)).toString(DIGITS);
const share = (text: string) => parseInt(text, DIGITS) / (DIGITS - 1);

export function writeWork({ clay, level, pressure }: WheelWork): string {
  return writeClay(clay) + digit(level) + digit(pressure);
}

export function readWork(text: string): WheelWork {
  return { clay: readClay(text.slice(0, SHAPE)), level: share(text[SHAPE]!), pressure: share(text[SHAPE + 1]!) };
}

export function followWork(shown: WheelWork, told: WheelWork, dt: number): WheelWork {
  const nearer = 1 - Math.exp(-FOLLOWS * dt);
  const isThere = shown.clay.radii.every((radius, ring) => Math.abs(radius - told.clay.radii[ring]!) < UNSEEN) && Math.abs(shown.clay.raised - told.clay.raised) < UNSEEN;
  if (isThere) return { ...told, clay: shown.clay };
  return {
    clay: { radii: shown.clay.radii.map((radius, ring) => mix(radius, told.clay.radii[ring]!, nearer)), raised: mix(shown.clay.raised, told.clay.raised, nearer) },
    level: mix(shown.level, told.level, nearer),
    pressure: mix(shown.pressure, told.pressure, nearer),
  };
}

const UP_KEYS = { KeyW: 1, KeyS: -1 } as const;
const OUT_KEYS = { KeyD: 1, KeyA: -1 } as const;
export const NEW_CLAY = "Space";
export const LISTEN = "KeyQ";
export const CUT_OFF = "KeyR";
export const WHEEL_KEYS: readonly SeatKey[] = [
  { code: "KeyW", label: "W", verb: "Hands up" },
  { code: "KeyS", label: "S", verb: "Hands down" },
  { code: "KeyD", label: "D", verb: "Widen" },
  { code: "KeyA", label: "A", verb: "Narrow" },
  { code: LISTEN, label: "Q", verb: "Hold a finger on it" },
  { code: CUT_OFF, label: "R", verb: "Cut it off" },
  { code: NEW_CLAY, label: "Space", verb: "New clay" },
];

export function pressingOf(down: ReadonlySet<string>): Pressing {
  const sum = (keys: Readonly<Record<string, number>>) => Math.sign([...down].reduce((total, code) => total + (keys[code] ?? 0), 0));
  return { up: sum(UP_KEYS), out: sum(OUT_KEYS) };
}
