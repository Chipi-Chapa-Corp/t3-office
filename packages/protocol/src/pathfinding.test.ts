import { describe, expect, it } from "vitest";
import {
  buildOfficeNavGrid,
  type Collider,
  createCollider,
  findOfficePath,
  getVakhterBoothRect,
  hasClearLineOfSight,
  isNavPointWalkable,
  type OfficeLayout,
  type PlacedFurniture,
  type Rect,
} from "./index.ts";

function makeTestLayout(): OfficeLayout {
  const hallwayRect: Rect = { x: 100, y: 310, w: 680, h: 140 };
  const room1Rect: Rect = { x: 110, y: 80, w: 260, h: 210 };
  const room1Door: Rect = { x: 205, y: 278, w: 70, h: 24 };
  const jrRect: Rect = { x: 400, y: 80, w: 244, h: 210 };
  const jrDoor: Rect = { x: 487, y: 278, w: 70, h: 24 };

  return {
    width: 980,
    height: 560,
    hallwayRect,
    rooms: [
      {
        id: "room-1",
        hostId: "h-1",
        threadId: "t-1",
        projectId: "p-1",
        title: "Alpha",
        projectName: "demo",
        status: "idle",
        ownerName: "Owner",
        ownerUserId: null,
        ownerColor: "#38bdf8",
        unlocked: true,
        isPrivate: false,
        hostEnabled: true,
        rect: room1Rect,
        doorRect: room1Door,
        mainDeskZoneId: "desk-1",
        cubicleZoneIds: [],
      },
    ],
    janitorRoom: {
      id: "room:janitor",
      rect: jrRect,
      doorRect: jrDoor,
      bedRect: { x: jrRect.x + 24, y: jrRect.y + 26, w: 94, h: 54 },
      mopSpot: { x: jrDoor.x + jrDoor.w + 28, y: jrRect.y + jrRect.h - 34 },
      label: "Уборщик",
    },
    zones: [
      {
        id: "desk-1",
        kind: "main_desk",
        roomId: "room-1",
        hostId: "h-1",
        threadId: "t-1",
        targetThreadId: "t-1",
        subagentId: null,
        label: "Alpha",
        subtitle: null,
        status: "idle",
        provider: "claude",
        writable: true,
        accentColor: "#38bdf8",
        agentSeat: { x: room1Rect.x + 130, y: room1Rect.y + 72 },
        rect: { x: room1Rect.x + 40, y: room1Rect.y + 18, w: 180, h: 96 },
      },
    ],
    quarters: [],
    newRoomDoor: {
      id: "new-room-door",
      kind: "new_room_door",
      roomId: null,
      hostId: null,
      threadId: null,
      targetThreadId: null,
      subagentId: null,
      label: "+ Connect",
      subtitle: null,
      status: null,
      provider: null,
      writable: false,
      accentColor: "#38bdf8",
      agentSeat: null,
      rect: { x: 810, y: 320, w: 110, h: 120 },
    },
  };
}

describe("office pathfinding", () => {
  it("routes between rooms through doorways without crossing walls or Vakhter booth", () => {
    const layout = makeTestLayout();
    const grid = buildOfficeNavGrid(layout, []);
    const from = { x: 160, y: 210 };
    const to = { x: 520, y: 220 };
    const path = findOfficePath(grid, from, to);

    expect(path.length).toBeGreaterThanOrEqual(2);
    const booth = getVakhterBoothRect(layout.hallwayRect);

    let prev = from;
    for (const wp of path) {
      expect(hasClearLineOfSight(grid, prev.x, prev.y, wp.x, wp.y)).toBe(true);
      expect(
        wp.x > booth.x && wp.x < booth.x + booth.w && wp.y > booth.y && wp.y < booth.y + booth.h,
      ).toBe(false);
      prev = wp;
    }
    expect(Math.hypot(prev.x - to.x, prev.y - to.y)).toBeLessThanOrEqual(16);
  });

  it("routes around placed furniture and rotated obstacles in the hallway", () => {
    const layout = makeTestLayout();
    const furniture: PlacedFurniture[] = [
      {
        id: "sofa-block",
        kind: "sofa",
        x: 340,
        y: 380,
        rotation: Math.PI / 2,
        lit: true,
      },
    ];
    const grid = buildOfficeNavGrid(layout, furniture);
    expect(isNavPointWalkable(grid, 340, 380)).toBe(false);

    const from = { x: 240, y: 380 };
    const to = { x: 460, y: 380 };
    const path = findOfficePath(grid, from, to);

    expect(path.length).toBeGreaterThanOrEqual(2);
    let prev = from;
    for (const wp of path) {
      expect(hasClearLineOfSight(grid, prev.x, prev.y, wp.x, wp.y)).toBe(true);
      prev = wp;
    }
    expect(Math.hypot(prev.x - to.x, prev.y - to.y)).toBeLessThanOrEqual(16);
  });

  it("navigates out from behind a room desk and around the janitor bed", () => {
    const layout = makeTestLayout();
    const grid = buildOfficeNavGrid(layout, []);

    const agentSeat = layout.zones[0]!.agentSeat!;
    const hallTarget = { x: 380, y: 400 };
    const path = findOfficePath(grid, agentSeat, hallTarget);
    expect(path.length).toBeGreaterThanOrEqual(2);

    const last = path[path.length - 1]!;
    expect(Math.hypot(last.x - hallTarget.x, last.y - hallTarget.y)).toBeLessThanOrEqual(16);

    const jr = layout.janitorRoom!;
    const bedCenter = { x: jr.bedRect.x + jr.bedRect.w / 2, y: jr.bedRect.y + jr.bedRect.h / 2 };
    expect(isNavPointWalkable(grid, bedCenter.x, bedCenter.y)).toBe(false);

    const mopApproach = { x: jr.mopSpot.x - 20, y: jr.mopSpot.y - 10 };
    const jrPath = findOfficePath(grid, { x: jr.rect.x + 25, y: jr.rect.y + 130 }, mopApproach);
    let prev = { x: jr.rect.x + 25, y: jr.rect.y + 130 };
    for (const wp of jrPath) {
      expect(hasClearLineOfSight(grid, prev.x, prev.y, wp.x, wp.y)).toBe(true);
      prev = wp;
    }
  });

  it("walks below what stands on the floor above", () => {
    const layout = makeTestLayout();
    const { x: left, y: top, w, h } = layout.hallwayRect;
    const [x, y] = [left + w / 2, top + h / 2];
    const wall = createCollider(x, y, 20, 20, 6);
    const walkable = (outdoorColliders: readonly Collider[]) => isNavPointWalkable(buildOfficeNavGrid(layout, [], { outdoorColliders }), x, y);
    expect(walkable([])).toBe(true);
    expect(walkable([{ ...wall, bottom: 0 }])).toBe(false);
    expect(walkable([{ ...wall, bottom: 2.9 }])).toBe(true);
  });
});
