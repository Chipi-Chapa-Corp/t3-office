import * as THREE from "three";
import type { Piece } from "../../venues/venue.ts";
import type { Vec } from "../../world/sculptor.ts";
import { BARREL, HALL } from "./sizes.ts";

export type Wall = 0 | 1 | 2 | 3;
export type Spot = readonly [aside: number, up: number, deep: number];

export const WALLS: readonly Wall[] = [0, 1, 2, 3];
const QUARTER = Math.PI / 2;
const ACROSS = new THREE.Vector3(1, 0, 0);
const [place, rolled, there, back] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
const [spot, turned, sized, facing] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Euler(0, 0, 0, "YXZ")];

export const wallAt = (across: number): Wall | null => {
  const wall = Math.round(across / HALL.apart);
  return wall >= 0 && wall < 4 ? (wall as Wall) : null;
};
export const next = (wall: Wall, by: 1 | -1): Wall => ((wall + by + 4) % 4) as Wall;
export const placeOf = (wall: Wall, [aside, up, deep]: Spot): Vec => [wall * HALL.apart + aside, up, -deep];
export const spotOf = (wall: Wall, [across, up, out]: Vec): Spot => [across - wall * HALL.apart, up, -out];

export interface Roll {
  readonly by: 1 | -1;
  readonly deep: number;
  readonly share: number;
}

export function seenFrom(wall: Wall, roll: Roll | null, out: THREE.Matrix4): THREE.Matrix4 {
  out.makeTranslation(wall * HALL.apart, HALL.half, 0).multiply(rolled.makeRotationZ(-wall * QUARTER));
  if (!roll) return out;
  const [x, y] = [wall * HALL.apart + roll.by * (HALL.half - BARREL.middle), BARREL.middle];
  return out.premultiply(back.makeTranslation(-x, -y, 0)).premultiply(rolled.makeRotationZ(-roll.by * QUARTER * roll.share)).premultiply(there.makeTranslation(x, y, 0));
}

export const shiftOf = (by: 1 | -1, from: Wall): Vec => {
  const to = next(from, by);
  return [(to - from) * HALL.apart - by * 2 * (HALL.half - BARREL.middle), 0, 0];
};

export interface Fitted extends Pick<Piece, "asset" | "tint" | "scale"> {
  readonly wall: Wall;
  readonly at: Spot;
  readonly spin?: number;
  readonly isLying?: boolean;
}

export function hold({ wall, at: [aside, up, deep], spin = 0, isLying = false }: Pick<Fitted, "wall" | "at" | "spin" | "isLying">, out: THREE.Matrix4): THREE.Matrix4 {
  out.makeRotationZ(wall * QUARTER).multiply(place.makeTranslation(aside, up - HALL.half, -deep)).multiply(place.makeRotationY(spin));
  return isLying ? out.multiply(place.makeRotationAxis(ACROSS, -QUARTER)) : out;
}

export function pieceAt(asset: string, matrix: THREE.Matrix4, { tint, scale }: Pick<Piece, "tint" | "scale"> = {}): Piece {
  matrix.decompose(spot, turned, sized);
  facing.setFromQuaternion(turned, "YXZ");
  return { asset, at: [spot.x, spot.y, spot.z], turn: facing.y, pitch: facing.x, roll: facing.z, ...(tint !== undefined && { tint }), ...(scale && { scale }) };
}

const seen = new THREE.Matrix4();
const held = new THREE.Matrix4();

export function lookedAt(from: Wall, fitted: Fitted): Piece {
  return pieceAt(fitted.asset, seenFrom(from, null, seen).multiply(hold(fitted, held)), fitted);
}
