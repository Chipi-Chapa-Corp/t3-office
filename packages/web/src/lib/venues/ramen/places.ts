import { BENCH, COUNTER } from "./sizes.ts";

const QUARTER = Math.PI / 2;
const SIDE = COUNTER.corners[2][0];
export const TO_COUNTER = 2.35;
export const BOWL_AWAY = COUNTER.depth / 2 - 0.02;
const BOWL_ASIDE = -0.03;

export interface Ground {
  readonly across: number;
  readonly deep: number;
  readonly up: number;
  readonly turn: number;
}

export type Place = Omit<Ground, "up">;

export const PLACES: readonly Place[] = [
  ...[1.95, 1.2].map((back) => ({ across: -SIDE, deep: TO_COUNTER + back, turn: -QUARTER })),
  ...[-1.76, -0.88, 0, 0.88, 1.76].map((across) => ({ across, deep: TO_COUNTER, turn: 0 })),
  ...[0.95, 1.7, 2.45].map((back) => ({ across: SIDE, deep: TO_COUNTER + back, turn: QUARTER })),
];

export function before({ across, deep, turn }: Place, away: number, aside = 0): readonly [across: number, deep: number] {
  return [across - Math.sin(turn) * away + Math.cos(turn) * aside, deep + Math.cos(turn) * away + Math.sin(turn) * aside];
}

export function bowlAt(place: Place, turned = 0): Ground {
  const [across, deep] = before(place, BOWL_AWAY, BOWL_ASIDE);
  return { across, deep, up: COUNTER.top + 0.006, turn: place.turn + turned };
}

export const trayAt = (tray: number): Ground => ({ across: -0.84 + tray * 0.28, deep: TO_COUNTER + COUNTER.ledge.to + 0.15, up: 0.902, turn: Math.PI });
export const onTheBench = (across: number, back: number): Ground => ({ across, deep: -back - BENCH.depth / 2, up: BENCH.top + 0.06, turn: 0 });
