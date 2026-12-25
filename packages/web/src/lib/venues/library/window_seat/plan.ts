import type { Block, Space } from "../../../elsewhere/elsewhere.ts";
import type { Vec } from "../../../world/sculptor.ts";

export const ROOM = { half: 2.7, back: -2.2, front: 2.4, tall: 3 } as const;
export const RECESS = { half: 1.05, deep: 1.05, sill: 0.5, head: 2.6 } as const;
export const PANE = ROOM.back - RECESS.deep;
export const CUSHION: Vec = [0, RECESS.sill, ROOM.back - RECESS.deep / 2];
export const ROBIN: Vec = [0.34, 0.66, PANE - 0.16];
export const TEA: Vec = [0, RECESS.sill + 0.1, PANE + 0.24];
export const FIRE: Vec = [ROOM.half, 0, -0.2];
export const ARMCHAIR: Vec = [1.62, 0, 1.3];
export const TABLE: Vec = [-1.2, 0, 0.5];

export const SPACES: readonly Space[] = [
  { from: [-ROOM.half, 0, ROOM.back], to: [ROOM.half, ROOM.tall, ROOM.front], echo: 0.35 },
  { from: [-RECESS.half, 0, PANE], to: [RECESS.half, RECESS.head, ROOM.back], echo: 0.12 },
];

export function roomWalls(): Block[] {
  const { half, back, front, tall } = ROOM;
  return [
    { from: [-half - 1, 0, front], to: [half + 1, tall, front + 1] },
    { from: [-half - 1, 0, back - 1], to: [half + 1, tall, back] },
    { from: [-half - 1, 0, back], to: [-half, tall, front] },
    { from: [half, 0, back], to: [half + 1, tall, front] },
    { from: [TABLE[0] - 0.65, 0, TABLE[2] - 0.65], to: [TABLE[0] + 0.65, 0.8, TABLE[2] + 0.65] },
    { from: [half - 0.62, 0, FIRE[2] - 0.86], to: [half, 1.3, FIRE[2] + 0.86] },
  ];
}
