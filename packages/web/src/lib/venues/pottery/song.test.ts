import { describe, expect, it } from "vitest";
import { type Clay, LUMP_OF_CLAY, readClay, RINGS, shapeClay, writeClay } from "./clay.ts";
import { formOf } from "./potter.ts";
import { Ear, hertzOf, hummedAt, MISSING, OLD_POTS, pitchOf, singsLike, PHRASE_SECONDS, songOf } from "./song.ts";

const FRAME = 1 / 30;
const HANDS_PER_SECOND = 0.5;

function throwByKeys(goal: Clay, seconds: number, reacts: number): number {
  let [clay, level] = [LUMP_OF_CLAY, 0];
  let way = 1;
  let [up, out, decided] = [0, 0, -Infinity];
  for (let time = 0; time < seconds; time += FRAME) {
    if (singsLike(clay, goal)) return time;
    if (time - decided >= reacts) {
      decided = time;
      if (level >= 1) way = -1;
      if (level <= 0) way = 1;
      const missed = clay.radii.map((radius, ring) => goal.radii[ring]! - radius);
      const worst = missed.reduce((most, by, ring) => (Math.abs(by) > Math.abs(missed[most]!) ? ring : most), 0);
      const away = worst / (RINGS - 1) - level;
      const isShaping = clay.raised >= 0.95;
      up = isShaping ? (Math.abs(away) > 0.04 ? Math.sign(away) : 0) : way;
      out = isShaping && Math.abs(away) < 0.1 ? Math.sign(missed[worst]!) : 0;
    }
    const next = Math.max(0, Math.min(1, level + up * HANDS_PER_SECOND * FRAME));
    if (up || out) clay = shapeClay(clay, { level: next, push: out, lift: (next - level) / FRAME }, FRAME);
    level = next;
  }
  return Infinity;
}

describe("the song of a pot", () => {
  it("is as long as the pot is high, low where it is wide and high where it is narrow", () => {
    for (const clay of OLD_POTS) {
      const song = songOf(clay);
      expect(song.reduce((sum, { steps }) => sum + steps, 0)).toBe(RINGS);
      expect(song.length).toBeGreaterThan(3);
      const [widest, narrowest] = [Math.max(...clay.radii), Math.min(...clay.radii)];
      expect(hertzOf(pitchOf(widest))).toBe(Math.min(...song.map(({ pitch }) => hertzOf(pitch))));
      expect(hertzOf(pitchOf(narrowest))).toBe(Math.max(...song.map(({ pitch }) => hertzOf(pitch))));
    }
  });

  it("reaches everybody whole, also when the picture stutters or the news comes late", () => {
    const song = songOf(OLD_POTS[5]!);
    const heardWith = (frame: number, late: number) => {
      const ear = new Ear();
      return Array.from({ length: Math.ceil((PHRASE_SECONDS - late) / frame) }, (_, i) => ear.catches("a", song, late + i * frame)).filter((note) => note !== null);
    };
    for (const frame of [1 / 144, 1 / 60, 1 / 12]) expect(heardWith(frame, 0)).toEqual(song);
    expect(heardWith(1 / 60, 0.15)).toEqual(song);
    expect(heardWith(1 / 60, 1.7)).toEqual(song.filter(({ from, steps }) => (from + steps) * 0.2 > 1.7));
  });

  it("is hummed by the potter with a gap where a phrase is missing", () => {
    const phrases = OLD_POTS.map((_, nth) => hummedAt(640 + (nth + 0.5) * PHRASE_SECONDS)?.song ?? null);
    expect(phrases).toEqual(OLD_POTS.map((clay, nth) => (nth === MISSING ? null : songOf(clay))));
  });

  it("survives being written down and read again", () => {
    for (const clay of OLD_POTS) expect(singsLike(readClay(writeClay(clay)), clay)).toBe(true);
  });

  it("belongs to one old pot only, and none of the potter's own pots sings the missing one", () => {
    for (const [i, clay] of OLD_POTS.entries()) expect(OLD_POTS.filter((other) => singsLike(clay, other))).toEqual([OLD_POTS[i]]);
    for (let seed = 0; seed < 30; seed += 1) expect(singsLike(formOf(seed), OLD_POTS[MISSING]!)).toBe(false);
  });

  it("can be thrown again by a visitor with four keys within a minute, also by one who is slow to react", () => {
    for (const reacts of [0, 0.2, 0.4]) expect(throwByKeys(OLD_POTS[MISSING]!, 90, reacts)).toBeLessThan(60);
  });

  it("is not found by pulling up a plain cylinder", () => {
    for (let radius = 0.03; radius < 0.15; radius += 0.004) expect(singsLike({ radii: Array.from({ length: RINGS }, () => radius), raised: 1 }, OLD_POTS[MISSING]!)).toBe(false);
  });
});
