import { expect, it } from "vitest";
import { getOfficeExteriorBounds, type OfficeLayout, reanchorPointForLayoutShift } from "./office.ts";
import { QuarterNameSchema } from "./quarters.ts";
import { clampToWalkableOffice, getQuarterBounds, isPointWalkable } from "./walkable.ts";

const EVERY_QUARTER = QuarterNameSchema.options;
const BODY = 12;

function layOut(roomDepth: number, quarters: OfficeLayout["quarters"]): OfficeLayout {
  const door = { x: 996, y: 2018, w: 142, h: 116 };
  const zone = { roomId: null, hostId: null, threadId: null, targetThreadId: null, subagentId: null, subtitle: null, status: null, provider: null, writable: false, accentColor: "#22c55e", agentSeat: null };
  const room = { id: "room", hostId: "host", threadId: "thread", projectId: "project", projectName: "Project", title: "Room", status: "idle" as const, ownerName: "", ownerUserId: null, ownerColor: "#f472b6", unlocked: false, isPrivate: false, hostEnabled: true, rect: { x: 72, y: 2176, w: 420, h: roomDepth }, doorRect: { x: 242, y: 2166, w: 80, h: 24 }, mainDeskZoneId: "desk", cubicleZoneIds: [] };
  return { width: 1240, height: 2560, hallwayRect: { x: 72, y: 2000, w: 896, h: 152 }, rooms: [room], zones: [], newRoomDoor: { ...zone, id: "door", kind: "new_room_door", label: "New room", rect: door }, quarters };
}

it("a closed quarter cannot be entered, an open one can be walked into without a gap", () => {
  const [closed, open] = [layOut(330, []), layOut(330, EVERY_QUARTER)];
  for (const name of EVERY_QUARTER) {
    const { x, y, w, h } = getQuarterBounds(open, name);
    const town = getOfficeExteriorBounds(open);
    const street = Math.max(x, town.x) + Math.min(w, town.w) / 2;
    expect(isPointWalkable(street, y + h - BODY, closed)).toBe(false);
    for (let south = town.y + BODY; south <= y + h - BODY; south += 4) expect(clampToWalkableOffice(street, south, open, BODY)).toEqual({ x: street, y: south });
    expect(clampToWalkableOffice(street, y + h + 900, open, BODY)).toEqual({ x: street, y: y + h - BODY });
  }
});

it("who stands in a quarter keeps the place when the office grows", () => {
  const [before, after] = [layOut(330, EVERY_QUARTER), layOut(1530, EVERY_QUARTER)];
  for (const name of EVERY_QUARTER) {
    const [old, next] = [getQuarterBounds(before, name), getQuarterBounds(after, name)];
    const moved = reanchorPointForLayoutShift(old.x + 300, old.y + 2000, before, after)!;
    expect(Math.hypot(moved.x - next.x - 300, moved.y - next.y - 2000)).toBeLessThan(1);
  }
});
