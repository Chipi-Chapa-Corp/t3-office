import type { Bench } from "@t3-office/protocol";

export const TOPPINGS = { sauce: "s", cheese: "c", salami: "p", mushrooms: "m", olives: "o", basil: "b" } as const;
export type Topping = keyof typeof TOPPINGS;
export const TOPPING_NAMES = Object.keys(TOPPINGS) as readonly Topping[];

const PHASES = { d: "dough", a: "air", o: "oven", b: "board" } as const;
type Phase = (typeof PHASES)[keyof typeof PHASES];

export interface Pie {
  readonly phase: Phase;
  readonly size: number;
  readonly toppings: readonly Topping[];
  readonly baked: number;
  readonly uneven: number;
  readonly side: 1 | -1;
  readonly eaten: number;
}

export type Move = Topping | "oven" | "throw" | "catch" | "clean" | "turn" | "out" | "eat" | "again";

export const SLICES = 8;
export const FULL = 4;
export const HUGE = 9;
export const FLIGHT = 1.15;
const CATCH = { early: 0.24, late: 0.2, clean: 0.085 } as const;
const HOLDS_TOPPINGS = 2;
const GOLDEN = 12;
const FIRE = { all: 0.72, near: 0.28, from: Math.PI / 2 } as const;
const CHARCOAL = 900;
const letterOf = Object.fromEntries(Object.entries(PHASES).map(([letter, phase]) => [phase, letter])) as Readonly<Record<Phase, string>>;
const byLetter = new Map(TOPPING_NAMES.map((name) => [TOPPINGS[name] as string, name]));

export const BALL: Pie = { phase: "dough", size: 0, toppings: [], baked: 0, uneven: 0, side: 1, eaten: 0 };

export const writePie = ({ phase, size, toppings, baked, uneven, side, eaten }: Pie): string =>
  [letterOf[phase], size, eaten, side > 0 ? "r" : "l", ...[baked, uneven].map((seconds) => `${Math.round(seconds * 10)}.`), ...toppings.map((name) => TOPPINGS[name])].join("");

export function readPie({ work }: Pick<Bench, "work">): Pie {
  const [, phase, size, eaten, side, baked, uneven, letters] = work.match(/^(.)(\d)(\d)(.)(\d+)\.(-?\d+)\.(.*)$/)!;
  return {
    phase: PHASES[phase as keyof typeof PHASES],
    size: Number(size),
    eaten: Number(eaten),
    side: side === "r" ? 1 : -1,
    baked: Number(baked) / 10,
    uneven: Number(uneven) / 10,
    toppings: [...letters!].map((letter) => byLetter.get(letter)!),
  };
}

export function after(pie: Pie, seconds: number): Pie {
  if (pie.phase === "air" && seconds > FLIGHT + CATCH.late) return { ...pie, phase: "dough", size: pie.size > FULL ? 0 : Math.max(0, pie.size - 1) };
  if (pie.phase !== "oven") return pie;
  const inside = Math.min(seconds, CHARCOAL - pie.baked);
  return { ...pie, baked: pie.baked + inside, uneven: pie.uneven + inside * pie.side };
}

export const towards = (slice: number): number => (slice / SLICES) * Math.PI * 2;
export const heatOf = ({ baked, uneven }: Pie, slice: number): number => (FIRE.all * baked + FIRE.near * Math.cos(towards(slice) - FIRE.from) * uneven) / GOLDEN;
export const isPerfect = (pie: Pie): boolean => Array.from({ length: SLICES }, (_, slice) => heatOf(pie, slice)).every((heat) => heat > 0.8 && heat < 1.3);
export function catchAt(seconds: number): "clean" | "catch" | null {
  if (seconds < FLIGHT - CATCH.early || seconds > FLIGHT + CATCH.late) return null;
  return Math.abs(seconds - FLIGHT) < CATCH.clean ? "clean" : "catch";
}

export function make(pie: Pie, move: Move): Pie | null {
  const isDough = pie.phase === "dough";
  const isLaid = pie.toppings.length > 0;
  switch (move) {
    case "throw":
      return isDough && !isLaid ? { ...pie, phase: "air" } : null;
    case "catch":
      return pie.phase === "air" ? { ...pie, phase: "dough", size: pie.size >= FULL ? 0 : pie.size + 1 } : null;
    case "clean":
      return pie.phase === "air" ? { ...pie, phase: "dough", size: pie.size + 1 } : null;
    case "oven":
      return isDough && isLaid ? { ...pie, phase: "oven" } : null;
    case "turn":
      return pie.phase === "oven" ? { ...pie, side: pie.side > 0 ? -1 : 1 } : null;
    case "out":
      return pie.phase === "oven" ? { ...pie, phase: "board" } : null;
    case "eat":
      return pie.phase === "board" && pie.eaten < SLICES ? { ...pie, eaten: pie.eaten + 1 } : null;
    case "again":
      return pie.phase === "board" ? BALL : null;
    default:
      return isDough && pie.size >= HOLDS_TOPPINGS && pie.size <= FULL && !pie.toppings.includes(move) ? { ...pie, toppings: [...pie.toppings, move] } : null;
  }
}
