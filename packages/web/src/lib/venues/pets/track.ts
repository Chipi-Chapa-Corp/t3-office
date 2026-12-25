import type { Vec } from "../../world/sculptor.ts";

export interface Track {
  readonly length: number;
  at(way: number): Vec;
}

const between = ([ax, ay, az]: Vec, [bx, by, bz]: Vec, share: number): Vec => [ax + (bx - ax) * share, ay + (by - ay) * share, az + (bz - az) * share];
export const apart = (a: Vec, b: Vec): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function rounded(points: readonly Vec[], times: number): readonly Vec[] {
  if (times === 0) return points;
  return rounded(points.flatMap((point, i) => {
    const next = points[(i + 1) % points.length]!;
    return [between(point, next, 0.25), between(point, next, 0.75)];
  }), times - 1);
}

function trackAlong(points: readonly Vec[], isClosed: boolean): Track {
  const legs = points.slice(0, isClosed ? undefined : -1).map((from, i) => ({ from, to: points[(i + 1) % points.length]! }));
  const starts = [0];
  for (const { from, to } of legs) starts.push(starts.at(-1)! + apart(from, to));
  const length = starts.at(-1)!;
  return {
    length,
    at(way) {
      const spot = isClosed ? way - Math.floor(way / length) * length : Math.min(length, Math.max(0, way));
      let [low, high] = [0, legs.length - 1];
      while (low < high) {
        const middle = (low + high + 1) >> 1;
        if (starts[middle]! <= spot) low = middle;
        else high = middle - 1;
      }
      const { from, to } = legs[low]!;
      return between(from, to, (spot - starts[low]!) / (starts[low + 1]! - starts[low]!));
    },
  };
}

export const loopOf = (points: readonly Vec[]): Track => trackAlong(points, true);
export const pathOf = (points: readonly Vec[]): Track => trackAlong(points, false);

export function headingAt(track: Track, way: number, look = 0.06): number {
  const [from, to] = [track.at(way - look), track.at(way + look)];
  return Math.atan2(to[0] - from[0], to[2] - from[2]);
}

export function wayRound(track: Track, from: number, to: number): number {
  const half = track.length / 2;
  const ahead = (to - from + half) % track.length;
  return (ahead < 0 ? ahead + track.length : ahead) - half;
}
