import type { Vec } from "../../world/sculptor.ts";
import type { Whereabouts } from "./stroll.ts";
import { headingAt, pathOf } from "./track.ts";

const LINE = pathOf([[-1.75, 0, -0.75], [-0.9, 0, -1.55], [0.6, 0, -1.95], [1.85, 0, -2.35], [2.9, 0, -3.4], [3.08, 0, -4.6], [3.05, 0, -6.9], [2.85, 0, -8.3]]);
const HALF_HOUR = 1800;
const RESTS = 240;
const BURST = { seconds: 9, walks: 6 } as const;

function steady(seconds: number): number {
  const burst = Math.floor(seconds / BURST.seconds);
  return burst * BURST.seconds + Math.min(1, (seconds - burst * BURST.seconds) / BURST.walks) * BURST.seconds;
}

export function expressAt(clock: number): Whereabouts {
  const half = Math.floor(clock / HALF_HOUR);
  const share = Math.min(1, steady(clock - half * HALF_HOUR) / (HALF_HOUR - RESTS));
  const isOutward = half % 2 === 0;
  const way = (isOutward ? share : 1 - share) * LINE.length;
  return { at: LINE.at(way), look: headingAt(LINE, way) + (isOutward ? 0 : Math.PI) };
}

export const TERMINI: readonly Vec[] = [LINE.at(0), LINE.at(LINE.length)];
