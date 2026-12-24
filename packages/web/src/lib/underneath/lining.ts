import type { Carver } from "../world/carver.ts";
import type { Vec } from "../world/sculptor.ts";

export function lining(a: Carver, profile: readonly (readonly [number, number])[], [x, y, z]: Vec, color: number): void {
  a.sheet(profile.map(([far, up]) => Array.from({ length: 23 }, (_, i): Vec => [x + Math.cos((i / 22) * Math.PI * 2) * far, y + Math.sin((i / 22) * Math.PI * 2) * far, z + up])), [x, y, 99], () => ({ color }), 180);
}
