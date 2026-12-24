import type { Bench } from "@t3-office/protocol";
import { MOST_IN_A_DRUM, MOST_SPOONS, readDrum, washOf } from "./drum.ts";
import { DYES } from "./dye.ts";
import type { Wash } from "./room.ts";
import { RAIL } from "./sizes.ts";
import { phaseAt } from "./washCycle.ts";

export const DYE_NAMES = ["white", "red", "orange", "yellow", "green", "teal", "blue", "violet", "pink", "charcoal", "brown", "grey"] as const satisfies { readonly [K in keyof typeof DYES]: string };
export const PILES = [
  { at: [2.1, -1.1], dyes: [0, 1, 0, 6, 3] },
  { at: [1.55, -8.25], dyes: [8, 0, 5, 7, 2] },
  { at: [0.05, -4], dyes: [4, 0, 3, 11, 1] },
] as const;
const FORGOTTEN_AFTER = 180;
const COLOUR = 6;

export type Held = { readonly kind: "piece"; readonly dye: number } | { readonly kind: "soap"; readonly powder: number } | { readonly kind: "wash"; readonly color: number };
export type Chore = "throw" | "pour" | "start" | "empty";

export function writeHeld(held: Held | null): string {
  if (!held) return "";
  if (held.kind === "wash") return `w${toHex(held.color)}`;
  return held.kind === "soap" ? `s${held.powder}` : `p${held.dye.toString(36)}`;
}

export function heldIn(note: Bench | null, clock: number): Held | null {
  if (!note || note.work === "" || clock - note.at / 1000 > FORGOTTEN_AFTER) return null;
  const rest = note.work.slice(1);
  if (note.work.startsWith("w")) return { kind: "wash", color: parseInt(rest, 16) };
  return note.work.startsWith("s") ? { kind: "soap", powder: Number(rest) } : { kind: "piece", dye: parseInt(rest, 36) };
}

export function handOf(you: string, hands: readonly (Bench | null)[], clock: number): number | null {
  const own = hands.findIndex((hand) => hand?.by === you);
  if (own >= 0) return own;
  const free = hands.findIndex((hand) => heldIn(hand, clock) === null);
  return free >= 0 ? free : null;
}

export function washIn(note: Bench | null): Wash | null {
  return note ? washOf(readDrum(note.work), note.at / 1000) : null;
}

export function choreAt(note: Bench | null, held: Held | null, clock: number): Chore | null {
  const drum = readDrum(note?.work ?? "l0");
  if (drum.isRunning) return held === null && phaseAt(clock - note!.at / 1000) === "done" ? "empty" : null;
  if (held === null) return drum.load.length > 0 ? "start" : null;
  if (held.kind === "piece") return drum.load.length < MOST_IN_A_DRUM ? "throw" : null;
  return held.kind === "soap" && drum.load.length > 0 && drum.spoons < MOST_SPOONS ? "pour" : null;
}

export function readRail(note: Bench | null): readonly number[] {
  return (note?.work.match(/.{6}/g) ?? []).map((color) => parseInt(color, 16));
}

export function hangUp(rail: readonly number[], color: number): string {
  return [color, ...rail].slice(0, RAIL.hangers).map(toHex).join("");
}

function toHex(color: number): string {
  return color.toString(16).padStart(COLOUR, "0");
}
