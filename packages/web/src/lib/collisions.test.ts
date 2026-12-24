import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  buildOfficeColliders,
  clampToWalkableOffice,
  createCollider,
  distanceToCollider,
  getOfficeExteriorBounds,
  getSeatSlots,
  getSkateparkBounds,
  isPointWalkable,
  raiseCollider,
  reanchorPointForLayoutShift,
  type OfficeLayout,
  type PlacedFurniture,
} from "@t3-office/protocol";
import {
  furnitureForLayout,
  isPointInsideBuilding,
  pickAvailableSeatSlot,
  resolveCircleCollisions,
  sampleColliderSupportY,
} from "./collisions.ts";
import { freezeStaticFurniture, getFurnitureBaseY, syncFurnitureMeshTransform } from "./furniture3d.ts";
import { toWorldX, toWorldZ } from "./office3dBuilder.ts";
import { sampleGroundUnderRamps } from "./physics/groundHeight.ts";

function createTestLayout(): OfficeLayout {
  return {
    width: 1200,
    height: 900,
    hallwayRect: { x: 60, y: 400, w: 900, h: 140 },
    rooms: [
      {
        id: "room-1",
        hostId: "host-1",
        threadId: "thread-1",
        projectId: "proj-1",
        title: "Room 1",
        projectName: "proj",
        status: "running",
        ownerName: "Alice",
        ownerUserId: null,
        ownerColor: "#38bdf8",
        unlocked: false,
        isPrivate: false,
        hostEnabled: true,
        rect: { x: 100, y: 80, w: 320, h: 280 },
        doorRect: { x: 220, y: 348, w: 80, h: 24 },
        mainDeskZoneId: "zone-main",
        cubicleZoneIds: [],
      },
    ],
    zones: [
      {
        id: "zone-main",
        kind: "main_desk",
        rect: { x: 120, y: 100, w: 280, h: 120 },
        roomId: "room-1",
        hostId: "host-1",
        threadId: "thread-1",
        targetThreadId: "thread-1",
        subagentId: null,
        label: "Main",
        subtitle: null,
        status: "running",
        provider: null,
        writable: true,
        accentColor: "#38bdf8",
        agentSeat: { x: 260, y: 150 },
      },
    ],
    quarters: [],
    newRoomDoor: {
      id: "action:new-room",
      kind: "new_room_door",
      rect: { x: 1000, y: 410, w: 120, h: 110 },
      roomId: null,
      hostId: null,
      threadId: null,
      targetThreadId: null,
      subagentId: null,
      label: "+ New Room",
      subtitle: null,
      status: null,
      provider: null,
      writable: false,
      accentColor: "#22c55e",
      agentSeat: null,
    },
  };
}

