import type { Carver } from "../world/carver.ts";
import type { Vec } from "../world/sculptor.ts";

const TAU = Math.PI * 2;
export const GIANT: Vec = [2, 2, 2];
export const PILLAR_RADIUS = 1.7;
const [BRONZE, TARNISHED, SOOT, GLOW, STONE, FOOT, FLAME] = [0x8a6a38, 0x5f4a2c, 0x0a0806, 0xff7a2a, 0x4a433b, 0x554d44, 0xffc070] as const;
const PIPES = 11;
const TAU = Math.PI * 2;

export function organPipes(a: Carver): void {
  for (let i = -PIPES; i <= PIPES; i += 1) {
    const [x, back, tall] = [i * 0.575, Math.abs(i) * 0.12, 17 - Math.abs(i) * 0.95 + (i % 2 ? 1.3 : 0)];
    a.cylinder(0.21, tall, [x, back, 2], i % 3 ? BRONZE : TARNISHED, 0.025, 10);
    a.box([0.25, 0.03, 0.55], [x, back - 0.21, 3], SOOT);
    a.box([0.25, 0.025, 0.31], [x, back - 0.22, 3 + tall * 0.55], GLOW, 0, { glow: true });
  }
}

export function pillar(a: Carver): void {
  a.cylinder(0.55, 30, [0, 0, 0], STONE, 0.05, 12);
  a.cylinder(PILLAR_RADIUS / 2, 0.7, [0, 0, 0], FOOT, 0.1, 12);
  for (let i = 0; i < 6; i += 1) a.ball(0.12, [Math.cos((i / 6) * TAU) * 0.62, Math.sin((i / 6) * TAU) * 0.62, 1.7], FLAME, 1, { glow: true });
}
