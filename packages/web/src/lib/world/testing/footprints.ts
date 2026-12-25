export type Spot = readonly [number, number];

export interface Footprint {
  readonly outline: readonly Spot[];
  readonly bottom: number;
  readonly top: number;
}

export function measureOverlap(a: readonly Spot[], b: readonly Spot[]): number {
  return Math.min(
    ...[a, b].flatMap((shape) =>
      shape.map((from, i) => {
        const to = shape[(i + 1) % shape.length]!;
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const span = (corners: readonly Spot[]) => corners.map(([x, z]) => (x * (to[0] - from[0]) + z * (to[1] - from[1])) / length);
        const [first, second] = [span(a), span(b)];
        return Math.min(Math.max(...first), Math.max(...second)) - Math.max(Math.min(...first), Math.min(...second));
      }),
    ),
  );
}

export function measureClash(a: Footprint, b: Footprint): number {
  const upright = Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom);
  return upright > 0 ? Math.min(upright, measureOverlap(a.outline, b.outline)) : 0;
}
