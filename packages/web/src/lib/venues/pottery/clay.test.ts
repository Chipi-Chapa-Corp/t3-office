import { describe, expect, it } from "vitest";
import { type Clay, heightOf, innerRadius, LUMP_OF_CLAY, RADIUS, readClay, RINGS, shapeClay, writeClay } from "./clay.ts";

const FRAME = 1 / 60;

function work(clay: Clay, seconds: number, hands: (share: number) => Parameters<typeof shapeClay>[1]): Clay {
  const frames = Math.round(seconds / FRAME);
  return Array.from({ length: frames }, (_, i) => i / frames).reduce((shaped, share) => shapeClay(shaped, hands(share), FRAME), clay);
}

const pullUp = (clay: Clay, strokes: number) => work(clay, strokes * 2, (share) => ({ level: (share * strokes) % 1, push: 0, lift: 0.5 }));
const amountOf = (clay: Clay) => (heightOf(clay) * clay.radii.reduce((sum, r) => sum + r * r - clay.raised * innerRadius(r, clay.raised) ** 2, 0)) / RINGS;

describe("clay on the wheel", () => {
  it("rises when the hands pull it up, and keeps its amount", () => {
    const pulled = pullUp(LUMP_OF_CLAY, 5);
    expect(heightOf(pulled)).toBeGreaterThan(heightOf(LUMP_OF_CLAY) * 1.8);
    expect(amountOf(pulled)).toBeCloseTo(amountOf(LUMP_OF_CLAY), 6);
  });

  it("grows taller when squeezed and lower when opened", () => {
    const pot = pullUp(LUMP_OF_CLAY, 5);
    const squeezed = work(pot, 1, (share) => ({ level: share, push: -0.5, lift: 0 }));
    const opened = work(pot, 1, (share) => ({ level: share, push: 0.5, lift: 0 }));
    expect(heightOf(squeezed)).toBeGreaterThan(heightOf(pot));
    expect(heightOf(opened)).toBeLessThan(heightOf(pot));
  });

  it("gives way where the hands are and hardly anywhere else", () => {
    const pot = pullUp(LUMP_OF_CLAY, 5);
    const necked = work(pot, 0.6, () => ({ level: 0.8, push: -1, lift: 0 }));
    const change = necked.radii.map((radius, ring) => pot.radii[ring]! - radius);
    expect(change.indexOf(Math.max(...change)) / (RINGS - 1)).toBeCloseTo(0.8, 1);
    expect(Math.abs(change[0]!)).toBeLessThan(0.001);
  });

  it("stays a pot whatever the hands do", () => {
    for (const push of [-1, 1]) {
      const { radii, raised } = work(pullUp(LUMP_OF_CLAY, 5), 20, (share) => ({ level: (share * 7) % 1, push, lift: 0.3 }));
      for (const radius of radii) expect(radius).toBeGreaterThanOrEqual(RADIUS.least);
      for (const radius of radii) expect(radius).toBeLessThanOrEqual(RADIUS.most);
      expect(raised).toBeLessThanOrEqual(1);
    }
  });

  it("is remembered in 17 characters to within a few millimetres", () => {
    const pot = work(pullUp(LUMP_OF_CLAY, 4), 2, (share) => ({ level: share, push: Math.sin(share * 9), lift: 0 }));
    const text = writeClay(pot);
    expect(text).toMatch(/^[0-9a-z]{17}$/);
    readClay(text).radii.forEach((radius, ring) => expect(Math.abs(radius - pot.radii[ring]!)).toBeLessThan(0.0021));
    expect(writeClay(readClay(text))).toBe(text);
  });
});
