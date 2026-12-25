import { pose } from "../../world/seatPoses.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Furnishing, Piece } from "../venue.ts";
import { angleOf, around, besideTable, CLASSES, DESK, facingIn, RAIL, ROTUNDA, SECRET, SEGMENTS, TABLE, TABLES } from "./rotunda.ts";

type Lamp = `lamp-${number}`;
export type RotundaPart = "ladder" | "secret" | "eye" | Lamp;

export const PENCILS_AT: Vec = [-0.52, DESK.top, ROTUNDA.out + 0.92];
export const INKWELL_AT: Vec = [0.52, DESK.top, ROTUNDA.out + 0.92];
export const HER_PLACE: Vec = [0, 0, ROTUNDA.out - 0.1];
export const HER_BOOK_AT: Vec = [0, DESK.top + 0.19, ROTUNDA.out + DESK.radius - 0.2];
const CHAIR_ASIDE = 0.98;
const STAND_ASIDE = 0.27;
const SIDES = [-1, 1] as const;
const { radius, out, gallery, crown } = ROTUNDA;
const READING_LAMP = { reach: 3.4, color: 0xffd392, strength: 1.5 } as const;

export interface ReadingPlace {
  readonly page: Vec;
  readonly turn: number;
}

function faceTable(angle: number, side: number): number {
  return angle - (side * Math.PI) / 2;
}

export const READING_PLACES: readonly ReadingPlace[] = TABLES.flatMap((angle) =>
  SIDES.map((side) => ({ page: besideTable(angle, side * STAND_ASIDE, 0, TABLE.top + 0.116), turn: faceTable(angle, side) + Math.PI })),
);

export function onWall(asset: string, segment: number, up: number, inwards = 0): Piece {
  return { asset, at: around(angleOf(segment), radius - inwards, up), turn: facingIn(angleOf(segment)) };
}

export function ladderAt(stop: number): Piece {
  return { asset: "lib_ladder", at: around(angleOf(stop), RAIL.radius), turn: facingIn(angleOf(stop)) };
}

function ring(): Piece[] {
  const segments = Array.from({ length: SEGMENTS }, (_, i) => i);
  const half = Math.PI / SEGMENTS;
  return segments.flatMap((segment): Piece[] => [
    onWall("lib_gallery", segment, gallery),
    onWall("lib_upper", segment, gallery),
    { asset: "lib_column", at: around(angleOf(segment) + half, radius - 0.02) },
    { asset: "lib_rib", at: [0, 0, out], turn: facingIn(angleOf(segment) + half) },
    ...(segment === 0 || segment === SECRET ? [] : [onWall("lib_shelf", segment, 0)]),
    ...(segment === 0 ? [] : [onWall(`lib_plate_${CLASSES[segment]}`, segment, gallery - 0.28, 0.99)]),
    ...(segment >= RAIL.from && segment <= RAIL.to ? [{ ...onWall("lib_rail", segment, 2.5, radius - RAIL.radius), scale: [RAIL.radius / radius, 1, 1] } satisfies Piece] : []),
  ]);
}

function readingTables(): Piece[] {
  return TABLES.flatMap((angle, i): Piece[] => [
    { asset: "lib_table", at: around(angle, TABLE.radius), turn: facingIn(angle) },
    ...SIDES.flatMap((side, s): Piece[] => [
      { asset: "lib_chair", at: besideTable(angle, side * CHAIR_ASIDE, ((i + s) % 2) * 0.03), turn: faceTable(angle, side) },
      { asset: "lib_stand", at: besideTable(angle, side * STAND_ASIDE, 0, TABLE.top), turn: faceTable(angle, side) + Math.PI },
    ]),
  ]);
}

export const lampOf = (table: number): Lamp => `lamp-${table}`;

export function lampAt(table: number): Piece {
  const angle = TABLES[table]!;
  return { asset: "lib_lamp", at: around(angle, TABLE.radius, TABLE.top), turn: facingIn(angle) };
}

export function furnishRotunda(): Furnishing<RotundaPart> {
  const half = Math.PI / SEGMENTS;
  return {
    pieces: [
      ...ring(),
      ...readingTables(),
      onWall("lib_recess", SECRET, 0),
      { asset: "lib_stop", at: around(angleOf(RAIL.to) + half, RAIL.radius, 2.5) },
      { asset: "lib_stop", at: around(angleOf(RAIL.from) - half, RAIL.radius, 2.5) },
      { asset: "lib_desk", at: [0, 0, out] },
      { asset: "lib_trolley", at: around(angleOf(SEGMENTS - 1), radius - 0.72), turn: facingIn(angleOf(SEGMENTS - 1)) },
      { asset: "lib_lectern", at: [0, DESK.top, HER_BOOK_AT[2]] },
      { asset: "lib_pencils", at: PENCILS_AT },
      { asset: "lib_inkwell", at: INKWELL_AT },
    ],
    moving: {
      ...Object.fromEntries(TABLES.map((_, table) => [lampOf(table), lampAt(table)])),
      ladder: ladderAt(RAIL.from),
      secret: onWall("lib_shelf", SECRET, 0),
      eye: { asset: "lib_eye", at: [0, crown, out] },
    },
    panes: [],
    seats: { lib_chair: [pose([0, 0.49, 0.03])] },
    keys: {
      lib_chair: [
        { code: "KeyD", label: "D", verb: "Turn the page" },
        { code: "KeyA", label: "A", verb: "Page back" },
        { code: "KeyW", label: "W", verb: "Another book" },
      ],
    },
    keeper: { at: HER_PLACE, turn: 0 },
    lights: [
      ...TABLES.map((angle) => ({ ...READING_LAMP, at: around(angle, TABLE.radius, TABLE.top + 0.5) })),
      { at: [0, 4.6, out], reach: 9, color: 0xfff0d6, strength: 2.4 },
      { at: [0, 2.3, -1.4], reach: 4, color: 0xffdfb0, strength: 1.2 },
      { ...READING_LAMP, at: around(angleOf(SECRET), radius - 0.6, 1.4), strength: 0 },
    ],
  };
}

export const LIGHT = { tables: [0, 1, 2, 3], room: 4, secret: 6 } as const;
