import type { Carver } from "../../carver.ts";
import { blend, type Vec } from "../../sculptor.ts";
import { BRASS, IRON, SIDES, UP } from "../../shopJoinery.ts";

export const WORN = 0xe6cb86;
export const INK = 0x3a4250;
export const FACING: Vec = [UP, 0, 0];

export function screw(a: Carver, x: number, y: number, z: number): void {
  a.cylinder(0.006, 0.004, [x, y, z], WORN, 0.0015, 10, { turn: FACING });
  a.box([0.008, 0.001, 0.0014], [x, y - 0.0045, z], IRON, 0, { turn: [0, 0.6, 0] });
}

export function mitred(a: Carver, w: number, h: number, z: number, y: number, wide: number, deep: number, color: number): void {
  const lip = blend(color, 0, 0.35);
  for (const [half, thick, out, tone] of [[0, wide, deep, color], [wide * 0.86, wide * 0.34, deep * 0.55, BRASS]] as const) {
    for (const side of SIDES) {
      a.box([w - half * 2, out, thick], [0, y - out / 2, z + side * (h / 2 - half - thick / 2)], tone, 0.006);
      a.box([thick, out, h - half * 2 - thick * 0.4], [side * (w / 2 - half - thick / 2), y - out / 2, z], blend(tone, lip, 0.12), 0.006);
    }
  }
}
