const FOAMS = { from: 1.4, to: 8.4 } as const;
const BRUSHES = { from: 9.6, to: 18.6 } as const;
const DRIES = { from: 19.8, to: 25.8 } as const;
const HOME = 28.4;
const CLOSES_IN = 1;

export const PROGRAM_SECONDS = HOME;

export type Work = "rest" | "foam" | "brush" | "dry";

export interface Pass {
  readonly work: Work;
  readonly portal: number;
  readonly grip: number;
  readonly isLathered: boolean;
  readonly isClean: boolean;
}

const share = (seconds: number, { from, to }: { readonly from: number; readonly to: number }): number => Math.max(0, Math.min(1, (seconds - from) / (to - from)));
const isDuring = (seconds: number, { from, to }: { readonly from: number; readonly to: number }): boolean => seconds >= from && seconds < to;

export function passAt(seconds: number): Pass {
  const isBefore = seconds < DRIES.from;
  const portal = isBefore ? share(seconds, FOAMS) - share(seconds, BRUSHES) : share(seconds, DRIES) - share(seconds, { from: DRIES.to, to: HOME });
  return {
    work: isDuring(seconds, FOAMS) ? "foam" : isDuring(seconds, BRUSHES) ? "brush" : isDuring(seconds, DRIES) ? "dry" : "rest",
    portal,
    grip: share(seconds, { from: BRUSHES.from - CLOSES_IN, to: BRUSHES.from }) - share(seconds, { from: BRUSHES.to, to: BRUSHES.to + CLOSES_IN }),
    isLathered: seconds >= FOAMS.from && seconds < BRUSHES.to,
    isClean: seconds >= BRUSHES.from,
  };
}
