export interface Outlined {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly halfLength: number;
  readonly halfWidth: number;
}

export function gapBetween(one: Outlined, other: Outlined): number {
  const [a, b] = [one, other].map(({ x, z, yaw, halfLength, halfWidth }) => {
    const reach = halfLength - halfWidth;
    const count = Math.max(1, Math.ceil(reach / halfWidth) + 1);
    return Array.from({ length: count }, (_, i) => {
      const along = count === 1 ? 0 : (i / (count - 1) - 0.5) * 2 * reach;
      return { x: x + Math.sin(yaw) * along, z: z + Math.cos(yaw) * along, radius: halfWidth };
    });
  }) as [{ x: number; z: number; radius: number }[], { x: number; z: number; radius: number }[]];
  return Math.min(...a.flatMap((p) => b.map((q) => Math.hypot(p.x - q.x, p.z - q.z) - p.radius - q.radius)));
}
