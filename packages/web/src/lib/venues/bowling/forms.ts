import type { Carver } from "../../world/carver.ts";
import { CHROME_CODE, PAINT_CODE, type Vec } from "../../world/sculptor.ts";

export type Spot = readonly [number, number];

export const UP = Math.PI / 2;
export const TAU = Math.PI * 2;
export const SIDES = [-1, 1] as const;
export const WHITE = 0xffffff;
export const PAINTED = { paint: true } as const;
export const LIT = { glow: true } as const;
export const CHROME = { code: CHROME_CODE } as const;

export function along(count: number, width: number, place: (x: number, i: number) => void): void {
  for (let i = 0; i < count; i += 1) place(((i + 0.5) / count - 0.5) * width, i);
}

export function circle(radius: number, count: number): Spot[] {
  return Array.from({ length: count }, (_, i): Spot => [Math.cos((i / count) * TAU) * radius, Math.sin((i / count) * TAU) * radius]);
}

export function roundedSlab(width: number, length: number, radius: number, steps = 6): Spot[] {
  const [x, y] = [width / 2 - radius, length / 2 - radius];
  return ([[x, y], [-x, y], [-x, -y], [x, -y]] as const).flatMap(([cx, cy], corner) =>
    Array.from({ length: steps + 1 }, (_, i): Spot => {
      const angle = (corner + i / steps) * UP;
      return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
    }),
  );
}

export function bent(points: readonly Spot[], cuts = 2): readonly Spot[] {
  if (cuts === 0) return points;
  const eased = points.flatMap(([x, y], i): Spot[] => {
    const [nextX, nextY] = points[(i + 1) % points.length]!;
    return [[x * 0.75 + nextX * 0.25, y * 0.75 + nextY * 0.25], [x * 0.25 + nextX * 0.75, y * 0.25 + nextY * 0.75]];
  });
  return bent(eased, cuts - 1);
}

export function vault(half: number, height: number, steps: number): Spot[] {
  return Array.from({ length: steps + 1 }, (_, i): Spot => {
    const angle = Math.PI * (i / steps);
    const c = Math.cos(angle);
    return [-Math.sign(c) * Math.abs(c) ** 0.6 * half, Math.sin(angle) ** 0.6 * height];
  });
}

export function upholster(a: Carver, width: number, profile: readonly Spot[], channels: number, deep: number, inside: Vec): void {
  const steps = 4;
  const rows = profile.map(([y, z], i): Vec[] => {
    const [before, after] = [profile[Math.max(0, i - 1)]!, profile[Math.min(profile.length - 1, i + 1)]!];
    const [dy, dz] = [after[0] - before[0], after[1] - before[1]];
    const length = Math.hypot(dy, dz);
    return Array.from({ length: channels * steps + 1 }, (_, k): Vec => {
      const sunk = deep * (1 - Math.sin(Math.PI * ((k % steps) / steps)) ** 0.7);
      return [(k / (channels * steps) - 0.5) * width, y + (dz / length) * sunk, z - (dy / length) * sunk];
    });
  });
  a.sheet(rows, inside, () => ({ color: WHITE, code: PAINT_CODE }), 50);
}
