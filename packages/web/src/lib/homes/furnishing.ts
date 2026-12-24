import type { Piece, RoomLight } from "../venues/venue.ts";
import { type Quad, toWorldSpot } from "../world/plan.ts";
import { type Side, wallOf } from "./flat.ts";

export interface Setting extends Pick<Piece, "tint" | "scale" | "turn"> {
  readonly out?: number;
  readonly up?: number;
}

export const DAYLIGHT = 0xdcecff;

export function put(asset: string, x: number, z: number, { up = 0, out: _, ...setting }: Setting = {}): Piece {
  return { asset, at: [x, up, z], ...setting };
}

export function against(room: Quad, side: Side, along: number, asset: string, { out = 0, turn = 0, ...setting }: Setting = {}): Piece {
  const wall = wallOf(room, side);
  const { x, z } = toWorldSpot(wall, along < 0 ? wall.length + along : along, out);
  return put(asset, x, z, { ...setting, turn: wall.rotY + turn });
}

export function glow(x: number, y: number, z: number, color: number, strength: number, reach: number): RoomLight {
  return { at: [x, y, z], color, strength, reach };
}

export function daylight(x: number, z: number, strength: number, reach: number): RoomLight {
  return glow(x, 1.25, z, DAYLIGHT, strength, reach);
}