describe("office collisions", () => {
  it("waits for the room floor before restoring furniture during a rapid reopen", () => {
    const layout = createTestLayout();
    const dissolving = { ...layout, rooms: [], zones: [] };
    const sofa: PlacedFurniture = {
      id: "sofa", kind: "sofa", x: 260, y: 290, rotation: 0, lit: true,
      anchor: { area: "room", roomId: "room-1", rx: 0.5, ry: 0.75 },
    };
    const groundWith = (floorY: number | null) => ({ offices: [{ sampleFloorY: () => floorY }], exterior: null, layout });
    const furniture = [sofa];
    expect(furnitureForLayout(dissolving, furniture)).toEqual([]);
    const restored = furnitureForLayout(layout, furniture);
    expect(restored).toEqual([sofa]);
    const mesh = new THREE.Group();
    mesh.position.set(toWorldX(sofa.x), getFurnitureBaseY(sofa.x, sofa.y, groundWith(null)), toWorldZ(sofa.y));
    freezeStaticFurniture(mesh, sofa.kind);
    expect(mesh.matrixWorld.elements[13]).toBe(-0.36);
    syncFurnitureMeshTransform(mesh, restored[0]!, getFurnitureBaseY(sofa.x, sofa.y, groundWith(0)));
    expect(mesh.matrixWorld.elements[13]).toBe(0);
  });

  it("holds up whoever is still leaving a room that is already gone from the layout", () => {
    const withoutRoom = { sampleFloorY: () => null };
    const whileOpen = { sampleFloorY: () => 0 };
    const ground = { exterior: null, layout: createTestLayout() };
    expect(sampleGroundUnderRamps({ ...ground, offices: [withoutRoom] }, 0, 0)).toBe(-0.36);
    expect(sampleGroundUnderRamps({ ...ground, offices: [withoutRoom, whileOpen] }, 0, 0)).toBe(0);
  });

  it("blocks walking through room walls while letting avatars walk cleanly through open doorways", () => {
    const layout = createTestLayout();
    const colliders = buildOfficeColliders(layout, []);

    const atLeftWall = resolveCircleCollisions(100, 220, 15, colliders);
    expect(Math.abs(atLeftWall.x - 100)).toBeGreaterThan(10);

    const atDoorCenter = resolveCircleCollisions(260, 360, 15, colliders);
    expect(atDoorCenter.x).toBe(260);
    expect(atDoorCenter.y).toBe(360);

    const atEastGlassWall = resolveCircleCollisions(960, 418, 9, colliders);
    expect(Math.hypot(atEastGlassWall.x - 960, atEastGlassWall.y - 418)).toBeGreaterThan(2);
    const atBridgeRail = resolveCircleCollisions(980, 441, 9, colliders);
    expect(Math.hypot(atBridgeRail.x - 980, atBridgeRail.y - 441)).toBeGreaterThan(2);
    const atPatioCheekFence = resolveCircleCollisions(1000, 418, 9, colliders);
    expect(Math.hypot(atPatioCheekFence.x - 1000, atPatioCheekFence.y - 418)).toBeGreaterThan(2);

    const atPatioGateCenter = resolveCircleCollisions(980, 465, 9, colliders);
    expect(atPatioGateCenter.x).toBe(980);
    expect(atPatioGateCenter.y).toBe(465);
    expect(isPointWalkable(980, 465, layout, 8)).toBe(true);
  });

  it("lets a table stop and carry only those who are on its own storey", () => {
    const [cellar, street, above] = [-2.8, 0, 3];
    const table = createCollider(0, 0, 20, 20, 0.8);
    const upstairs = raiseCollider(table, above);
    const isStopped = (rise: number, by: typeof table) => resolveCircleCollisions(25, 0, 9, [by], rise).x > 25;
    expect([cellar, street, above].map((rise) => isStopped(rise, table))).toEqual([false, true, false]);
    expect([cellar, street, above].map((rise) => isStopped(rise, upstairs))).toEqual([false, false, true]);
    expect(sampleColliderSupportY(0, 0, 9, [table, upstairs], above + 0.8, above)).toBeCloseTo(above + 0.8);
    expect(sampleColliderSupportY(0, 0, 9, [table, upstairs], above, above)).toBe(above);
    expect(sampleColliderSupportY(0, 0, 9, [table, upstairs], 0.8)).toBeCloseTo(0.8);
  });

  it("lets avatars walk straight out through the open west park door and south entrance while blocking solid exterior walls", () => {
    const layout = createTestLayout();
    const colliders = buildOfficeColliders(layout, []);
    const h = layout.hallwayRect;
    const hallCY = h.y + h.h / 2;
    const hallCX = h.x + h.w / 2;

    for (let x = h.x + 24; x >= h.x - 140; x -= 8) {
      const clamped = clampToWalkableOffice(x, hallCY, layout, 8);
      const resolved = resolveCircleCollisions(clamped.x, clamped.y, 9, colliders);
      expect(resolved.x).toBeCloseTo(x, 3);
      expect(resolved.y).toBeCloseTo(hallCY, 3);
    }

    const solidWestWall = resolveCircleCollisions(h.x, h.y + h.h - 18, 9, colliders);
    expect(Math.abs(solidWestWall.x - h.x)).toBeGreaterThan(5);

    for (let y = h.y + h.h - 24; y <= h.y + h.h + 140; y += 8) {
      const clamped = clampToWalkableOffice(hallCX, y, layout, 8);
      const resolved = resolveCircleCollisions(clamped.x, clamped.y, 9, colliders);
      expect(resolved.x).toBeCloseTo(hallCX, 3);
      expect(resolved.y).toBeCloseTo(y, 3);
    }

    const solidSouthWall = resolveCircleCollisions(h.x + 60, h.y + h.h, 9, colliders);
    expect(Math.abs(solidSouthWall.y - (h.y + h.h))).toBeGreaterThan(5);
  });

  it("never creates phantom room colliders in empty outdoor room slots (asymmetric 1-top / 2-bottom layout)", () => {
    const asymmetric: OfficeLayout = {
      width: 1230,
      height: 2570,
      hallwayRect: { x: 72, y: 2000, w: 896, h: 152 },
      rooms: [
        {
          id: "room:top-left",
          hostId: "h1",
          threadId: "t1",
          projectId: "p1",
          title: "Top Left",
          ownerName: "Krico",
          ownerUserId: null,
          ownerColor: "#38bdf8",
          projectName: "proj",
          status: "idle",
          unlocked: false,
          isPrivate: false,
          hostEnabled: true,
          rect: { x: 72, y: 1646, w: 420, h: 330 },
          doorRect: { x: 242, y: 1966, w: 80, h: 24 },
          mainDeskZoneId: "z1",
          cubicleZoneIds: [],
        },
        {
          id: "room:bot-left",
          hostId: "h1",
          threadId: "t2",
          projectId: "p1",
          title: "Bot Left",
          ownerName: "Krico",
          ownerUserId: null,
          ownerColor: "#38bdf8",
          projectName: "proj",
          status: "idle",
          unlocked: false,
          isPrivate: false,
          hostEnabled: true,
          rect: { x: 72, y: 2176, w: 420, h: 330 },
          doorRect: { x: 242, y: 2166, w: 80, h: 24 },
          mainDeskZoneId: "z2",
          cubicleZoneIds: [],
        },
        {
          id: "room:bot-right",
          hostId: "h2",
          threadId: "t3",
          projectId: "p2",
          title: "Bot Right",
          ownerName: "Chelokot",
          ownerUserId: null,
          ownerColor: "#f472b6",
          projectName: "proj",
          status: "idle",
          unlocked: false,
          isPrivate: false,
          hostEnabled: true,
          rect: { x: 548, y: 2176, w: 420, h: 330 },
          doorRect: { x: 718, y: 2166, w: 80, h: 24 },
          mainDeskZoneId: "z3",
          cubicleZoneIds: [],
        },
      ],
      zones: [],
      quarters: [],
      newRoomDoor: {
        id: "new-room-door",
        kind: "new_room_door",
        roomId: null,
        hostId: null,
        threadId: null,
        targetThreadId: null,
        subagentId: null,
        label: "+ Connect T3",
        subtitle: null,
        status: null,
        provider: null,
        writable: false,
        accentColor: "#38bdf8",
        agentSeat: null,
        rect: { x: 1008, y: 2016, w: 120, h: 120 },
      },
    };
    const colliders = buildOfficeColliders(asymmetric, []);

    for (const [x, y] of [
      [445, 1607],
      [560, 1750],
      [750, 1850],
      [920, 1700],
      [1060, 1800],
    ] as const) {
      expect(isPointWalkable(x, y, asymmetric, 8)).toBe(true);
      const clamped = clampToWalkableOffice(x, y, asymmetric, 8);
      const resolved = resolveCircleCollisions(clamped.x, clamped.y, 9, colliders);
      expect(resolved.x).toBeCloseTo(x, 3);
      expect(resolved.y).toBeCloseTo(y, 3);
    }

    const solidHallNorthWall = resolveCircleCollisions(700, 2000, 9, colliders);
    expect(Math.abs(solidHallNorthWall.y - 2000)).toBeGreaterThan(5);
    const solidTopLeftEastWall = resolveCircleCollisions(492, 1800, 9, colliders);
    expect(Math.abs(solidTopLeftEastWall.x - 492)).toBeGreaterThan(5);
  });

  it("blocks main desks and rotated custom furniture footprints", () => {
    const layout = createTestLayout();
    const sofa: PlacedFurniture = {
      id: "furn-1",
      kind: "sofa",
      x: 600,
      y: 470,
      rotation: Math.PI / 2,
      lit: true,
    };
    const colliders = buildOfficeColliders(layout, [sofa]);

    const insideDesk = resolveCircleCollisions(260, 125, 15, colliders);
    expect(Math.hypot(insideDesk.x - 260, insideDesk.y - 125)).toBeGreaterThan(10);

    const southOfSeat = resolveCircleCollisions(260, 190, 15, colliders);
    expect(southOfSeat.x).toBe(260);
    expect(southOfSeat.y).toBe(190);

    const sideOfRotatedSofa = resolveCircleCollisions(600, 435, 15, colliders);
    expect(sideOfRotatedSofa.y).toBeLessThan(435);

    const clearOnShortAxis = resolveCircleCollisions(635, 470, 15, colliders);
    expect(clearOnShortAxis.x).toBe(635);
    expect(clearOnShortAxis.y).toBe(470);
  });

  it("lets players approach tightly against synth_station at 0, 90, and 45 degrees", () => {
    const layout = createTestLayout();
    const playerRadius = 9;

    const synth0: PlacedFurniture = {
      id: "synth-0",
      kind: "synth_station",
      x: 600,
      y: 470,
      rotation: 0,
      lit: true,
    };
    const colliders0 = buildOfficeColliders(layout, [synth0]);
    const clearFront0 = resolveCircleCollisions(600, 488, playerRadius, colliders0);
    expect(clearFront0.x).toBeCloseTo(600, 4);
    expect(clearFront0.y).toBeCloseTo(488, 4);

    const blockedFront0 = resolveCircleCollisions(600, 480, playerRadius, colliders0);
    expect(blockedFront0.x).toBeCloseTo(600, 4);
    expect(Math.abs(blockedFront0.y - 487)).toBeLessThan(1);

    const synth90: PlacedFurniture = {
      id: "synth-90",
      kind: "synth_station",
      x: 600,
      y: 470,
      rotation: Math.PI / 2,
      lit: true,
    };
    const colliders90 = buildOfficeColliders(layout, [synth90]);
    const clearSide90 = resolveCircleCollisions(618, 470, playerRadius, colliders90);
    expect(clearSide90.x).toBeCloseTo(618, 4);
    expect(clearSide90.y).toBeCloseTo(470, 4);

    const blockedSide90 = resolveCircleCollisions(610, 470, playerRadius, colliders90);
    expect(Math.abs(blockedSide90.x - 617)).toBeLessThan(1);
    expect(blockedSide90.y).toBeCloseTo(470, 4);

    const synth45: PlacedFurniture = {
      id: "synth-45",
      kind: "synth_station",
      x: 600,
      y: 470,
      rotation: Math.PI / 4,
      lit: true,
    };
    const colliders45 = buildOfficeColliders(layout, [synth45]);
    const diagClearX = 600 + 18 * Math.SQRT1_2;
    const diagClearY = 470 + 18 * Math.SQRT1_2;
    const clear45 = resolveCircleCollisions(diagClearX, diagClearY, playerRadius, colliders45);
    expect(clear45.x).toBeCloseTo(diagClearX, 4);
    expect(clear45.y).toBeCloseTo(diagClearY, 4);

    const inside45X = 600 + 10 * Math.SQRT1_2;
    const inside45Y = 470 - 10 * Math.SQRT1_2;
    const blocked45 = resolveCircleCollisions(inside45X, inside45Y, playerRadius, colliders45);
    expect(Math.abs(Math.hypot(blocked45.x - inside45X, blocked45.y - inside45Y) - 13)).toBeLessThan(2);

    const frontOverlap45X = 600 + 3 * Math.SQRT1_2;
    const frontOverlap45Y = 470 + 3 * Math.SQRT1_2;
    const pushedFront45 = resolveCircleCollisions(
      frontOverlap45X,
      frontOverlap45Y,
      playerRadius,
      colliders45,
    );
    const fwx = pushedFront45.x - 600;
    const fwy = pushedFront45.y - 470;
    expect(Math.abs(Math.abs(fwx * Math.SQRT1_2 + fwy * Math.SQRT1_2) - 17)).toBeLessThan(1);
  });

  it("uses rotated OBBs that block inside the rotated box while clearing rotated AABB corners", () => {
    const layout = createTestLayout();
    const playerRadius = 9;
    const sofa45: PlacedFurniture = {
      id: "sofa-45",
      kind: "sofa",
      x: 600,
      y: 470,
      rotation: Math.PI / 4,
      lit: true,
    };
    const colliders = buildOfficeColliders(layout, [sofa45]);

    const cornerPass = resolveCircleCollisions(620, 490, playerRadius, colliders);
    expect(cornerPass.x).toBeCloseTo(620, 4);
    expect(cornerPass.y).toBeCloseTo(490, 4);

    const oppositeCornerPass = resolveCircleCollisions(580, 450, playerRadius, colliders);
    expect(oppositeCornerPass.x).toBeCloseTo(580, 4);
    expect(oppositeCornerPass.y).toBeCloseTo(450, 4);

    const insideMid = resolveCircleCollisions(610, 460, playerRadius, colliders);
    const mwx = insideMid.x - 600;
    const mwy = insideMid.y - 470;
    const midLocalY = Math.abs(mwx * Math.SQRT1_2 + mwy * Math.SQRT1_2);
    expect(Math.abs(midLocalY - 12 - playerRadius)).toBeLessThan(1);

    const insideEnd = resolveCircleCollisions(618, 452, playerRadius, colliders);
    const ewx = insideEnd.x - 600;
    const ewy = insideEnd.y - 470;
    const endLocalX = Math.abs(ewx * Math.SQRT1_2 - ewy * Math.SQRT1_2);
    expect(Math.abs(endLocalX - 34 - playerRadius)).toBeLessThan(2);
  });

  it("allows walking outdoors through animated doors while keeping exterior walls solid", () => {
    const layout = createTestLayout();
    const colliders = buildOfficeColliders(layout, []);
    const radius = 9;

    expect(isPointInsideBuilding(260, 260, layout)).toBe(true);
    expect(isPointInsideBuilding(260, 380, layout)).toBe(true);
    expect(isPointInsideBuilding(500, 470, layout)).toBe(true);
    expect(isPointInsideBuilding(1060, 465, layout)).toBe(true);
    expect(isPointInsideBuilding(10, 10, layout)).toBe(false);
    expect(isPointInsideBuilding(700, 200, layout)).toBe(false);
    expect(isPointInsideBuilding(500, 700, layout)).toBe(false);

    const westDoorY = layout.hallwayRect.y + layout.hallwayRect.h / 2;
    const westDoorPass = resolveCircleCollisions(layout.hallwayRect.x, westDoorY, radius, colliders);
    expect(westDoorPass.x).toBeCloseTo(layout.hallwayRect.x, 3);
    expect(isPointWalkable(layout.hallwayRect.x - 40, westDoorY, layout)).toBe(true);

    const southDoorX = layout.hallwayRect.x + layout.hallwayRect.w / 2;
    const southWallY = layout.hallwayRect.y + layout.hallwayRect.h;
    const southDoorPass = resolveCircleCollisions(southDoorX, southWallY, radius, colliders);
    expect(southDoorPass.y).toBeCloseTo(southWallY, 3);
    expect(isPointWalkable(southDoorX, southWallY + 40, layout)).toBe(true);

    const solidSouthWall = resolveCircleCollisions(layout.hallwayRect.x + 80, southWallY, radius, colliders);
    expect(Math.abs(solidSouthWall.y - southWallY)).toBeGreaterThan(5);

    const clampedFar = clampToWalkableOffice(500, 2000, layout, 14);
    expect(isPointWalkable(clampedFar.x, clampedFar.y, layout, 12)).toBe(true);
  });

  it("allocates distinct rotated multi-seat slots for sofa, lounge_bench, and meeting_table", () => {
    const sofa: PlacedFurniture = {
      id: "s-1",
      kind: "sofa",
      x: 400,
      y: 400,
      rotation: Math.PI / 4,
      lit: true,
    };
    const sofaSlots = getSeatSlots(sofa);
    expect(sofaSlots).toHaveLength(3);
    const first = pickAvailableSeatSlot(sofa, sofaSlots[0]!.x, sofaSlots[0]!.y, new Set());
    expect(first?.slot).toBe(0);
    const second = pickAvailableSeatSlot(sofa, sofaSlots[0]!.x, sofaSlots[0]!.y, new Set([0]));
    expect(second?.slot).toBe(1);
    const third = pickAvailableSeatSlot(sofa, sofaSlots[0]!.x, sofaSlots[0]!.y, new Set([0, 1]));
    expect(third?.slot).toBe(2);

    const bench: PlacedFurniture = {
      id: "b-1",
      kind: "lounge_bench",
      x: 500,
      y: 450,
      rotation: Math.PI / 2,
      lit: true,
    };
    const benchSlots = getSeatSlots(bench);
    expect(benchSlots).toHaveLength(2);
    expect(Math.hypot(benchSlots[0]!.x - benchSlots[1]!.x, benchSlots[0]!.y - benchSlots[1]!.y)).toBeGreaterThan(22);

    const table: PlacedFurniture = {
      id: "t-1",
      kind: "meeting_table",
      x: 600,
      y: 450,
      rotation: 0.6,
      lit: true,
    };
    const tableSlots = getSeatSlots(table);
    expect(tableSlots).toHaveLength(3);
    for (const slot of tableSlots) {
      const dist = Math.hypot(slot.x - table.x, slot.y - table.y);
      expect(dist).toBeGreaterThan(16);
      expect(dist).toBeLessThan(26);
    }
  });

  it("keeps visual frozen/animated furniture meshes, raycast hitboxes, colliders, and seat slots in sync after office expansion", () => {
    const beforeLayout = createTestLayout();
    const expandedLayout: OfficeLayout = {
      ...beforeLayout,
      width: beforeLayout.width + 240,
      hallwayRect: {
        ...beforeLayout.hallwayRect,
        w: beforeLayout.hallwayRect.w + 240,
      },
      rooms: [
        {
          ...beforeLayout.rooms[0]!,
          rect: {
            x: beforeLayout.rooms[0]!.rect.x + 240,
            y: beforeLayout.rooms[0]!.rect.y,
            w: beforeLayout.rooms[0]!.rect.w,
            h: beforeLayout.rooms[0]!.rect.h,
          },
          doorRect: {
            ...beforeLayout.rooms[0]!.doorRect,
            x: beforeLayout.rooms[0]!.doorRect.x + 240,
          },
        },
      ],
      zones: [
        {
          ...beforeLayout.zones[0]!,
          rect: {
            ...beforeLayout.zones[0]!.rect,
            x: beforeLayout.zones[0]!.rect.x + 240,
          },
          agentSeat: {
            x: beforeLayout.zones[0]!.agentSeat!.x + 240,
            y: beforeLayout.zones[0]!.agentSeat!.y,
          },
        },
      ],
      quarters: [],
      newRoomDoor: {
        ...beforeLayout.newRoomDoor,
        rect: {
          ...beforeLayout.newRoomDoor.rect,
          x: beforeLayout.newRoomDoor.rect.x + 240,
        },
      },
    };

    const sofaBefore: PlacedFurniture = {
      id: "furn-sofa-1",
      kind: "sofa",
      x: 240,
      y: 280,
      rotation: 0,
      lit: true,
    };
    const tableBefore: PlacedFurniture = {
      id: "furn-table-1",
      kind: "meeting_table",
      x: 320,
      y: 260,
      rotation: Math.PI / 6,
      lit: true,
    };

    const makeMesh = (item: PlacedFurniture) => {
      const group = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 0.8));
      body.position.set(0, 0.4, 0);
      group.add(body);
      group.position.set(toWorldX(item.x), 0, toWorldZ(item.y));
      group.rotation.y = item.rotation;
      group.updateMatrix();
      group.updateMatrixWorld(true);
      freezeStaticFurniture(group, item.kind);
      return { group, body };
    };

    const sofaVisual = makeMesh(sofaBefore);
    const tableVisual = makeMesh(tableBefore);
    expect(sofaVisual.group.matrixAutoUpdate).toBe(false);
    expect(sofaVisual.body.matrixAutoUpdate).toBe(false);
    expect(tableVisual.group.matrixAutoUpdate).toBe(true);
    tableVisual.group.position.y = 0.025;

    const shiftedSofaPos = reanchorPointForLayoutShift(
      sofaBefore.x,
      sofaBefore.y,
      beforeLayout,
      expandedLayout,
    )!;
    const shiftedTablePos = reanchorPointForLayoutShift(
      tableBefore.x,
      tableBefore.y,
      beforeLayout,
      expandedLayout,
    )!;
    const sofaAfter: PlacedFurniture = { ...sofaBefore, ...shiftedSofaPos };
    const tableAfter: PlacedFurniture = { ...tableBefore, ...shiftedTablePos };

    expect(sofaAfter.x).toBe(sofaBefore.x + 240);
    expect(sofaAfter.y).toBe(sofaBefore.y);

    expect(syncFurnitureMeshTransform(sofaVisual.group, sofaAfter)).toBe(true);
    expect(syncFurnitureMeshTransform(sofaVisual.group, sofaAfter)).toBe(false);
    expect(syncFurnitureMeshTransform(tableVisual.group, tableAfter)).toBe(true);

    expect(sofaVisual.group.position.x).toBeCloseTo(toWorldX(sofaAfter.x), 6);
    expect(sofaVisual.group.position.z).toBeCloseTo(toWorldZ(sofaAfter.y), 6);
    expect(sofaVisual.body.matrixWorld.elements[12]).toBeCloseTo(toWorldX(sofaAfter.x), 6);
    expect(sofaVisual.body.matrixWorld.elements[14]).toBeCloseTo(toWorldZ(sofaAfter.y), 6);
    expect(tableVisual.group.position.y).toBeCloseTo(0.025, 6);

    const rayAtOld = new THREE.Raycaster(
      new THREE.Vector3(toWorldX(sofaBefore.x), 5, toWorldZ(sofaBefore.y)),
      new THREE.Vector3(0, -1, 0),
    );
    const rayAtNew = new THREE.Raycaster(
      new THREE.Vector3(toWorldX(sofaAfter.x), 5, toWorldZ(sofaAfter.y)),
      new THREE.Vector3(0, -1, 0),
    );
    expect(rayAtOld.intersectObject(sofaVisual.group, true)).toHaveLength(0);
    expect(rayAtNew.intersectObject(sofaVisual.group, true).length).toBeGreaterThan(0);

    const collidersAfter = buildOfficeColliders(expandedLayout, [sofaAfter, tableAfter]);
    const atOldSofa = resolveCircleCollisions(sofaBefore.x, sofaBefore.y, 9, collidersAfter);
    expect(atOldSofa.x).toBeCloseTo(sofaBefore.x, 4);
    expect(atOldSofa.y).toBeCloseTo(sofaBefore.y, 4);

    const atNewSofa = resolveCircleCollisions(sofaAfter.x, sofaAfter.y, 9, collidersAfter);
    expect(Math.hypot(atNewSofa.x - sofaAfter.x, atNewSofa.y - sofaAfter.y)).toBeGreaterThan(15);

    const seat = pickAvailableSeatSlot(sofaAfter, sofaAfter.x, sofaAfter.y, new Set())!;
    expect(Math.hypot(toWorldX(seat.x) - sofaVisual.group.position.x, toWorldZ(seat.y) - sofaVisual.group.position.z)).toBeLessThan(0.3);
  });

  it("provides a single clean exterior walkable rectangle covering all 4 road sides and the west skatepark", () => {
    const layout = createTestLayout();
    const ext = getOfficeExteriorBounds(layout);
    const skate = getSkateparkBounds(layout);

    expect(skate.x).toBeGreaterThanOrEqual(ext.x);
    expect(skate.x + skate.w).toBeLessThanOrEqual(ext.x + ext.w);
    expect(skate.y).toBeGreaterThanOrEqual(ext.y);
    expect(skate.y + skate.h).toBeLessThanOrEqual(ext.y + ext.h);

    const northOutdoorY = ext.y + 40;
    const southOutdoorY = ext.y + ext.h - 40;
    const eastOutdoorX = ext.x + ext.w - 40;
    const westOutdoorX = ext.x + 40;
    const centerX = layout.hallwayRect.x + layout.hallwayRect.w / 2;
    const centerY = layout.hallwayRect.y + layout.hallwayRect.h / 2;

    expect(isPointWalkable(centerX, northOutdoorY, layout, 8)).toBe(true);
    expect(isPointWalkable(centerX, southOutdoorY, layout, 8)).toBe(true);
    expect(isPointWalkable(eastOutdoorX, centerY, layout, 8)).toBe(true);
    expect(isPointWalkable(westOutdoorX, centerY, layout, 8)).toBe(true);
    expect(isPointWalkable(skate.x + skate.w / 2, skate.y + skate.h / 2, layout, 8)).toBe(true);
  });
});

it("stands on the highest solid under the feet, whatever its angle and rounding", () => {
  let seed = 7;
  const random = (from: number, to: number) => {
    seed = (seed * 16807) % 2147483647;
    return from + (seed / 2147483647) * (to - from);
  };
  const solids = Array.from({ length: 60 }, () =>
    createCollider(random(0, 200), random(0, 200), random(1, 30), random(1, 30), random(0.05, 0.6), random(0, 7), random(0, 6)),
  );
  let raised = 0;
  for (let i = 0; i < 3000; i += 1) {
    const x = random(-20, 220);
    const y = random(-20, 220);
    const elevation = random(0, 0.5);
    const underFeet = solids.filter((solid) => solid.top <= elevation + 0.24 && distanceToCollider(solid, x, y) <= 9 * 0.55);
    const expected = Math.max(0, ...underFeet.map(({ top }) => top));
    if (expected > 0) raised += 1;
    expect(sampleColliderSupportY(x, y, 9, solids, elevation)).toBe(expected);
  }
  expect(raised).toBeGreaterThan(300);
});
