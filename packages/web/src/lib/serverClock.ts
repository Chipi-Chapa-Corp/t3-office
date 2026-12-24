const MEANINGFUL_GAIN_MS = 20;

export function refineClockOffset(currentMs: number, serverTimeMs: number, nowMs: number): number {
  const sampleMs = serverTimeMs - nowMs;
  return sampleMs > currentMs + MEANINGFUL_GAIN_MS ? sampleMs : currentMs;
}
