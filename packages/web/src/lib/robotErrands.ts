import { type Meeting, type PlacedFurniture, type Point2D, type RobotCall, getSeatSlots } from "@t3-office/protocol";
import type { WalkPoint } from "./agentWalk3d.ts";
import { toWorldX, toWorldZ } from "./office3dBuilder.ts";
import type { Errand } from "./robotVisits.ts";

function toWorld({ x, y }: Point2D): WalkPoint {
  return { x: toWorldX(x), z: toWorldZ(y) };
}

export function listErrands(
  calls: readonly RobotCall[],
  meetings: readonly Meeting[],
  furniture: readonly PlacedFurniture[],
  personAt: (personId: string) => WalkPoint | null,
): Errand[] {
  const atTables = meetings.flatMap(({ tableId, since, robots }) => {
    const table = furniture.find(({ id }) => id === tableId);
    if (!table) return [];
    return robots.flatMap(({ zoneId, place, state }) => {
      if (!place || state === "busy") return [];
      const seat = getSeatSlots(table).find(({ slot }) => slot === place.seatSlot) ?? null;
      return [{ zoneId, goal: toWorld(place), since, facing: toWorld(table), seat }];
    });
  });
  const visits = calls.flatMap(({ zoneId, personId, visit }) => {
    if (!visit || atTables.some((errand) => errand.zoneId === zoneId)) return [];
    return [{ zoneId, goal: toWorld(visit), since: visit.since, facing: personAt(personId), seat: null }];
  });
  return [...atTables, ...visits];
}
