import { seeded } from "../../world/random.ts";

export interface Cell {
  readonly x: number;
  readonly z: number;
  readonly wide: number;
  readonly high: number;
  readonly tone: number;
  readonly isAjar: boolean;
}

const LEAST = { wide: 0.5, high: 0.25 } as const;

export function cellsOf(seed: number, size: number, ajar: number): readonly Cell[] {
  const random = seeded(seed);
  const split = (x: number, z: number, wide: number, high: number): Cell[] => {
    const [isSplitAcross, isSplitUp] = [wide > LEAST.wide * 1.5 && (wide > 1.1 || random() < 0.8), high > LEAST.high * 1.5 && (high > 1.1 || random() < 0.62)];
    if (isSplitAcross && (wide >= high || !isSplitUp)) return [...split(x - wide / 4, z, wide / 2, high), ...split(x + wide / 4, z, wide / 2, high)];
    if (isSplitUp) return [...split(x, z - high / 4, wide, high / 2), ...split(x, z + high / 4, wide, high / 2)];
    return [{ x, z, wide, high, tone: random(), isAjar: random() < ajar }];
  };
  return split(0, 0, size, size);
}
