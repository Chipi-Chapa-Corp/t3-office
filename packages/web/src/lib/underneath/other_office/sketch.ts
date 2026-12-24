import { type FurnitureKind, isRoomFacingSouth, type OfficeZone, planWorkstation, type Rect, WORLD_SCALE } from "@t3-office/protocol";
import type { Quad } from "../../world/plan.ts";
import type { Piece } from "../../venues/venue.ts";
import type { Upstairs } from "../../elsewhere/elsewhere.ts";
import { sheetOver } from "./covered.ts";

type Corner = readonly [x: number, y: number, w: number, h: number];
type Side = "north" | "south";

interface RoomSketch {
  readonly rect: Corner;
  readonly door: readonly [x: number, w: number];
  readonly side: Side;
}

interface DeskSketch {
  readonly rect: Corner;
  readonly side: Side;
  readonly isMain: boolean;
}

export interface Sketch {
  readonly hall: Corner;
  readonly rooms: readonly RoomSketch[];
  readonly janitor: RoomSketch | null;
  readonly desks: readonly DeskSketch[];
  readonly furniture: readonly (readonly [kind: FurnitureKind, x: number, y: number, turn: number])[];
}

export interface RoomBelow {
  readonly quad: Quad;
  readonly door: readonly [from: number, to: number];
  readonly side: -1 | 1;
  readonly isJanitors: boolean;
}

export interface OfficeBelow {
  readonly length: number;
  readonly half: number;
  readonly rooms: readonly RoomBelow[];
  readonly desks: readonly Piece[];
  readonly furniture: readonly Piece[];
}

const MOST_FURNITURE = 120;
const MOST_DESKS = 90;

const cornerOf = ({ x, y, w, h }: Rect): Corner => [x, y, w, h].map(Math.round) as unknown as Corner;
const sideOf = (room: { readonly rect: Rect; readonly doorRect: Rect }): Side => (isRoomFacingSouth(room) ? "south" : "north");

export function sketchOffice({ layout, furniture }: Upstairs): Sketch {
  const { hallwayRect: hall, rooms, janitorRoom, zones } = layout;
  const sketchRoom = (room: { readonly rect: Rect; readonly doorRect: Rect }): RoomSketch => ({
    rect: cornerOf(room.rect),
    door: [Math.round(room.doorRect.x), Math.round(room.doorRect.w)],
    side: sideOf(room),
  });
  const sideOfRoom = new Map(rooms.map((room) => [room.id, sideOf(room)]));
  const isIndoors = ({ x, y }: { readonly x: number; readonly y: number }) =>
    [hall, ...rooms.map(({ rect }) => rect), ...(janitorRoom ? [janitorRoom.rect] : [])].some((rect) => x > rect.x && x < rect.x + rect.w && y > rect.y && y < rect.y + rect.h);
  return {
    hall: cornerOf(hall),
    rooms: rooms.map(sketchRoom),
    janitor: janitorRoom ? sketchRoom(janitorRoom) : null,
    desks: zones
      .filter(({ kind }) => kind === "main_desk" || kind === "cubicle")
      .slice(0, MOST_DESKS)
      .map(({ rect, roomId, kind }) => ({ rect: cornerOf(rect), side: sideOfRoom.get(roomId!)!, isMain: kind === "main_desk" })),
    furniture: furniture
      .filter(isIndoors)
      .slice(0, MOST_FURNITURE)
      .map(({ kind, x, y, rotation }) => [kind, Math.round(x), Math.round(y), Math.round(rotation * 100) / 100]),
  };
}

export const writeSketch = ({ hall, rooms, janitor, desks, furniture }: Sketch): string => {
  const flatten = ({ rect, door, side }: RoomSketch) => [...rect, ...door, side === "south" ? 1 : 0];
  return JSON.stringify([hall, rooms.map(flatten), janitor && flatten(janitor), desks.map(({ rect, side, isMain }) => [...rect, side === "south" ? 1 : 0, isMain ? 1 : 0]), furniture]);
};

type Written = readonly [Corner, readonly number[][], readonly number[] | null, readonly number[][], Sketch["furniture"]];

export function readSketch(text: string): Sketch {
  const [hall, rooms, janitor, desks, furniture] = JSON.parse(text) as Written;
  const corner = (numbers: readonly number[]) => numbers.slice(0, 4) as unknown as Corner;
  const side = (flag: number | undefined): Side => (flag === 1 ? "south" : "north");
  const unfold = (numbers: readonly number[]): RoomSketch => ({ rect: corner(numbers), door: [numbers[4]!, numbers[5]!], side: side(numbers[6]) });
  return { hall, rooms: rooms.map(unfold), janitor: janitor && unfold(janitor), desks: desks.map((numbers) => ({ rect: corner(numbers), side: side(numbers[4]), isMain: numbers[5] === 1 })), furniture };
}

export function digBelow({ hall: [hallX, hallY, hallW, hallH], rooms, janitor, desks, furniture }: Sketch): OfficeBelow {
  const across = (x: number) => (hallX + hallW - x) * WORLD_SCALE;
  const out = (y: number) => (y - hallY - hallH / 2) * WORLD_SCALE;
  const dig = ({ rect: [x, y, w, h], door: [doorX, doorW], side }: RoomSketch, isJanitors: boolean): RoomBelow => ({
    quad: { x0: across(x + w), x1: across(x), z0: out(y), z1: out(y + h) },
    door: [across(doorX + doorW), across(doorX)],
    side: side === "south" ? 1 : -1,
    isJanitors,
  });
  const originX = across(0);
  const originZ = out(0);
  return {
    length: hallW * WORLD_SCALE,
    half: (hallH * WORLD_SCALE) / 2,
    rooms: [...rooms.map((room) => dig(room, false)), ...(janitor ? [dig(janitor, true)] : [])],
    desks: desks.flatMap(({ rect: [x, y, w, h], side, isMain }) => {
      const zone: Pick<OfficeZone, "kind" | "rect"> = { kind: isMain ? "main_desk" : "cubicle", rect: { x, y, w, h } };
      const { desk, chair } = planWorkstation(zone, side === "south");
      return [desk, chair].map((piece): Piece => ({ asset: sheetOver(piece.model), at: [originX - piece.x, 0, originZ + piece.z], turn: -piece.rotY, scale: [piece.sx, piece.sy, piece.sz] }));
    }),
    furniture: furniture.map(([kind, x, y, turn]) => ({ asset: sheetOver(`furniture/${kind}`), at: [across(x), 0, out(y)], turn: -turn })),
  };
}

