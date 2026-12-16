export type ShadowQualityTier = 0 | 1 | 2;

export const SHADOW_BOUND = 23;
export const SHADOW_MAP_SIZE = 1536;

export interface ShadowSyncState {
  lastX: number;
  lastZ: number;
  lastAz: number;
  lastEl: number;
  lastUpdateAt: number;
  snappedX: number;
  snappedZ: number;
}

export function createShadowSyncState(): ShadowSyncState {
  return {
    lastX: Number.NaN,
    lastZ: Number.NaN,
    lastAz: Number.NaN,
    lastEl: Number.NaN,
    lastUpdateAt: 0,
    snappedX: 0,
    snappedZ: 0,
  };
}

export function getShadowMapSizeForTier(tier: ShadowQualityTier): number {
  return tier === 0 ? SHADOW_MAP_SIZE : tier === 1 ? 1024 : 768;
}

export function getIdleShadowIntervalMs(tier: ShadowQualityTier): number {
  return tier === 0 ? 1000 : tier === 1 ? 1800 : 3000;
}

export function invalidateShadowSyncState(state: ShadowSyncState): void {
  state.lastX = Number.NaN;
  state.lastZ = Number.NaN;
  state.lastAz = Number.NaN;
  state.lastEl = Number.NaN;
}

export function stepShadowSync(
  state: ShadowSyncState,
  camX: number,
  camZ: number,
  sunAz: number,
  sunEl: number,
  now: number,
  qualityTier: ShadowQualityTier,
  shadowCasterMoved: boolean,
  alreadyNeedsUpdate: boolean,
): boolean {
  const mapSize = getShadowMapSizeForTier(qualityTier);
  const texel = (SHADOW_BOUND * 2) / mapSize;
  const snappedX = Math.round(camX / texel) * texel;
  const snappedZ = Math.round(camZ / texel) * texel;

  let azDiff = Math.abs(sunAz - state.lastAz);
  if (azDiff > Math.PI) azDiff = Math.PI * 2 - azDiff;

  const shadowTargetMoved =
    !Number.isFinite(state.lastX) ||
    Math.hypot(snappedX - state.lastX, snappedZ - state.lastZ) >= texel * 0.5;
  const sunAngleChanged =
    !Number.isFinite(state.lastAz) ||
    azDiff > 0.008 ||
    Math.abs(sunEl - state.lastEl) > 0.06;
  const idleElapsed = now - state.lastUpdateAt >= getIdleShadowIntervalMs(qualityTier);

  const shouldRefresh =
    alreadyNeedsUpdate ||
    shadowCasterMoved ||
    shadowTargetMoved ||
    sunAngleChanged ||
    idleElapsed;

  if (!shouldRefresh) {
    return false;
  }

  state.snappedX = snappedX;
  state.snappedZ = snappedZ;
  state.lastX = snappedX;
  state.lastZ = snappedZ;
  state.lastAz = sunAz;
  state.lastEl = sunEl;
  state.lastUpdateAt = now;
  return true;
}
