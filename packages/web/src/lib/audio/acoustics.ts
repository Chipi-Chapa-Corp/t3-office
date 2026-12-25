import { type OfficeLayout, WORLD_SCALE } from "@t3-office/protocol";
import { BLOCK_Y } from "../world/levels.ts";

export interface AcousticPoint {
  readonly x: number;
  readonly y?: number;
  readonly z: number;
}

export interface Listener extends AcousticPoint {
  readonly yaw: number;
}

export interface AcousticSpace {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface Passage {
  readonly gain: number;
  readonly cutoff: number;
}

export interface AcousticRoom extends AcousticSpace {
  readonly door: AcousticPoint;
  readonly doorway: Passage;
  readonly facade: Passage;
  readonly floor: "wood" | "stone";
  readonly echo: number;
}

export interface AcousticMap {
  readonly hall: AcousticSpace;
  readonly rooms: readonly AcousticRoom[];
  readonly premises: readonly AcousticRoom[];
  readonly terrace: AcousticSpace;
}

export type OpenGround = "wood" | "stone" | "grass" | "water";

export interface HeardSound {
  readonly gain: number;
  readonly pan: number;
  readonly cutoff: number;
  readonly echo: number;
  readonly delay: number;
}

type Whereabouts = AcousticRoom | "hall" | "outside";

const OPEN_CUTOFF = 15000;
const WALL: Passage = { gain: 0.17, cutoff: 480 };
export const DOORWAY: Passage = { gain: 0.72, cutoff: 4200 };
export const WINDOWS: Passage = { gain: 0.4, cutoff: 1500 };
export const EARTH: Passage = { gain: 0.05, cutoff: 130 };
const AIR_ABSORPTION_DISTANCE = 16;
const SOUND_SPEED = 343;
export const ROOM_ECHO = 0.24;
const HALL_ECHO = 0.5;
const PAN_WIDTH = 0.8;

type OfficeRect = OfficeLayout["hallwayRect"];

function toSpace(rect: OfficeRect): AcousticSpace {
  return {
    minX: rect.x * WORLD_SCALE,
    maxX: (rect.x + rect.w) * WORLD_SCALE,
    minY: -Infinity,
    maxY: Infinity,
    minZ: rect.y * WORLD_SCALE,
    maxZ: (rect.y + rect.h) * WORLD_SCALE,
  };
}

export function createAcousticMap(layout: OfficeLayout, premises: readonly AcousticRoom[]): AcousticMap {
  const { hallwayRect, rooms, janitorRoom, newRoomDoor } = layout;
  return {
    premises,
    hall: toSpace(hallwayRect),
    terrace: toSpace(newRoomDoor.rect),
    rooms: [...rooms, ...(janitorRoom ? [janitorRoom] : [])].map(({ rect, doorRect }) => ({
      ...toSpace(rect),
      floor: "wood",
      echo: ROOM_ECHO,
      doorway: DOORWAY,
      facade: WINDOWS,
      door: {
        x: (doorRect.x + doorRect.w / 2) * WORLD_SCALE,
        z: (doorRect.y + doorRect.h / 2) * WORLD_SCALE,
      },
    })),
  };
}

function contains(space: AcousticSpace, { x, y = BLOCK_Y, z }: AcousticPoint): boolean {
  return x >= space.minX && x <= space.maxX && y >= space.minY && y <= space.maxY && z >= space.minZ && z <= space.maxZ;
}

export function locate(map: AcousticMap, point: AcousticPoint): Whereabouts {
  if (contains(map.hall, point)) return "hall";
  const isHere = (room: AcousticRoom) => contains(room, point);
  return map.rooms.find(isHere) ?? map.premises.find(isHere) ?? "outside";
}

export function getFloor(map: AcousticMap, point: AcousticPoint, openGround: OpenGround): OpenGround {
  const place = locate(map, point);
  if (place === "hall") return "stone";
  if (place !== "outside") return place.floor;
  return contains(map.terrace, point) ? "wood" : openGround;
}

function distanceBetween(a: AcousticPoint, b: AcousticPoint): number {
  return Math.hypot(a.x - b.x, a.y === undefined || b.y === undefined ? 0 : a.y - b.y, a.z - b.z);
}

function fadeWithDistance(distance: number, reach: number): number {
  if (distance >= reach) return 0;
  const near = reach * 0.18;
  return (near / Math.max(near, distance)) * (1 - (distance / reach) ** 2) ** 2;
}

interface SoundPath extends Passage {
  readonly from: AcousticPoint;
  readonly length: number;
}

function throughAll(passages: readonly Passage[]): Passage {
  return {
    gain: passages.reduce((gain, passage) => gain * passage.gain, 1),
    cutoff: Math.min(OPEN_CUTOFF, ...passages.map(({ cutoff }) => cutoff)) / Math.max(1, passages.length),
  };
}

function facadesOf(place: Whereabouts): readonly Passage[] {
  if (place === "outside") return [];
  return [place === "hall" ? WINDOWS : place.facade];
}

function findPath(map: AcousticMap, listener: AcousticPoint, source: AcousticPoint, reach: number): SoundPath {
  const places = [locate(map, listener), locate(map, source)] as const;
  const straight = distanceBetween(listener, source);
  const directly = (passages: readonly Passage[]): SoundPath => {
    const { gain, cutoff } = throughAll(passages);
    return { from: source, length: straight, gain: gain * fadeWithDistance(straight, reach), cutoff };
  };
  if (places[0] === places[1]) return directly([]);
  const [isListenerInOffice, isSourceInOffice] = places.map((place) => place === "hall" || (place !== "outside" && map.rooms.includes(place)));
  if (isListenerInOffice !== isSourceInOffice) return directly(places.flatMap(facadesOf));

  const rooms = places.flatMap((place) => (typeof place === "string" ? [] : [place]));
  const stops = [listener, ...rooms.map(({ door }) => door), source];
  const length = stops.slice(1).reduce((total, stop, index) => total + distanceBetween(stops[index]!, stop), 0);
  const { gain, cutoff } = throughAll(rooms.map(({ doorway }) => doorway));
  const around: SoundPath = { from: rooms[0]!.door, length, gain: gain * fadeWithDistance(length, reach), cutoff };
  const across = directly(places.includes("outside") ? places.flatMap(facadesOf) : rooms.map(() => WALL));
  return around.gain >= across.gain ? around : across;
}

export function hearSound(map: AcousticMap, listener: Listener, source: AcousticPoint, reach: number): HeardSound | null {
  const { from, length, gain, cutoff } = findPath(map, listener, source, reach);
  if (gain < 0.008) return null;
  const sourcePlace = locate(map, source);
  const roomEcho = sourcePlace === "outside" ? 0 : sourcePlace === "hall" ? HALL_ECHO : sourcePlace.echo;
  const sideways = (from.x - listener.x) * Math.cos(listener.yaw) - (from.z - listener.z) * Math.sin(listener.yaw);
  return {
    gain,
    pan: (PAN_WIDTH * sideways) / Math.max(3, distanceBetween(listener, from)),
    cutoff: Math.min(cutoff, OPEN_CUTOFF / (1 + (length / AIR_ABSORPTION_DISTANCE) ** 2)),
    echo: roomEcho * Math.sqrt(gain),
    delay: length / SOUND_SPEED,
  };
}

export function pickSpotOutside({ hall, rooms }: AcousticMap, listener: AcousticPoint, angle: number, distance: number): AcousticPoint {
  const spaces = [hall, ...rooms];
  const x = listener.x + Math.cos(angle) * distance;
  const z = listener.z + Math.sin(angle) * distance;
  const isInside = spaces.some((space) => contains(space, { x, z }));
  if (!isInside) return { x, z };
  const northEdge = Math.min(...spaces.map((space) => space.minZ));
  const southEdge = Math.max(...spaces.map((space) => space.maxZ));
  return { x, z: z - northEdge < southEdge - z ? northEdge - 3 : southEdge + 3 };
}
