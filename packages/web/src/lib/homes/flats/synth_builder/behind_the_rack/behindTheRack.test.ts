import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { bakeVenue } from "../../../../../../bake/bakeVenue.ts";
import { Rehearsal } from "../../../../elsewhere/testing/rehearse.ts";
import { MODELS } from "./models.ts";
import { UNISON } from "./name.ts";
import place from "./place.ts";
import { BARS, HALL, PLATE, STEP_SPOTS, STUDIO } from "./sizes.ts";
import { DELAY } from "./tape.ts";
import { ASKED, besides, type Footing, isAnswered, readVoices, strike } from "./voices.ts";
import { heightOf, PERIODS, phaseAt, readRate, turnRate } from "./wave.ts";

const MOST = { zipped: 400 * 1024, corners: 48_000 } as const;
const facts = (inside: Rehearsal) => new Set(inside.log.map(({ what }) => what));

function cross(inside: Rehearsal, steps: readonly number[]): void {
  for (const step of steps) {
    const [x, , z] = STEP_SPOTS[step]!;
    if (!readVoices(inside.notes.get("voices") ?? null).includes(step)) inside.press(`Light step ${step + 1}`);
    expect(inside.walk(x, z), `step ${step + 1} from ${inside.at}`).toBe(true);
  }
}

function solveRing(inside: Rehearsal): void {
  expect(inside.walk(0, -0.3)).toBe(true);
  cross(inside, [0, 7, 6, 5, 4]);
  expect(inside.walk(0.7, 5)).toBe(true);
  expect(facts(inside).has("door")).toBe(false);
  inside.press("Light step 4");
  inside.wait(2);
  expect(facts(inside).has("door")).toBe(true);
}

function rideWave(inside: Rehearsal): void {
  expect(inside.walk(0.6, 11)).toBe(true);
  inside.press("Turn the rate");
  inside.press("Turn the rate");
  expect(inside.walk(0, 11.8)).toBe(true);
  const [first, last] = [BARS.from + BARS.deep / 2, BARS.from + (BARS.count - 0.5) * BARS.deep];
  const phase = () => phaseAt(readRate(inside.notes.get("rate")!), inside.clock);
  for (let waited = 0; heightOf(0, phase()) > 0.05 && waited < 30; waited += 0.05) inside.wait(0.05);
  expect(inside.walk(0, first)).toBe(true);
  for (let waited = 0; inside.at[1] < BARS.top - 0.03 && waited < 30; waited += 0.05) inside.wait(0.05);
  for (let waited = 0; inside.at[2] < last - 0.1 && waited < 30; waited += 0.05) {
    const crest = BARS.from + ((phase() - Math.PI) / (Math.PI * 2)) * BARS.count * BARS.deep + BARS.deep / 2;
    if (crest > inside.at[2] + 0.1) inside.walk(0, Math.min(last, crest));
    else inside.wait(0.05);
  }
  expect(inside.walk(0, HALL.from + 0.6)).toBe(true);
}

function playWithYourself(inside: Rehearsal): void {
  expect(inside.walk(PLATE.record[0], PLATE.record[2])).toBe(true);
  inside.wait(2.5);
  expect(inside.walk(0, HALL.middle - 0.6)).toBe(true);
  inside.wait(DELAY - 2);
  expect(inside.walk(0, HALL.middle + 1.2)).toBe(true);
  expect(inside.walk(PLATE.left[0], PLATE.left[2])).toBe(true);
  inside.wait(1.5);
  expect(facts(inside).has("exit")).toBe(false);
  expect(inside.walk(PLATE.right[0], PLATE.right[2])).toBe(true);
  inside.wait(DELAY);
  expect(facts(inside).has("exit")).toBe(true);
}

describe("the other side of Juno's wall", () => {
  it("is solved on foot by somebody alone: four voices, one wave, an echo, and then no delay", () => {
    const inside = new Rehearsal(place, "alone");
    solveRing(inside);
    cross(inside, [4]);
    rideWave(inside);
    playWithYourself(inside);
    expect(inside.walk(0, HALL.to - 0.7)).toBe(true);
    expect(inside.walk(0, STUDIO.from + 1.4)).toBe(true);
    expect(inside.walk(1.2, 42)).toBe(true);
    inside.press("Turn the delay to nothing");
    expect(facts(inside).has(UNISON)).toBe(true);
    inside.walk(-1.5, 43);
    inside.press("Climb back through the rack");
    expect(inside.isLeft).toBe(true);
  });

  it("never holds more than four steps, and can always be answered from wherever somebody stands", () => {
    const keyOf = (footing: Footing, voices: readonly number[]) => `${footing}|${voices.join()}`;
    const start = [keyOf("near deck", readVoices(null)), "near deck" as Footing, readVoices(null)] as const;
    const seen = new Map<string, readonly string[]>();
    const queue: (readonly [string, Footing, readonly number[]])[] = [start];
    const answered = new Set<string>();
    for (const [key, footing, voices] of queue) {
      if (seen.has(key)) continue;
      expect(voices.length).toBe(4);
      const next: (readonly [string, Footing, readonly number[]])[] = besides(footing).map((step) => {
        const lit = strike(voices, step);
        return voices.includes(step) ? [keyOf(step, lit), step, lit] : [keyOf(footing, lit), footing, lit];
      });
      if (footing === 0) next.push([keyOf("near deck", voices), "near deck", voices]);
      if (footing === 4) next.push([keyOf("far deck", voices), "far deck", voices]);
      seen.set(key, next.map(([to]) => to));
      if (isAnswered(voices)) answered.add(key);
      queue.push(...next);
    }
    for (let grown = true; grown; ) {
      const before = answered.size;
      for (const [key, next] of seen) if (next.some((to) => answered.has(to))) answered.add(key);
      grown = answered.size > before;
    }
    expect(answered.size).toBe(seen.size);
    expect(isAnswered([...ASKED])).toBe(true);
  });

  it("lets nobody fall further than back to the first deck", () => {
    const inside = new Rehearsal(place, "fallen");
    expect(inside.walk(0, 1)).toBe(true);
    inside.notes.set("voices", { id: "voices", work: "2 3 4 5", by: "friend", at: inside.clock * 1000 });
    inside.wait(0.5);
    expect(inside.at[1]).toBeCloseTo(0);
    expect(inside.at[2]).toBeLessThan(0);
  });

  it("keeps the wave where it is when somebody turns the rate", () => {
    const rate = { nth: 0, phase: 1.3, since: 100 };
    for (const [i] of PERIODS.entries()) {
      const before = { ...rate, nth: i };
      const after = readRate({ work: turnRate(before, 107.3), at: 107_300 });
      expect(Math.cos(phaseAt(after, 107.3) - phaseAt(before, 107.3))).toBeCloseTo(1, 4);
    }
  });

  it("weighs no more than a venue may", () => {
    expect(gzipSync(Buffer.from(bakeVenue(MODELS))).length).toBeLessThan(MOST.zipped);
    expect(Object.values(MODELS).reduce((corners, carve) => corners + carve().build().position.length / 4, 0)).toBeLessThan(MOST.corners);
  });
});
