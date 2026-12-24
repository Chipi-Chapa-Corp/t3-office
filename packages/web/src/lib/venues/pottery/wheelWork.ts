import { mix } from "../../world/sculptor.ts";
import { type Clay, readClay, RINGS, writeClay } from "./clay.ts";

const DIGITS = 36;
const FOLLOWS = 9;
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
  return {
    clay: { radii: shown.clay.radii.map((radius, ring) => mix(radius, told.clay.radii[ring]!, nearer)), raised: mix(shown.clay.raised, told.clay.raised, nearer) },
    level: mix(shown.level, told.level, nearer),
    pressure: mix(shown.pressure, told.pressure, nearer),
  };
}

const UP_KEYS = { KeyW: 1, ArrowUp: 1, KeyS: -1, ArrowDown: -1 } as const;
const OUT_KEYS = { KeyD: 1, ArrowRight: 1, KeyA: -1, ArrowLeft: -1 } as const;
export const WHEEL_KEYS: ReadonlySet<string> = new Set([...Object.keys(UP_KEYS), ...Object.keys(OUT_KEYS)]);

export function pressingOf(down: ReadonlySet<string>): Pressing {
  const sum = (keys: Readonly<Record<string, number>>) => Math.sign([...down].reduce((total, code) => total + (keys[code] ?? 0), 0));
  return { up: sum(UP_KEYS), out: sum(OUT_KEYS) };
}
