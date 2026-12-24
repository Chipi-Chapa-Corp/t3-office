import type { Vec } from "../../world/sculptor.ts";
import { RING } from "./sizes.ts";
import { loopOf, rounded, type Track } from "./track.ts";

const { inner, outer, gap, floor, water, arch, tower } = RING;
const FULL = Math.PI * 2;
export const MIDDLE = (inner + outer) / 2;
export const TOWER_ENDS = gap + tower;
const BANK = gap + tower / 2;
const DEPTH = (floor + 0.12 + water) / 2;
const OVERHEAD = (arch.low + arch.high) / 2;
const HALFWAY_UP = (DEPTH + OVERHEAD) / 2;
const [STEPS, OVER] = [60, 6];

export function onRing(angle: number, radius: number, up: number): Vec {
  return [RING.x + Math.sin(angle) * radius, up, RING.z + Math.cos(angle) * radius];
}

const swimAt = (angle: number, up: number): Vec => onRing(angle, MIDDLE, up);
const around = Array.from({ length: STEPS + 1 }, (_, i) => swimAt(BANK + (i / STEPS) * (FULL - BANK * 2), DEPTH));
const over = Array.from({ length: OVER + 1 }, (_, i) => swimAt((i / OVER) * BANK * 2 - BANK, OVERHEAD));

export const WATERWAY: Track = loopOf(rounded([...around, swimAt(-BANK, HALFWAY_UP), ...over, swimAt(BANK, HALFWAY_UP)], 2));

export function angleOf([x, , z]: Vec): number {
  const angle = Math.atan2(x - RING.x, z - RING.z);
  return Math.min(FULL - BANK, Math.max(BANK, angle < 0 ? angle + FULL : angle));
}

export const angleAt = (way: number): number => BANK + way / MIDDLE;
export const wayTo = (spot: Vec): number => (angleOf(spot) - BANK) * MIDDLE;

export function roominess(up: number): number {
  return up > water - 0.15 ? 0.36 : 1;
}

export function isInWater([x, up, z]: Vec, body: number): boolean {
  const [angle, radius] = [Math.abs(Math.atan2(x - RING.x, z - RING.z)), Math.hypot(x - RING.x, z - RING.z)];
  if (radius < inner + body || radius > outer - body) return false;
  const [clear, isOverhead] = [body / MIDDLE, up > arch.low + body && up < arch.high - body];
  if (angle < gap + clear) return isOverhead;
  return up > floor + body && up < (angle < TOWER_ENDS - clear ? arch.high : water) - body;
}
