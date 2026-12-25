import { describe, expect, it } from "vitest";
import { type Foothold, Floors, GROUND_FLOOR } from "../../world/floors.ts";
import { toWorldSpot } from "../../world/plan.ts";
import { digOldKiln, PASSAGE, sunkAt, wallAt } from "./plan.ts";
import { KILN, KILN_AT } from "../pottery/sizes.ts";
import { MISSING, OLD_POTS } from "../pottery/song.ts";

const YARD = { x: 40, y: 0.12, z: -25, rotY: 0.7 };
const PACE = 0.05;
const PRESSED = 100;
const [UP, DOWN] = [PRESSED, PRESSED + 60];
const kiln = digOldKiln((clock) => sunkAt({ work: "down", at: PRESSED * 1000 }, clock));
const floors = new Floors([{ ...YARD, pits: [kiln.pit], pieces: kiln.pieces }], () => YARD.y);
const middleOf = ({ out: [back, front] }: (typeof kiln.chambers)[number]) => (back + front) / 2;

function walk(from: Foothold, across: number, out: number, clock = DOWN): { readonly at: Foothold; readonly steepest: number } {
  const goal = toWorldSpot(YARD, across, out);
  const paces = Math.ceil(Math.hypot(goal.x - from.x, goal.z - from.z) / PACE);
  const [stepX, stepZ] = [(goal.x - from.x) / paces, (goal.z - from.z) / paces];
  let [at, steepest] = [from, 0];
  for (let i = 0; i < paces; i += 1) {
    const next = floors.walk(at, { x: at.x + stepX, z: at.z + stepZ }, clock);
    steepest = Math.max(steepest, Math.abs(floors.levelOf(next, clock) - floors.levelOf(at, clock)));
    at = next;
  }
  return { at, steepest };
}

function standIn(across: number, level: number, out: number, clock = DOWN): Foothold {
  const spot = toWorldSpot(YARD, across, out);
  return { ...spot, floor: floors.under(spot.x, YARD.y + level, spot.z, clock).floor };
}

describe("the oldest kiln", () => {
  it("has a chamber for every phrase of the old song, each wider, higher and deeper than the one above it", () => {
    expect(kiln.chambers).toHaveLength(OLD_POTS.length);
    expect(kiln.chambers[MISSING]).toBeDefined();
    for (const [i, below] of kiln.chambers.entries()) {
      const above = kiln.chambers[i - 1];
      if (!above) continue;
      expect(below.halfWidth).toBeGreaterThan(above.halfWidth);
      expect(below.height).toBeGreaterThan(above.height);
      expect(below.floor).toBeLessThan(above.floor);
      expect(below.out[1]).toBeLessThan(above.out[0]);
    }
  });

  it("carries whoever stands in the shop's kiln down with its floor, and on foot to the last chamber and back", () => {
    const last = kiln.chambers.at(-1)!;
    const inside = standIn(KILN_AT[0], KILN.floor, KILN_AT[2], UP);
    expect(floors.levelOf(inside, UP)).toBeCloseTo(YARD.y + KILN.floor);
    let level = floors.levelOf(inside, UP);
    for (let clock = UP; clock < DOWN; clock += 1 / 60) {
      const next = floors.levelOf(floors.walk(inside, inside, clock), clock);
      expect(level - next).toBeGreaterThanOrEqual(0);
      expect(level - next).toBeLessThan(0.02);
      level = next;
    }
    const down = walk(inside, KILN_AT[0], middleOf(last));
    expect(floors.levelOf(down.at, DOWN)).toBeCloseTo(YARD.y + last.floor);
    expect(down.steepest).toBeLessThan(0.21);
    const back = walk(down.at, KILN_AT[0], KILN_AT[2]);
    expect(back.at.floor).toBe(inside.floor);
  });

  it("brings the floor back up, and leaves it there when nobody ever pressed", () => {
    expect(sunkAt(null, 5)).toBe(0);
    expect(sunkAt({ work: "up", at: 1_000 }, 60)).toBe(0);
    expect(sunkAt({ work: "up", at: 1_000 }, 1)).toBe(sunkAt({ work: "down", at: 1_000 }, 60));
  });

  it("lets you step up to every niche and never through a wall", () => {
    for (const chamber of kiln.chambers) {
      const from = standIn(KILN_AT[0], chamber.floor, middleOf(chamber));
      const [across, up, out] = chamber.niche;
      const { at } = walk(from, across, out);
      const niche = toWorldSpot(YARD, across, out);
      expect(Math.hypot(at.x - niche.x, at.z - niche.z)).toBeLessThan(0.6);
      expect(up - chamber.floor).toBeGreaterThan(0.9);
      const outside = walk(from, KILN_AT[0] + chamber.halfWidth + 3, middleOf(chamber)).at;
      expect(Math.hypot(outside.x - from.x, outside.z - from.z)).toBeLessThan(chamber.halfWidth + 0.01);
      expect(outside.floor).not.toBe(GROUND_FLOOR);
    }
  });

  it("keeps the eyes out of the bricks, wherever one stands and however tall one is", () => {
    for (const up of [1.4, 1.6, 1.85]) {
      for (const { out: [back, front], floor, ...vault } of kiln.chambers) {
        for (let out = back - 0.5; out < front; out += 0.05) {
          const room = kiln.roomForEyes(out, floor + up);
          expect(room).toBeGreaterThan(0);
          if (out > back) expect(room).toBeLessThan(wallAt(vault, up) - 0.1);
          if (out < back + 0.14) expect(room).toBeLessThan(wallAt(PASSAGE, up) - 0.08);
        }
        expect(kiln.roomForEyes((back + front) / 2, floor + up)).toBeGreaterThan(0.75);
      }
    }
  });

  it("is never noticed above: people cross the shop behind the kiln and the yard on solid ground, up or down", () => {
    for (const clock of [UP, DOWN]) {
      for (const across of [-1.4, KILN_AT[0], 1.6]) {
        const from = standIn(across, 0, KILN_AT[2] - KILN.radius - 0.4, clock);
        const { at, steepest } = walk(from, across, kiln.chambers.at(-1)!.out[0] - 2, clock);
        expect(at.floor).toBe(GROUND_FLOOR);
        expect(steepest).toBe(0);
      }
    }
    for (const chamber of kiln.chambers) expect(chamber.floor + chamber.height).toBeLessThan(-0.3);
  });
});
