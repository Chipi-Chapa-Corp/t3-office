import type { Block, Space } from "../../../elsewhere/elsewhere.ts";
import type { Vec } from "../../../world/sculptor.ts";

export const ROOM = { half: 2.7, back: -2.8, front: 2.8, tall: 2.9 } as const;
export const DOOR = { x: -1.45, half: 0.47, head: 2.06 } as const;
export const WINDOW = { x: 1.15, half: 0.8, sill: 0.95, head: 2.25 } as const;
export const DESK: Vec = [0.75, 0, 1.55];
export const BOOK: Vec = [0.55, 0.92, 1.42];
export const CLERK: Vec = [-2.2, 0, 0.95];
export const STOVE: Vec = [-ROOM.half, 0, -0.55];
export const HEARTH: Vec = [ROOM.half, 0, -0.1];
export const SCUTTLE: Vec = [2.2, 0, 1.02];
export const CHEST: Vec = [2.15, 0, 2.3];
export const PEGS: Vec = [-ROOM.half, 1.62, 2.1];
export const POOR_BOX: Vec = [-0.72, 1.12, ROOM.back];
export const SIDEBOARD: Vec = [WINDOW.x, 0, ROOM.back + 0.36];

export const SPACES: readonly Space[] = [{ from: [-ROOM.half, 0, ROOM.back], to: [ROOM.half, ROOM.tall, ROOM.front], echo: 0.4 }];

const around = ([x, , z]: Vec, halfX: number, halfZ: number, top: number): Block => ({ from: [x - halfX, 0, z - halfZ], to: [x + halfX, top, z + halfZ] });

export function roomWalls(): Block[] {
  const { half, back, front, tall } = ROOM;
  return [
    { from: [-half - 1, 0, front], to: [half + 1, tall, front + 1] },
    { from: [-half - 1, 0, back - 1], to: [half + 1, tall, back] },
    { from: [-half - 1, 0, back], to: [-half, tall, front] },
    { from: [half, 0, back], to: [half + 1, tall, front] },
    around(DESK, 0.75, 0.36, 0.95),
    around([CLERK[0] + 0.2, 0, CLERK[2]], 0.68, 0.45, 1.2),
    around([half, 0, HEARTH[2]], 0.42, 0.85, 1.3),
    around([-half, 0, STOVE[2]], 0.3, 0.3, 0.8),
    around(CHEST, 0.42, 0.3, 0.6),
    around(SCUTTLE, 0.16, 0.16, 0.4),
    around(SIDEBOARD, 0.8, 0.3, 0.9),
  ];
}
