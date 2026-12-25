import * as THREE from "three";
import type { LiveRoom, Room } from "../venue.ts";

export const ROOM: Room = { halfWidth: 4.1, back: -6.4, front: -0.12, height: 2.8, deep: 0.5, doorX: -2.9, paint: 0, seed: 1, parts: [{ quad: { x0: -4.1, x1: 4.1, z0: -6.4, z1: -0.12 }, low: 0, high: 2.8 }] };
const ignore = () => undefined;
export const NO_WARES: LiveRoom["wares"] = { held: () => null, lying: () => [], kept: () => [], make: ignore, put: ignore, display: ignore };

export function stubRoom<Moving extends string = string>(room: Room): LiveRoom<Moving> {
  return { room, inWorld: new THREE.Matrix4(), notes: { read: () => null, write: ignore }, wares: NO_WARES, isTaken: () => false, move: ignore, pose: ignore, sculpt: () => ignore, signal: ignore, show: ignore, shine: ignore, play: ignore, offer: ignore, bend: ignore, direct: ignore, hang: ignore, prepare: ignore, noteFrom: () => null, enter: ignore, cast: ignore, inRoom: ({ x, y, z }) => [x, y, z] };
}
