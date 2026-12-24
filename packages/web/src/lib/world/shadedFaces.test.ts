import { describe, expect, it } from "vitest";
import { Carver } from "./carver.ts";
import { type PackedGeometry, TO_UNIT } from "./kitFormat.ts";

type Spot = readonly [number, number, number];
const WOOD = 0x9a6d47;

function counter(reach: number, isMirrored = false): PackedGeometry {
  const a = new Carver(1, reach);
  a.box([1.8, 0.7, 0.04], [0, 0, 0.98], WOOD, 0.01);
  a.box([1.7, 0.6, 0.96], [0, 0, 0.48], 0xffffff);
  a.good("vase", () => a.box([0.12, 0.12, 0.3], [0.3, 0, 1.15], 0x3366aa));
  if (isMirrored) a.mirrored(() => a.good("cup", () => a.box([0.08, 0.08, 0.1], [0.7, 0.1, 1.05], 0xaa3322)));
  a.box([0.3, 0.2, 0.25], [-0.4, 0, 1.125], 0x222222);
  return a.build(true);
}

function trianglesOf({ position, index }: PackedGeometry, start = 0, count = index.length): readonly (readonly [Spot, Spot, Spot])[] {
  const spot = (corner: number): Spot => [0, 1, 2].map((axis) => position[index[corner]! * 4 + axis]!) as unknown as Spot;
  return Array.from({ length: count / 3 }, (_, i) => [spot(start + i * 3), spot(start + i * 3 + 1), spot(start + i * 3 + 2)]);
}

const minus = (a: Spot, b: Spot): Spot => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Spot, b: Spot): Spot => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Spot, b: Spot): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const areaOf = (triangles: ReturnType<typeof trianglesOf>): number => triangles.reduce((sum, [a, b, c]) => sum + Math.hypot(...cross(minus(b, a), minus(c, a))) / 2, 0) / TO_UNIT ** 2;
const volumeOf = (triangles: ReturnType<typeof trianglesOf>): number => triangles.reduce((sum, [a, b, c]) => sum + dot(a, cross(b, c)) / 6, 0) / TO_UNIT ** 3;

describe("faces cut finer where their shade changes", () => {
  it("draws the shadow round a thing in the middle of a board that has no corner there", () => {
    const { position, normal } = counter(0.35);
    const onBoard = Array.from({ length: position.length / 4 }, (_, i) => i * 4)
      .filter((i) => normal[i + 1]! > 120 && Math.abs(position[i + 1]! / TO_UNIT - 1) < 0.002)
      .map((i) => ({ away: Math.hypot(position[i]! / TO_UNIT - 0.3, position[i + 2]! / TO_UNIT) - 0.06, depth: position[i + 3]! }));
    const beside = onBoard.filter(({ away }) => away > 0 && away < 0.07);
    expect(beside.length).toBeGreaterThan(3);
    expect(Math.min(...beside.map(({ depth }) => depth))).toBeGreaterThan(20);
    expect(Math.min(...onBoard.map(({ depth }) => depth))).toBe(0);
  });

  it("leaves a thing that stands alone as it is", () => {
    const alone = (reach: number) => {
      const a = new Carver(1, reach);
      a.box([2, 1, 0.5], [0, 0, 3], WOOD, 0.02);
      return a.build(true).index.length;
    };
    expect(alone(0.35)).toBe(alone(0));
  });

  it.each([false, true])("keeps the form and leaves no crack between neighbours, mirrored: %s", (isMirrored) => {
    const [plain, shaded] = [counter(0, isMirrored), counter(0.35, isMirrored)].map((geometry) => trianglesOf(geometry));
    expect(shaded!.length).toBeGreaterThan(plain!.length);
    expect(areaOf(shaded!)).toBeCloseTo(areaOf(plain!), 2);
    expect(volumeOf(shaded!)).toBeCloseTo(volumeOf(plain!), 3);
    const faces = new Map<string, number>();
    for (const corners of shaded!) {
      corners.forEach((from, i) => {
        const edge = [from.join(), corners[(i + 1) % 3]!.join()].toSorted().join(" ");
        faces.set(edge, (faces.get(edge) ?? 0) + 1);
      });
    }
    expect([...faces].filter(([, count]) => count % 2 !== 0)).toEqual([]);
  });

  it("still knows which triangles belong to a thing one can take", () => {
    const [plain, shaded] = [counter(0, true), counter(0.35, true)];
    expect(shaded.goods!.map(({ kind }) => kind)).toEqual(["vase", "cup", "cup"]);
    shaded.goods!.forEach((good, i) => {
      const [before, after] = [plain.goods![i]!, good];
      expect(areaOf(trianglesOf(shaded, after.start, after.count))).toBeCloseTo(areaOf(trianglesOf(plain, before.start, before.count)), 3);
      after.foot.forEach((value, axis) => expect(value).toBeCloseTo(before.foot[axis]!, 3));
    });
  });
});
