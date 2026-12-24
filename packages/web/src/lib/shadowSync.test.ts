import { describe, expect, it } from "vitest";
import {
  SHADOW_BOUND,
  type ShadowQualityTier,
  createShadowSyncState,
  getIdleShadowIntervalMs,
  getShadowMapSizeForTier,
  invalidateShadowSyncState,
  stepShadowSync,
} from "./shadowSync.ts";

describe("shadowSync", () => {
  it("refreshes on the first frame and snaps target to shadow texel grid", () => {
    const state = createShadowSyncState();
    const refreshed = stepShadowSync(state, 5.123, -3.456, 0.5, 22, 1000, 0, false, false);
    expect(refreshed).toBe(true);

    const texel = (SHADOW_BOUND * 2) / getShadowMapSizeForTier(0);
    expect(Math.abs(state.snappedX - 5.123)).toBeLessThanOrEqual(texel / 2 + 1e-9);
    expect(Math.abs(state.snappedZ - -3.456)).toBeLessThanOrEqual(texel / 2 + 1e-9);
    expect(state.lastUpdateAt).toBe(1000);
  });

  it("refreshes every frame without lag when a shadow caster moves at all quality tiers", () => {
    const tiers: readonly ShadowQualityTier[] = [0, 1, 2];
    for (const tier of tiers) {
      const state = createShadowSyncState();
      expect(stepShadowSync(state, 10, 10, 0.2, 20, 1000, tier, false, false)).toBe(true);

      for (let frame = 1; frame <= 20; frame += 1) {
        const now = 1000 + frame * 8;
        expect(stepShadowSync(state, 10, 10, 0.2, 20, now, tier, true, false)).toBe(true);
        expect(state.lastUpdateAt).toBe(now);
      }
    }
  });

  it("skips redundant refreshes when idle until the tier idle interval elapses", () => {
    const tiers: readonly ShadowQualityTier[] = [0, 1, 2];
    for (const tier of tiers) {
      const state = createShadowSyncState();
      const interval = getIdleShadowIntervalMs(tier);
      expect(stepShadowSync(state, 4, 6, 0.4, 21, 1000, tier, false, false)).toBe(true);
      expect(stepShadowSync(state, 4, 6, 0.4, 21, 1000 + interval - 1, tier, false, false)).toBe(
        false,
      );
      expect(stepShadowSync(state, 4, 6, 0.4, 21, 1000 + interval, tier, false, false)).toBe(true);
    }
  });

  it("refreshes immediately when camera target crosses a single shadow texel at any tier", () => {
    const tiers: readonly ShadowQualityTier[] = [0, 1, 2];
    for (const tier of tiers) {
      const state = createShadowSyncState();
      const texel = (SHADOW_BOUND * 2) / getShadowMapSizeForTier(tier);
      expect(stepShadowSync(state, 0, 0, 0.1, 20, 1000, tier, false, false)).toBe(true);
      expect(stepShadowSync(state, texel * 0.2, 0, 0.1, 20, 1016, tier, false, false)).toBe(false);
      expect(stepShadowSync(state, texel, 0, 0.1, 20, 1032, tier, false, false)).toBe(true);
    }
  });

  it("handles azimuth wrap-around without false refreshes and refreshes on real sun movement", () => {
    const state = createShadowSyncState();
    expect(stepShadowSync(state, 0, 0, Math.PI - 0.002, 20, 1000, 0, false, false)).toBe(true);
    expect(stepShadowSync(state, 0, 0, -Math.PI + 0.002, 20, 1016, 0, false, false)).toBe(false);
    expect(stepShadowSync(state, 0, 0, -Math.PI + 0.02, 20, 1032, 0, false, false)).toBe(true);
  });

  it("respects external needsUpdate flags and invalidation after quality tier changes", () => {
    const state = createShadowSyncState();
    expect(stepShadowSync(state, 2, 3, 0.5, 22, 1000, 0, false, false)).toBe(true);
    expect(stepShadowSync(state, 2, 3, 0.5, 22, 1016, 0, false, true)).toBe(true);
    expect(state.lastUpdateAt).toBe(1016);

    invalidateShadowSyncState(state);
    expect(stepShadowSync(state, 2, 3, 0.5, 22, 1020, 1, false, false)).toBe(true);
    expect(getShadowMapSizeForTier(0)).toBeGreaterThan(getShadowMapSizeForTier(1));
    expect(getShadowMapSizeForTier(1)).toBeGreaterThan(getShadowMapSizeForTier(2));
  });
});
