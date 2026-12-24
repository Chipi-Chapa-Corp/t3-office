import * as THREE from "three";
import type { Vec } from "../../../world/sculptor.ts";
import type { Piece } from "../../venue.ts";
import { RING } from "../sizes.ts";

export const GROWN = 20;

export function grown([across, up, out]: Vec): Vec {
  return [across * GROWN, (up - RING.top) * GROWN, (out - RING.out) * GROWN];
}

export function shrunk([across, up, out]: Vec): Vec {
  return [across / GROWN, up / GROWN + RING.top, out / GROWN + RING.out];
}

export function big(asset: string, at: Vec, rest: Pick<Piece, "turn" | "tint" | "pitch"> = {}): Piece {
  return { asset, at: grown(at), scale: [GROWN, GROWN, GROWN], ...rest };
}

export function stand([across, up, out]: Vec, turn: number, size: number): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(size, size, size)).setPosition(across, up, out);
}
