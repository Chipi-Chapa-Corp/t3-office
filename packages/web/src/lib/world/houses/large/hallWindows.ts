import { GLAZING } from "../../facadeShader.ts";
import type { Finish, Opening } from "../../masonry.ts";
import type { Site } from "../../site.ts";

export const LINING = 0xe9dfca;
export const LAMPLIGHT = 0xffd9a0;
export const GLASS = -0.2;
const LIT_HALL = { width: 60, sill: 40, seed: 0.8901 } as const;

export function litHall(arch = 0): NonNullable<Finish["plan"]> {
  return [LIT_HALL.width, GLAZING.grid + Math.min(0.099, arch / 10), LIT_HALL.sill, LIT_HALL.seed];
}

export function frame({ stone }: Site, { x, y, w, h, arch = 0 }: Opening, color: number): void {
  const middle = GLASS + 0.03;
  stone.box(x, y, middle, 0.07, h, 0.07, color);
  stone.box(x, y + (h - arch) * 0.72, middle, w, 0.07, 0.07, color);
  for (const side of [-1, 1]) stone.box(x + side * (w / 2 - 0.035), y, middle, 0.07, h - arch, 0.07, color);
  for (const at of [y, y + h - 0.07]) if (arch === 0 || at === y) stone.box(x, at, middle, w, 0.07, 0.07, color);
}

export function glaze({ glass }: Site, { x, y, w, h }: Opening): void {
  glass.upright(x - w / 2, x + w / 2, y, y + h, GLASS, { kind: "plain", color: 0xffffff });
}

export function paint({ stone }: Site, { x, y, w, h, arch = 0 }: Opening, color: number): void {
  stone.upright(x - w / 2, x + w / 2, y, y + h, GLASS - 0.02, { kind: "pane", color, plan: litHall(arch / (w / 2)) });
}
