import type { Carver } from "../carver.ts";
import { GLOW_CODE, type Vec } from "../sculptor.ts";
import { TAU } from "../shopJoinery.ts";

const TONGUE = [[0, 0], [0.62, 0.05], [0.96, 0.2], [0.9, 0.38], [0.62, 0.58], [0.3, 0.8], [0, 1]] as const;

export function flame(a: Carver, [x, y, z]: Vec, radius: number, tall: number, twist: number, color: number, sides = 8): void {
  a.loft(
    TONGUE.map(([wide, up]): Vec[] => {
      const [lean, swing] = [up ** 2 * radius * 0.7, up * twist];
      const middle: Vec = [x + Math.cos(swing) * lean, y + Math.sin(swing) * lean, z + up * tall];
      if (wide === 0) return [middle];
      return Array.from({ length: sides }, (_, i) => {
        const [turn, reach] = [(i / sides) * TAU + swing, wide * radius * (i % 2 ? 1.06 : 0.92)];
        return [middle[0] + Math.cos(turn) * reach, middle[1] + Math.sin(turn) * reach, middle[2]];
      });
    }),
    [x, y, z + tall * 0.4],
    () => ({ color, code: GLOW_CODE }),
    180,
  );
}
