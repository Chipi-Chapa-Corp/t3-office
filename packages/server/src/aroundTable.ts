import { type MeetingPlace, type OfficeLayout, type PlacedFurniture, type Point2D, buildOfficeNavGrid, getSeatSlots, isNavPointWalkable } from "@t3-office/protocol";
import { findArea } from "./besidePerson.ts";
import { pointInRect } from "./layout.ts";

const CHAIR_APPROACHES = [36, 44, 52, 60];
const CHAIR_SIDES = [0, 0.35, -0.35, 0.7, -0.7];
const STANDING_RINGS = [48, 60];
const STANDING_ANGLES = 12;
const ELBOW_ROOM = 26;

export function findPlacesAround(
  layout: OfficeLayout,
  furniture: readonly PlacedFurniture[],
  table: PlacedFurniture,
  takenSlots: ReadonlySet<number>,
  people: readonly Point2D[],
  count: number,
): MeetingPlace[] {
  const area = findArea(layout, table);
  if (!area) return [];
  const grid = buildOfficeNavGrid(layout, furniture);
  const isFree = ({ x, y }: Point2D) => pointInRect(x, y, area) && isNavPointWalkable(grid, x, y);
  const at = (angle: number, distance: number) => ({ x: table.x + Math.sin(angle) * distance, y: table.y + Math.cos(angle) * distance });
  const seated = getSeatSlots(table).flatMap(({ slot, x, y }) => {
    const angle = Math.atan2(x - table.x, y - table.y);
    const approach = CHAIR_APPROACHES.flatMap((distance) => CHAIR_SIDES.map((side) => at(angle + side, distance))).find(isFree);
    return approach && !takenSlots.has(slot) ? [{ ...approach, seatSlot: slot }] : [];
  });
  const places: MeetingPlace[] = seated.slice(0, count);
  for (const ring of STANDING_RINGS) {
    for (let i = 0; i < STANDING_ANGLES && places.length < count; i += 1) {
      const spot = at(table.rotation + (i / STANDING_ANGLES) * Math.PI * 2, ring);
      const hasRoom = [...places, ...people].every(({ x, y }) => Math.hypot(x - spot.x, y - spot.y) >= ELBOW_ROOM);
      if (isFree(spot) && hasRoom) places.push({ ...spot, seatSlot: null });
    }
  }
  return places;
}
