import {
  type OfficeLayout,
  type PlacedFurniture,
  type Point2D,
  type Rect,
  buildOfficeNavGrid,
  isNavPointWalkable,
} from "@t3-office/protocol";
import { pointInRect } from "./layout.ts";

export interface Standing extends Point2D {
  readonly angle: number;
}

const POLITE_DISTANCES = [38, 48];
const SIDES = [Math.PI / 2, -Math.PI / 2, (Math.PI * 2) / 3, (-Math.PI * 2) / 3];
const DOOR_CLEARANCE = 34;
const ELBOW_ROOM = 28;

export function findArea(layout: OfficeLayout, { x, y }: Point2D): Rect | null {
  return [...layout.rooms.map(({ rect }) => rect), layout.hallwayRect].find((rect) => pointInRect(x, y, rect)) ?? null;
}

function isInDoorway(layout: OfficeLayout, { x, y }: Point2D): boolean {
  return layout.rooms.some(({ doorRect }) => pointInRect(x, y, {
    x: doorRect.x - DOOR_CLEARANCE,
    y: doorRect.y - DOOR_CLEARANCE,
    w: doorRect.w + DOOR_CLEARANCE * 2,
    h: doorRect.h + DOOR_CLEARANCE * 2,
  }));
}

export function findSpotBeside(
  layout: OfficeLayout,
  furniture: readonly PlacedFurniture[],
  person: Standing,
  others: readonly Point2D[],
): Point2D | null {
  const area = findArea(layout, person);
  if (!area) return null;
  const grid = buildOfficeNavGrid(layout, furniture);
  const spots = POLITE_DISTANCES.flatMap((distance) =>
    SIDES.map((side) => ({
      x: person.x + Math.sin(person.angle + side) * distance,
      y: person.y + Math.cos(person.angle + side) * distance,
    })),
  );
  return spots.find((spot) =>
    pointInRect(spot.x, spot.y, area) &&
    isNavPointWalkable(grid, spot.x, spot.y) &&
    !isInDoorway(layout, spot) &&
    others.every(({ x, y }) => Math.hypot(x - spot.x, y - spot.y) > ELBOW_ROOM)) ?? null;
}
