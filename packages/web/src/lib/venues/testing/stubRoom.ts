import * as THREE from "three";
import type { LiveRoom, Room } from "../venue.ts";

const ignore = () => undefined;

export function stubRoom<Moving extends string = string>(room: Room): LiveRoom<Moving> {
  return { room, inWorld: new THREE.Matrix4(), notes: { read: () => null, write: ignore }, move: ignore, pose: ignore, sculpt: () => ignore, signal: ignore, show: ignore, shine: ignore, play: ignore, offer: ignore, bend: ignore, direct: ignore, hang: ignore, inRoom: ({ x, y, z }) => [x, y, z] };
}
