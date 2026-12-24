import type { Recipes } from "../venues/venue.ts";
import { Carver } from "../world/carver.ts";
import { carriage, chin, desk, digit, eyes, machine, onTop, page, plainDesk } from "./furniture.ts";
import { distant, sitting, walking } from "./habit.ts";
import { HABITS, MACHINE, TASKS } from "./seat.ts";

type Named = readonly [string, () => Carver];

const drawn = (seed: number, reach: number, draw: (a: Carver) => void) => () => {
  const a = new Carver(seed, reach);
  draw(a);
  return a;
};

export const SITTERS: Recipes = Object.fromEntries(HABITS.flatMap((habit, i): Named[] => [
  [`sitter_${i}_fine`, drawn(habit.seed, 0.25, (a) => sitting(a, habit, true))],
  [`sitter_${i}`, drawn(habit.seed, 0.25, (a) => sitting(a, habit, false))],
  [`sitter_${i}#far`, drawn(habit.seed, 0.25, (a) => distant(a, habit, true))],
]));

export const WALKERS: Recipes = Object.fromEntries(HABITS.flatMap((habit, i): Named[] => [
  [`walker_${i}_fine`, drawn(habit.seed + 1, 0.25, (a) => walking(a, habit, true))],
  [`walker_${i}`, drawn(habit.seed + 1, 0.25, (a) => walking(a, habit, false))],
  [`walker_${i}#far`, drawn(habit.seed + 1, 0.25, (a) => distant(a, habit, false))],
]));

export const DESKWORK: Recipes = {
  ...Object.fromEntries(TASKS.map((task, i) => [`top_${task}`, drawn(9640 + i, 0.2, (a) => onTop(a, task))])),
  desk_fine: drawn(9639, 0.2, desk),
  machine: drawn(9648, 0.15, (a) => machine(a, MACHINE)),
  desk: drawn(9643, 0.25, (a) => plainDesk(a, false)),
  "desk#far": drawn(9644, 0.25, (a) => plainDesk(a, true)),
  carriage: drawn(9645, 0.05, carriage),
  page: drawn(9646, 0, page),
  eyes: drawn(9647, 0, eyes),
  chin: drawn(9649, 0.1, chin),
};

export const DIGITS: Recipes = Object.fromEntries(Array.from({ length: 10 }, (_, value) => [`digit_${value}`, drawn(9650 + value, 0, (a) => digit(a, value))]));
