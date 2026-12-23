import { describe, expect, it } from "vitest";
import type { ShadowQualityTier } from "../shadowSync.ts";
import { QualityGovernor } from "./qualityGovernor.ts";

function run(governor: QualityGovernor, seconds: number, frameMs: (tier: ShadowQualityTier) => number): number {
  let changes = 0;
  for (let elapsed = 0; elapsed < seconds * 1000; ) {
    const { tier } = governor;
    const step = frameMs(tier);
    governor.observe(step);
    elapsed += step;
    if (governor.tier !== tier) changes += 1;
  }
  return changes;
}

describe("quality governor", () => {
  it.each([50, 60, 75, 144, 240])("returns to full quality after a hitch on a %i Hz display", (hertz) => {
    const governor = new QualityGovernor(0);
    run(governor, 4, () => 100);
    expect(governor.tier).toBe(2);
    run(governor, 15, () => 1000 / hertz);
    expect(governor.tier).toBe(0);
  });

  it("keeps full quality through a single long frame", () => {
    const governor = new QualityGovernor(0);
    run(governor, 5, () => 1000 / 60);
    governor.observe(400);
    run(governor, 5, () => 1000 / 60);
    expect(governor.tier).toBe(0);
  });

  it("settles on the quality the hardware can hold instead of flickering", () => {
    const governor = new QualityGovernor(0);
    const weakHardware = (tier: ShadowQualityTier) => (tier === 0 ? 1000 / 30 : 1000 / 60);
    run(governor, 600, weakHardware);
    expect(run(governor, 1200, weakHardware)).toBeLessThanOrEqual(8);
  });

  it("forgets old failures once full quality has held for a while", () => {
    const governor = new QualityGovernor(0);
    run(governor, 600, (tier) => (tier === 0 ? 1000 / 30 : 1000 / 60));
    run(governor, 400, () => 1000 / 60);
    expect(governor.tier).toBe(0);
    run(governor, 2, () => 1000 / 30);
    expect(governor.tier).toBe(1);
    run(governor, 7, () => 1000 / 60);
    expect(governor.tier).toBe(0);
  });
});
