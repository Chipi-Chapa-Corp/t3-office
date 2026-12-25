import type { Vec } from "../../world/sculptor.ts";

export const HOUSE = { half: 8, depth: 16, front: -0.3 } as const;
export const ROTUNDA = { radius: 5.5, out: -8.05, gallery: 2.86, cornice: 5.55, spring: 5.8, crown: 8.5, eye: 1.15 } as const;
export const SEGMENTS = 12;
export const SEGMENT = 2 * ROTUNDA.radius * Math.tan(Math.PI / SEGMENTS);
export const PORCH = { half: 1.15, height: 2.75 } as const;
export const PORTICO = { out: 1.5, height: 4.9, columns: [-5.1, -3.3, -1.7, 1.7, 3.3, 5.1], plinth: 0.78 } as const;
export const DOOR = { x: 0, y: 0, w: 1.9, h: 2.45 } as const;
export const DESK = { radius: 1.25, top: 0.98 } as const;
export const CLASSES = [null, "000", "100", "200", "300", "400", "500", "600", "700", "800", "813", "900"] as const;
export const SECRET = 10;
export const SHELF_FRONT = ROTUNDA.radius - 0.34;
export const RAIL = { from: 1, to: 9, radius: ROTUNDA.radius - 0.62 } as const;
export const TABLE = { length: 1.7, width: 1.05, top: 0.76, radius: 3.1 } as const;
export const TABLES: readonly number[] = [1, 3, 5, 7].map((eighth) => (eighth * Math.PI) / 4);

export function around(angle: number, radius: number, up = 0): Vec {
  return [Math.sin(angle) * radius, up, ROTUNDA.out + Math.cos(angle) * radius];
}

export function angleOf(segment: number): number {
  return (segment * Math.PI * 2) / SEGMENTS;
}

export function facingIn(angle: number): number {
  return angle + Math.PI;
}

export function besideTable(angle: number, aside: number, along: number, up = 0): Vec {
  const [across, , out] = around(angle, TABLE.radius + along);
  return [across + Math.cos(angle) * aside, up, out - Math.sin(angle) * aside];
}
