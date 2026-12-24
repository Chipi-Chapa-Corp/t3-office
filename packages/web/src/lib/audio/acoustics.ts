import { type OfficeLayout, WORLD_SCALE } from "@t3-office/protocol";

export interface AcousticPoint {
  readonly x: number;
  readonly z: number;
}

export interface Listener extends AcousticPoint {
  readonly yaw: number;
}

export interface AcousticSpace {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface AcousticRoom extends AcousticSpace {
  readonly door: AcousticPoint;
  readonly floor: "wood" | "stone";
  readonly echo: number;
}

export interface AcousticMap {
  readonly hall: AcousticSpace;
  readonly rooms: readonly AcousticRoom[];
  readonly shops: readonly AcousticRoom[];
  readonly terrace: AcousticSpace;
}

export type OpenGround = "wood" | "stone" | "grass";

export interface HeardSound {
  readonly gain: number;
  readonly pan: number;
  readonly cutoff: number;
  readonly echo: number;
  readonly delay: number;
}

type Whereabouts = AcousticRoom | "hall" | "outside";

const OPEN_CUTOFF = 15000;
const DOORWAY_GAIN = 0.72;
const DOORWAY_CUTOFF = 4200;
const WALL_GAIN = 0.17;
const WALL_CUTOFF = 480;
const WINDOW_GAIN = 0.4;
const WINDOW_CUTOFF = 1500;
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
    minZ: rect.y * WORLD_SCALE,
    maxZ: (rect.y + rect.h) * WORLD_SCALE,
  };
}

export function createAcousticMap(layout: OfficeLayout, shops: readonly AcousticRoom[]): AcousticMap {
  const { hallwayRect, rooms, janitorRoom, newRoomDoor } = layout;
  return {
    shops,
    hall: toSpace(hallwayRect),
    terrace: toSpace(newRoomDoor.rect),
    rooms: [...rooms, ...(janitorRoom ? [janitorRoom] : [])].map(({ rect, doorRect }) => ({
      ...toSpace(rect),
      floor: "wood",
      echo: ROOM_ECHO,
      door: {
        x: (doorRect.x + doorRect.w / 2) * WORLD_SCALE,
        z: (doorRect.y + doorRect.h / 2) * WORLD_SCALE,
      },
    })),
  };
}

function contains(space: AcousticSpace, { x, z }: AcousticPoint): boolean {
  return x >= space.minX && x <= space.maxX && z >= space.minZ && z <= space.maxZ;
}

export function locate(map: AcousticMap, point: AcousticPoint): Whereabouts {
  if (contains(map.hall, point)) return "hall";
  const isHere = (room: AcousticRoom) => contains(room, point);
  return map.rooms.find(isHere) ?? map.shops.find(isHere) ?? "outside";
}

export function getFloor(map: AcousticMap, point: AcousticPoint, openGround: OpenGround): OpenGround {
  const place = locate(map, point);
  if (place === "hall") return "stone";
  if (place !== "outside") return place.floor;
  return contains(map.terrace, point) ? "wood" : openGround;
}

function distanceBetween(a: AcousticPoint, b: AcousticPoint): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function fadeWithDistance(distance: number, reach: number): number {
  if (distance >= reach) return 0;
  const near = reach * 0.18;
  return (near / Math.max(near, distance)) * (1 - (distance / reach) ** 2) ** 2;
}

interface SoundPath {
  readonly from: AcousticPoint;
  readonly length: number;
  readonly gain: number;
  readonly cutoff: number;
}

function findPath(map: AcousticMap, listener: AcousticPoint, source: AcousticPoint, reach: number): SoundPath {
  const listenerPlace = locate(map, listener);
  const sourcePlace = locate(map, source);
  const straight = distanceBetween(listener, source);
  const through = (gain: number, cutoff: number): SoundPath => ({
    from: source,
    length: straight,
    gain: gain * fadeWithDistance(straight, reach),
    cutoff,
  });
  if (listenerPlace === sourcePlace) return through(1, OPEN_CUTOFF);
  if (listenerPlace === "outside" || sourcePlace === "outside") return through(WINDOW_GAIN, WINDOW_CUTOFF);

  const doors = [listenerPlace, sourcePlace].flatMap((place) => (place === "hall" ? [] : [place.door]));
  const stops = [listener, ...doors, source];
  const length = stops.slice(1).reduce((total, stop, index) => total + distanceBetween(stops[index]!, stop), 0);
  const around: SoundPath = {
    from: doors[0]!,
    length,
    gain: DOORWAY_GAIN ** doors.length * fadeWithDistance(length, reach),
    cutoff: DOORWAY_CUTOFF / doors.length,
  };
  const wall = through(WALL_GAIN ** doors.length, WALL_CUTOFF / doors.length);
  return around.gain >= wall.gain ? around : wall;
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
