import { BASS, GUITAR, type Tuning, UKULELE } from "./tunes.ts";

export interface Resonance {
  readonly hz: number;
  readonly q: number;
  readonly gain: number;
}

export interface Voice {
  readonly tuning: Tuning;
  readonly ring: number;
  readonly mellow: number;
  readonly softness: number;
  readonly pickAt: number;
  readonly rake: number;
  readonly direct: number;
  readonly body: readonly Resonance[];
  readonly drive: number;
  readonly top: number;
}

export type VoiceName = "dreadnought" | "classical" | "solid" | "hollow" | "bass" | "ukulele";

export const VOICES: Readonly<Record<VoiceName, Voice>> = {
  dreadnought: {
    tuning: GUITAR, ring: 4.2, mellow: 0.2, softness: 0.25, pickAt: 0.16, rake: 0.012, direct: 0.55, drive: 0, top: 9500,
    body: [{ hz: 98, q: 7, gain: 0.9 }, { hz: 196, q: 8, gain: 0.7 }, { hz: 385, q: 6, gain: 0.45 }, { hz: 2400, q: 1.2, gain: 0.5 }],
  },
  classical: {
    tuning: GUITAR, ring: 2.6, mellow: 0.42, softness: 0.66, pickAt: 0.24, rake: 0.017, direct: 0.5, drive: 0, top: 5200,
    body: [{ hz: 104, q: 8, gain: 1 }, { hz: 215, q: 7, gain: 0.85 }, { hz: 430, q: 5, gain: 0.5 }],
  },
  solid: {
    tuning: GUITAR, ring: 6.5, mellow: 0.12, softness: 0.3, pickAt: 0.11, rake: 0.01, direct: 0.9, drive: 2.6, top: 4300,
    body: [{ hz: 740, q: 0.9, gain: 0.4 }, { hz: 2600, q: 1.6, gain: 0.5 }],
  },
  hollow: {
    tuning: GUITAR, ring: 4.6, mellow: 0.26, softness: 0.45, pickAt: 0.21, rake: 0.013, direct: 0.8, drive: 1.1, top: 3600,
    body: [{ hz: 165, q: 4, gain: 0.4 }, { hz: 520, q: 1.4, gain: 0.45 }],
  },
  bass: {
    tuning: BASS, ring: 5.5, mellow: 0.4, softness: 0.72, pickAt: 0.2, rake: 0, direct: 1, drive: 0.8, top: 2100,
    body: [{ hz: 85, q: 1.4, gain: 0.5 }, { hz: 620, q: 1.2, gain: 0.35 }],
  },
  ukulele: {
    tuning: UKULELE, ring: 1.25, mellow: 0.38, softness: 0.55, pickAt: 0.28, rake: 0.011, direct: 0.55, drive: 0, top: 6200,
    body: [{ hz: 235, q: 7, gain: 0.7 }, { hz: 520, q: 6, gain: 0.65 }, { hz: 1100, q: 3, gain: 0.35 }],
  },
};
