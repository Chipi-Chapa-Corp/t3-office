import type { Carver } from "../carver.ts";
import type { Vec } from "../sculptor.ts";
import { TAU, turned } from "../shopJoinery.ts";

export function pedestal(a: Carver, radius: number, height: number, wood: number, edge: number): void {
  const [foot, neck] = [radius * 0.86, radius * 0.24];
  turned(a, [[foot, 0], [foot, 0.022], [foot * 0.93, 0.034], [foot * 0.62, 0.05], [neck * 1.5, 0.085], [neck, 0.13], [neck * 1.12, height * 0.3], [neck * 1.75, height * 0.4], [neck * 1.85, height * 0.44], [neck * 1.1, height * 0.5], [neck * 0.92, height * 0.72], [neck * 1.15, height - 0.1], [radius * 0.55, height - 0.05], [radius * 0.62, height - 0.03]], [0, 0, 0], wood, 18, { smooth: 60 });
  turned(a, [[radius * 0.6, height - 0.032], [radius * 0.96, height - 0.03], [radius, height - 0.022], [radius, height - 0.009], [radius * 0.965, height], [0, height]], [0, 0, 0], edge, 24, { smooth: 30 });
}

export function legs(a: Carver, spots: readonly (readonly [x: number, y: number])[], height: number, thick: number, color: number): void {
  for (const [x, y] of spots) turned(a, [[thick * 0.62, 0], [thick * 0.7, 0.02], [thick * 0.55, 0.035], [thick * 0.72, height * 0.3], [thick * 0.95, height * 0.62], [thick * 0.6, height * 0.68], [thick * 1.05, height * 0.72], [thick, height]], [x, y, 0], color, 9, { smooth: 40 });
}

export function circle(count: number, radius: number, place: (angle: number) => Vec = (angle) => [Math.cos(angle) * radius, Math.sin(angle) * radius, 0]): Vec[] {
  return Array.from({ length: count }, (_, i) => place((i / count) * TAU));
}
