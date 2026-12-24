import type { Carver } from "../carver.ts";
import { mix } from "../sculptor.ts";
import { SIDES } from "../shopJoinery.ts";

const [ZINC, ZINC_WORN, INSIDE, WATER] = [0xa3adb0, 0xc6cdcc, 0x78848a, 0x5f8288];

export function bucket(a: Carver, radius: number, height: number, sides = 24): void {
  const wall = (z: number) => radius * mix(0.76, 1, z / height);
  a.lathe([[wall(0) - 0.012, 0.012], [wall(0) - 0.004, 0], [wall(0), 0.008], [wall(height * 0.3), height * 0.3], [wall(height * 0.33) + 0.004, height * 0.33], [wall(height * 0.36), height * 0.36], [wall(height * 0.68), height * 0.68], [wall(height * 0.71) + 0.004, height * 0.71], [wall(height * 0.74), height * 0.74], [radius, height - 0.012]], [0, 0, 0], ZINC, sides, { isOpen: true, foot: 0x808b8f, smooth: 50 });
  a.lathe([[radius - 0.006, height * 0.7], [radius - 0.006, height - 0.004]], [0, 0, 0], INSIDE, sides, { isOpen: true, smooth: 60 });
  a.ring(radius, 0.006, [0, 0, height - 0.006], ZINC_WORN, sides, 5);
  a.lathe([[wall(height * 0.8) - 0.004, 0], [0, 0.001]], [0, 0, height * 0.8], WATER, sides, { isOpen: true });
  for (const side of SIDES) a.box([0.012, 0.034, 0.05], [side * (radius + 0.004), 0, height - 0.035], ZINC_WORN, 0.004);
}
