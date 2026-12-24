import type { Placement } from "../world/plan.ts";

export interface Knock {
  readonly seconds: number;
  readonly sway: number;
  readonly turns?: number;
  readonly isFlickering?: true;
  readonly splashes?: number;
}

const SWINGS = 24;
const FLICKERS_PER_SECOND = 17;
const MOSTLY_OUT = 0.65;

const left = (seconds: number, { seconds: whole }: Knock) => Math.max(0, 1 - seconds / whole);

export function swayed(placement: Placement, knock: Knock, seconds: number): Placement {
  const rest = left(seconds, knock);
  const { pitch = 0, roll = 0, rotY } = placement;
  const swing = knock.sway * rest * rest * Math.sin(seconds * SWINGS);
  return { ...placement, pitch: pitch + swing, roll: roll + swing / 2, rotY: rotY + (knock.turns ?? 0) * (1 - rest ** 3) * Math.PI * 2 };
}

export function isOut(knock: Knock, seconds: number): boolean {
  const noise = Math.sin(Math.floor(seconds * FLICKERS_PER_SECOND) * 12.9898 + 1) * 43758.5453;
  return knock.isFlickering === true && noise - Math.floor(noise) < left(seconds, knock) * MOSTLY_OUT;
}
