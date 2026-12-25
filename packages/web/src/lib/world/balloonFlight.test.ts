import { expect, it } from "vitest";
import { flameIn, isFlying, MOORED, poseIn, pullCord, TOP } from "./balloonFlight.ts";

const START = 1_798_000_000;
const STEP = 0.05;
const FASTEST = 2.2;
const launched = pullCord(MOORED, START);
const times = Array.from({ length: 130 / STEP }, (_, i) => START + i * STEP);

function fastest(flight: typeof launched): number {
  return times.reduce((most, now) => Math.max(most, Math.abs(poseIn(flight, now + STEP).lift - poseIn(flight, now).lift) / STEP), 0);
}

it("goes up to the top, comes down by itself and never jerks", () => {
  const lifts = times.map((now) => poseIn(launched, now).lift);
  expect(Math.max(...lifts)).toBeCloseTo(TOP);
  expect(lifts.at(-1)).toBe(0);
  expect(fastest(launched)).toBeLessThan(FASTEST);
});

it("comes down earlier when somebody pulls the cord at the top, but not on the way up", () => {
  expect(pullCord(launched, START + 10).lowered).toBe(0);
  const lowered = pullCord(launched, START + 30);
  expect(poseIn(lowered, START + 58.5).lift).toBe(0);
  expect(fastest(lowered)).toBeLessThan(FASTEST);
  expect(pullCord(lowered, START + 40).lowered).toBe(lowered.lowered);
});

it("shows the flame for everybody at a pull and in puffs on the way up", () => {
  expect(flameIn(MOORED, START)).toBe(0);
  expect(flameIn(launched, START + 0.5)).toBe(1);
  expect(flameIn(launched, START + 3)).toBe(0);
  expect(flameIn(launched, START + 5)).toBe(1);
  expect(flameIn(pullCord(launched, START + 50), START + 50.5)).toBe(1);
});

it("starts a new flight after the last one", () => {
  expect(isFlying(launched, START + 120)).toBe(false);
  expect(pullCord(launched, START + 120)).toEqual({ launched: START + 120, lowered: 0, pulled: START + 120 });
});
