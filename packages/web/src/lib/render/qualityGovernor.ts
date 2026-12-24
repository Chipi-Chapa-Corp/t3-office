import type { ShadowQualityTier } from "../shadowSync.ts";

const SMOOTHING_MS = 350;
const LONGEST_SAMPLE_MS = 100;
const TOO_SLOW_MS = [25, 36, Number.POSITIVE_INFINITY] as const;
const SMOOTH_MS = 21;
const LOWER_AFTER_SEC = 1.2;
const LOWER_FROM_CRAWL_AFTER_SEC = 0.35;
const CRAWL_MS = 60;
const RAISE_AFTER_SEC = 5;
const RAISE_AFTER_LIMIT_SEC = 320;
const RAISE_BACKOFF = 4;
const RAISE_PROVEN_SEC = 60;

export class QualityGovernor {
  tier: ShadowQualityTier;
  #averageMs = 1000 / 60;
  #slowSec = 0;
  #smoothSec = 0;
  #raiseAfterSec = RAISE_AFTER_SEC;
  #sinceRaiseSec = Number.POSITIVE_INFINITY;

  constructor(tier: ShadowQualityTier) {
    this.tier = tier;
  }

  get headroom(): number {
    return Math.min(1, Math.max(0, (TOO_SLOW_MS[0] - this.#averageMs) / (TOO_SLOW_MS[0] - SMOOTH_MS)));
  }

  observe(frameMs: number): void {
    if (frameMs <= 2 || frameMs >= 2000) return;
    const sampleMs = Math.min(frameMs, LONGEST_SAMPLE_MS);
    const stepSec = sampleMs / 1000;
    this.#averageMs += (sampleMs - this.#averageMs) * (1 - Math.exp(-sampleMs / SMOOTHING_MS));
    this.#sinceRaiseSec += stepSec;
    if (this.#averageMs > TOO_SLOW_MS[this.tier]) {
      this.#slowSec += stepSec;
      this.#smoothSec = 0;
      if (this.#slowSec >= (this.#averageMs > CRAWL_MS ? LOWER_FROM_CRAWL_AFTER_SEC : LOWER_AFTER_SEC)) this.#lower();
    } else if (this.tier > 0 && this.#averageMs < SMOOTH_MS) {
      this.#smoothSec += stepSec;
      this.#slowSec = 0;
      if (this.#smoothSec >= this.#raiseAfterSec) this.#raise();
    } else {
      this.#slowSec = Math.max(0, this.#slowSec - stepSec / 2);
      this.#smoothSec = Math.max(0, this.#smoothSec - stepSec / 2);
    }
  }

  #lower(): void {
    this.#raiseAfterSec =
      this.#sinceRaiseSec < RAISE_PROVEN_SEC
        ? Math.min(this.#raiseAfterSec * RAISE_BACKOFF, RAISE_AFTER_LIMIT_SEC)
        : RAISE_AFTER_SEC;
    this.#slowSec = 0;
    this.tier = this.tier === 0 ? 1 : 2;
  }

  #raise(): void {
    this.#smoothSec = 0;
    this.#sinceRaiseSec = 0;
    this.tier = this.tier === 2 ? 1 : 0;
  }
}
