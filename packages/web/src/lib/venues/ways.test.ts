import { describe, expect, it } from "vitest";
import { type Spot, Ways } from "./ways.ts";

const ROOM = [{ x0: 0, x1: 4, z0: 0, z1: 4 }];
const WALL = { x0: 1.9, x1: 2.1, gap: 3.2 } as const;
const isClearOfTheWall = ([x, z]: Spot) => z > WALL.gap || x < WALL.x0 - 0.2 || x > WALL.x1 + 0.2;

function survey(isFree: (spot: Spot) => boolean): Ways {
  const ways = new Ways(ROOM, isFree);
  const surveying = ways.survey();
  while (!surveying.next().done);
  return ways;
}

function samples(from: Spot, way: readonly Spot[]): Spot[] {
  return way.flatMap((to, i) => {
    const [a, b] = [way[i - 1] ?? from, to];
    return Array.from({ length: 20 }, (_, k): Spot => [a[0] + ((b[0] - a[0]) * k) / 19, a[1] + ((b[1] - a[1]) * k) / 19]);
  });
}

describe("a way through a room", () => {
  it("goes straight where nothing stands between", () => {
    expect(survey(() => true).between([0.5, 0.5], [3.5, 3])).toEqual([[3.5, 3]]);
  });

  it("goes round a wall through its doorway, never through it", () => {
    const way = survey(isClearOfTheWall).between([0.5, 0.5], [3.5, 0.5]);
    expect(way.at(-1)).toEqual([3.5, 0.5]);
    expect(samples([0.5, 0.5], way).filter(([x, z]) => z < WALL.gap - 0.15 && x > WALL.x0 && x < WALL.x1)).toEqual([]);
  });

  it("gets up from a chair that nobody can stand on", () => {
    const chair: Spot = [1, 1];
    const isClear = ([x, z]: Spot) => Math.hypot(x - chair[0], z - chair[1]) > 0.5;
    const way = survey(isClear).between(chair, [3.5, 3]);
    expect(way.at(-1)).toEqual([3.5, 3]);
    expect(Math.hypot(way[0]![0] - chair[0], way[0]![1] - chair[1])).toBeLessThan(0.8);
  });

  it("does not get up into a nook that leads nowhere", () => {
    const chair: Spot = [2, 1];
    const isDesk = ([x, z]: Spot) => Math.abs(x - 2) < 1 && z < 0.9 && !(Math.abs(x - 2) < 0.4 && z > 0.3 && z < 0.8);
    const isClear = (spot: Spot) => !isDesk(spot) && Math.hypot(spot[0] - chair[0], spot[1] - chair[1]) > 0.35;
    expect(survey(isClear).between(chair, [3.5, 3.5]).at(-1)).toEqual([3.5, 3.5]);
  });

  it("stops in front of a place where nobody can stand", () => {
    const isClear = ([x, z]: Spot) => Math.hypot(x - 3, z - 3) > 0.6;
    const [x, z] = survey(isClear).between([0.5, 0.5], [3, 3]).at(-1)!;
    expect(Math.hypot(x - 3, z - 3)).toBeGreaterThan(0.6);
    expect(Math.hypot(x - 3, z - 3)).toBeLessThan(0.9);
  });
});
