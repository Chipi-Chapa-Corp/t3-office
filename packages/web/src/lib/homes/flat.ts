import { type Footing, type Quad, toLocalSpot } from "../world/plan.ts";

export const CEILING = { storey: 2.55, underCornice: 2.4 } as const;
export const PARTITION = 0.1;
const REACH = 0.36;

export interface Doorway {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly w: number;
  readonly h: number;
}

export interface Window extends Doorway {
  readonly y: number;
  readonly arch: number;
  readonly balcony: Quad | null;
}

export type Side = "back" | "street" | "left" | "right";
export const SIDES: readonly Side[] = ["back", "street", "left", "right"];

export interface WallLine extends Footing {
  readonly length: number;
}

export function wallOf({ x0, x1, z0, z1 }: Quad, side: Side): WallLine {
  switch (side) {
    case "back":
      return { x: x0, z: z0, rotY: 0, length: x1 - x0 };
    case "street":
      return { x: x1, z: z1, rotY: Math.PI, length: x1 - x0 };
    case "left":
      return { x: x0, z: z1, rotY: Math.PI / 2, length: z1 - z0 };
    case "right":
      return { x: x1, z: z0, rotY: -Math.PI / 2, length: z1 - z0 };
  }
}

export interface Opened<T> {
  readonly along: number;
  readonly of: T;
}

export function openingsIn<T extends Doorway>(wall: WallLine, openings: readonly T[]): Opened<T>[] {
  return openings
    .flatMap((of) => {
      const { across, out } = toLocalSpot(wall, of.x, of.z);
      const isParallel = Math.abs(Math.sin(of.turn - wall.rotY)) < 0.1;
      return isParallel && Math.abs(out) < REACH && across > 0 && across < wall.length ? [{ along: across, of }] : [];
    })
    .toSorted((a, b) => a.along - b.along);
}
