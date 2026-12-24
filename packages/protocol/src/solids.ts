import { MODEL_SOLIDS, type SolidModel } from "./modelSolids.generated.ts";
import type { Point2D } from "./pathfinding.ts";
import {
  WORLD_SCALE,
  getVakhterBoothRect,
  type JanitorRoom,
  type OfficeLayout,
  type OfficeZone,
  type PlacedFurniture,
  type Rect,
} from "./office.ts";

export { MODEL_SOLIDS, type SolidModel };

export interface ObjectTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly rotY: number;
}

export interface PlacedObject<Model extends string = SolidModel> extends ObjectTransform {
  readonly model: Model;
}

export type SolidCatalog<Model extends string> = Readonly<Record<Model, readonly SolidShape[]>>;

export interface SolidShape {
  readonly x: number;
  readonly z: number;
  readonly halfW: number;
  readonly halfD: number;
  readonly round: number;
  readonly bottom: number;
  readonly top: number;
}

export interface Collider {
  readonly x: number;
  readonly y: number;
  readonly halfW: number;
  readonly halfH: number;
  readonly round: number;
  readonly cos: number;
  readonly sin: number;
  readonly reachX: number;
  readonly reachY: number;
  readonly bottom: number;
  readonly top: number;
}

export const UNDER_THE_STREET = -0.5;

export const BODY_SLAB = { from: 0.14, to: 1.9 } as const;

const WALL_THICKNESS = 6;
const WALL_TOP = 2.11;
const DOOR_SIDE_CLEARANCE = 0.4 / WORLD_SCALE;

export function createCollider(
  x: number,
  y: number,
  halfW: number,
  halfH: number,
  top: number,
  rotation = 0,
  round = 0,
): Collider {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return {
    x,
    y,
    halfW,
    halfH,
    round,
    cos,
    sin,
    reachX: Math.abs(halfW * cos) + Math.abs(halfH * sin) + round,
    reachY: Math.abs(halfW * sin) + Math.abs(halfH * cos) + round,
    bottom: UNDER_THE_STREET,
    top,
  };
}

export function raiseCollider(collider: Collider, by: number): Collider {
  return { ...collider, bottom: collider.bottom + by, top: collider.top + by };
}

export function placeSolids<Model extends string>(
  objects: readonly PlacedObject<Model>[],
  catalog: SolidCatalog<Model>,
): Collider[] {
  return objects.flatMap((object) => {
    const cos = Math.cos(object.rotY);
    const sin = Math.sin(object.rotY);
    const blocking = catalog[object.model].filter((shape) => shape.bottom * object.sy < BODY_SLAB.to);
    return blocking.map((shape) => {
      const localX = shape.x * object.sx;
      const localZ = shape.z * object.sz;
      return createCollider(
        (object.x + localX * cos + localZ * sin) / WORLD_SCALE,
        (object.z - localX * sin + localZ * cos) / WORLD_SCALE,
        (shape.halfW * object.sx) / WORLD_SCALE,
        (shape.halfD * object.sz) / WORLD_SCALE,
        shape.top * object.sy,
        object.rotY,
        (shape.round * Math.max(object.sx, object.sz)) / WORLD_SCALE,
      );
    });
  });
}

export function measureHalfWidth(shapes: readonly SolidShape[]): number {
  return Math.max(...shapes.map(({ x, halfW }) => Math.abs(x) + halfW));
}

export function distanceToCollider(collider: Collider, x: number, y: number): number {
  const dx = x - collider.x;
  const dy = y - collider.y;
  const outsideX = Math.abs(dx * collider.cos - dy * collider.sin) - collider.halfW;
  const outsideY = Math.abs(dx * collider.sin + dy * collider.cos) - collider.halfH;
  return (
    Math.hypot(Math.max(0, outsideX), Math.max(0, outsideY)) +
    Math.min(0, Math.max(outsideX, outsideY)) -
    collider.round
  );
}

export function furnitureObject(item: Pick<PlacedFurniture, "kind" | "x" | "y" | "rotation">): PlacedObject {
  return {
    model: `furniture/${item.kind}`,
    x: item.x * WORLD_SCALE,
    y: 0,
    z: item.y * WORLD_SCALE,
    sx: 1,
    sy: 1,
    sz: 1,
    rotY: item.rotation,
  };
}

export interface DeskFit {
  readonly deskScaleX: number;
  readonly deskScaleZ: number;
  readonly robotScale: number;
  readonly chairScale: number;
  readonly hasSideMonitors: boolean;
}

export interface DeskSeating {
  readonly fit: DeskFit;
  readonly seatToDesk: number;
  readonly chairBehindSeat: number;
  readonly rootY: number;
  readonly seatLift: number;
}

export interface WorkstationPlan {
  readonly desk: PlacedObject<"desk">;
  readonly chair: PlacedObject<"ergo-chair">;
  readonly rolledOutChair: PlacedObject<"ergo-chair">;
  readonly back: { readonly z: number; readonly width: number; readonly top: number };
  readonly seating: DeskSeating;
  readonly seat: { readonly x: number; readonly z: number };
}

export const CHAIR_ROLL_BACK = 0.36;
export const ROBOT_HIP_Y = 0.355;

const DESK_FRONT_EDGE = 0.662;
const ROBOT = { shoulderY: 0.615, chestDepth: 0.135, thighRadius: 0.072 } as const;
const CHAIR = { cushionTop: 0.455, armrestFront: 0.183 } as const;
const SHOULDER_HEIGHT = 0.99;
const CHEST_CLEARANCE = 0.085;
const ARMREST_CLEARANCE = 0.09;

function planDeskSeating(fit: DeskFit): DeskSeating {
  const { deskScaleZ, robotScale, chairScale } = fit;
  const rootY = SHOULDER_HEIGHT - ROBOT.shoulderY * robotScale;
  const cushionY = rootY + (ROBOT_HIP_Y - ROBOT.thighRadius) * robotScale;
  return {
    fit,
    seatToDesk: DESK_FRONT_EDGE * deskScaleZ + ROBOT.chestDepth * robotScale + CHEST_CLEARANCE,
    chairBehindSeat: CHAIR.armrestFront * chairScale + ARMREST_CLEARANCE * robotScale,
    rootY,
    seatLift: cushionY / chairScale - CHAIR.cushionTop,
  };
}

export function isRoomFacingSouth(room: { readonly rect: Rect; readonly doorRect: Rect }): boolean {
  return room.doorRect.y < room.rect.y + room.rect.h / 2;
}

export function planWorkstation(zone: Pick<OfficeZone, "kind" | "rect">, isFacingSouth: boolean): WorkstationPlan {
  const isMain = zone.kind === "main_desk";
  const dir = isFacingSouth ? -1 : 1;
  const width = zone.rect.w * WORLD_SCALE;
  const depth = zone.rect.h * WORLD_SCALE;
  const x = (zone.rect.x + zone.rect.w / 2) * WORLD_SCALE;
  const centerZ = (zone.rect.y + zone.rect.h / 2) * WORLD_SCALE;
  const deskZ = centerZ + dir * (-depth / 2 + (isMain ? 1.02 : 0.84));
  const chairScale = isMain ? 0.95 : 0.82;
  const seating = planDeskSeating({
    deskScaleX: (isMain ? Math.min(width - 1.4, 4.3) : Math.min(width - 1.3, 2.75)) / 3.8,
    deskScaleZ: isMain ? 0.96 : 0.8,
    robotScale: isMain ? 1.12 : 0.96,
    chairScale,
    hasSideMonitors: isMain,
  });
  const seatZ = deskZ + dir * seating.seatToDesk;
  const yaw = isFacingSouth ? 0 : Math.PI;
  const chair: PlacedObject<"ergo-chair"> = {
    model: "ergo-chair",
    x,
    y: 0,
    z: seatZ + dir * seating.chairBehindSeat,
    sx: chairScale,
    sy: (chairScale * (CHAIR.cushionTop + seating.seatLift)) / CHAIR.cushionTop,
    sz: chairScale,
    rotY: yaw,
  };
  return {
    desk: {
      model: "desk",
      x,
      y: 0,
      z: deskZ,
      sx: seating.fit.deskScaleX,
      sy: 1,
      sz: seating.fit.deskScaleZ,
      rotY: isFacingSouth ? Math.PI : 0,
    },
    chair,
    rolledOutChair: { ...chair, z: chair.z + dir * CHAIR_ROLL_BACK },
    back: {
      z: centerZ + dir * (-depth / 2 + 0.08),
      width: isMain ? Math.min(width - 0.5, 5.2) + 0.16 : Math.max(1.2, width - 0.7),
      top: isMain ? 1.72 : 1.18,
    },
    seating,
    seat: { x, z: seatZ + dir * CHAIR_ROLL_BACK },
  };
}

export function planWorkstations(layout: OfficeLayout): WorkstationPlan[] {
  const southRooms = new Set(layout.rooms.filter(isRoomFacingSouth).map((room) => room.id));
  return layout.zones
    .filter((zone) => zone.kind === "main_desk" || zone.kind === "cubicle")
    .map((zone) => planWorkstation(zone, zone.roomId !== null && southRooms.has(zone.roomId)));
}

export function buildDeskChairReach(layout: OfficeLayout): Collider[] {
  return placeSolids(
    planWorkstations(layout).flatMap(({ chair, rolledOutChair }) => [chair, rolledOutChair]),
    MODEL_SOLIDS,
  );
}

function subtractSegments(
  start: number,
  end: number,
  cutouts: ReadonlyArray<readonly [number, number]>,
): Array<readonly [number, number]> {
  let segments: Array<readonly [number, number]> = [[start, end]];
  for (const [from, to] of cutouts) {
    segments = segments.flatMap(([a, b]) => [
      [a, Math.min(b, from)] as const,
      [Math.max(a, to), b] as const,
    ]).filter(([a, b]) => b > a);
  }
  return segments;
}

function wallAlongX(x0: number, x1: number, y: number): Collider {
  return createCollider((x0 + x1) / 2, y, (x1 - x0) / 2, WALL_THICKNESS / 2, WALL_TOP);
}

function wallAlongY(x: number, y0: number, y1: number): Collider {
  return createCollider(x, (y0 + y1) / 2, WALL_THICKNESS / 2, (y1 - y0) / 2, WALL_TOP);
}

export interface EastGate {
  readonly doorTop: number;
  readonly doorBottom: number;
  readonly gateTop: number;
  readonly gateBottom: number;
}

export function getEastGate(layout: OfficeLayout): EastGate {
  const hall = layout.hallwayRect;
  const portal = layout.newRoomDoor.rect;
  const center = portal.y + portal.h / 2;
  const doorSpan = Math.min(2.2 / WORLD_SCALE, Math.max(0, hall.h - 1 / WORLD_SCALE));
  const doorTop = Math.max(hall.y + DOOR_SIDE_CLEARANCE, center - doorSpan / 2);
  const doorBottom = Math.min(hall.y + hall.h - DOOR_SIDE_CLEARANCE, center + doorSpan / 2);
  const bridgeDepth = Math.min(
    portal.h - 0.6 / WORLD_SCALE,
    Math.max(0, doorBottom - doorTop) + 0.36 / WORLD_SCALE,
  );
  const openHalf = Math.min(portal.h * 0.34, bridgeDepth / 2 + 0.04 / WORLD_SCALE);
  return { doorTop, doorBottom, gateTop: center - openHalf, gateBottom: center + openHalf };
}

function buildRoomWalls(layout: OfficeLayout): Collider[] {
  const hall = layout.hallwayRect;
  const shells = layout.janitorRoom ? [...layout.rooms, layout.janitorRoom] : layout.rooms;
  return shells.flatMap(({ rect, doorRect }) => {
    const isNorthOfHall = doorRect.y > rect.y + rect.h / 2;
    const top = isNorthOfHall ? rect.y : Math.min(rect.y, hall.y + hall.h);
    const bottom = isNorthOfHall ? Math.max(rect.y + rect.h, hall.y) : rect.y + rect.h;
    const right = rect.x + rect.w;
    const doorWallY = isNorthOfHall ? rect.y + rect.h : rect.y;
    return [
      wallAlongY(rect.x, top, bottom),
      wallAlongY(right, top, bottom),
      wallAlongX(rect.x - WALL_THICKNESS / 2, right + WALL_THICKNESS / 2, isNorthOfHall ? rect.y : rect.y + rect.h),
      ...subtractSegments(rect.x, right, [[doorRect.x, doorRect.x + doorRect.w]]).map(([a, b]) =>
        wallAlongX(a, b, doorWallY),
      ),
    ];
  });
}

function buildHallwayWalls(layout: OfficeLayout): Collider[] {
  const hall = layout.hallwayRect;
  const right = hall.x + hall.w;
  const bottom = hall.y + hall.h;
  const centerX = hall.x + hall.w / 2;
  const centerY = hall.y + hall.h / 2;
  const portal = layout.newRoomDoor.rect;
  const portalRight = portal.x + portal.w;
  const gate = getEastGate(layout);

  const westDoor = Math.min(2.2 / WORLD_SCALE, Math.max(0, hall.h - 1 / WORLD_SCALE));
  const southDoor = Math.min(2.8 / WORLD_SCALE, Math.max(0, hall.w - 1.2 / WORLD_SCALE));
  const spanOf = ({ rect }: { readonly rect: Rect }) => [rect.x, rect.x + rect.w] as const;
  const north = layout.rooms.filter((room) => !isRoomFacingSouth(room)).map(spanOf);
  const south = layout.rooms.filter(isRoomFacingSouth).map(spanOf);
  if (layout.janitorRoom) north.push(spanOf(layout.janitorRoom));
  const doorMargin = 0.15 / WORLD_SCALE;
  const isSouthDoorOpen =
    southDoor >= 1.2 / WORLD_SCALE &&
    !south.some(
      ([a, b]) => a < centerX + southDoor / 2 + doorMargin && b > centerX - southDoor / 2 - doorMargin,
    );
  if (isSouthDoorOpen) south.push([centerX - southDoor / 2, centerX + southDoor / 2]);

  return [
    ...subtractSegments(
      hall.y,
      bottom,
      westDoor >= 1 / WORLD_SCALE ? [[centerY - westDoor / 2, centerY + westDoor / 2]] : [],
    ).map(([a, b]) => wallAlongY(hall.x, a, b)),
    ...subtractSegments(hall.x, right, north).map(([a, b]) => wallAlongX(a, b, hall.y)),
    ...subtractSegments(hall.x, right, south).map(([a, b]) => wallAlongX(a, b, bottom)),
    ...subtractSegments(hall.y, bottom, [[gate.doorTop, gate.doorBottom]]).map(([a, b]) => wallAlongY(right, a, b)),
    ...subtractSegments(portal.y, portal.y + portal.h, [[gate.gateTop, gate.gateBottom]]).map(([a, b]) =>
      wallAlongY(portal.x, a, b),
    ),
    ...(portal.x > right
      ? [wallAlongX(right, portal.x, gate.gateTop), wallAlongX(right, portal.x, gate.gateBottom)]
      : []),
    wallAlongX(portal.x - WALL_THICKNESS / 2, portalRight + WALL_THICKNESS / 2, portal.y),
    wallAlongX(portal.x - WALL_THICKNESS / 2, portalRight + WALL_THICKNESS / 2, portal.y + portal.h),
    wallAlongY(portalRight, portal.y, portal.y + portal.h),
  ];
}

type JanitorProp = "janitor/bed" | "janitor/nightstand" | "janitor/supply_shelf" | "furniture/mop_bucket";

export function planJanitorBed({ bedRect: { x, y, w, h } }: JanitorRoom): { readonly beside: Point2D; readonly edge: Point2D; readonly rest: Point2D } {
  const hips = x + w * 0.39;
  return { beside: { x: Math.round(hips), y: Math.round(y + h + 22) }, edge: { x: hips, y: y + h - 6 }, rest: { x: hips, y: y + h * 0.7 } };
}

export function planJanitorRoom(layout: OfficeLayout): readonly PlacedObject<JanitorProp>[] {
  const room = layout.janitorRoom;
  if (!room) return [];
  const bedX = (room.bedRect.x + room.bedRect.w / 2) * WORLD_SCALE;
  const bedZ = (room.bedRect.y + room.bedRect.h / 2) * WORLD_SCALE;
  const bedW = room.bedRect.w * WORLD_SCALE;
  const bedD = room.bedRect.h * WORLD_SCALE;
  const place = (model: JanitorProp, x: number, z: number, rotY = 0, sx = 1, sz = 1): PlacedObject<JanitorProp> => ({
    model,
    x,
    y: 0,
    z,
    sx,
    sy: 1,
    sz,
    rotY,
  });
  return [
    place("janitor/bed", bedX, bedZ, 0, bedW / 3.76, bedD / 2.16),
    place("janitor/nightstand", bedX + bedW / 2 + 0.44, bedZ - bedD / 2 + 0.28),
    place(
      "janitor/supply_shelf",
      (room.rect.x + room.rect.w) * WORLD_SCALE - 0.55,
      (room.rect.y + room.rect.h * 0.36) * WORLD_SCALE,
    ),
    place("furniture/mop_bucket", room.mopSpot.x * WORLD_SCALE, room.mopSpot.y * WORLD_SCALE, Math.PI),
  ];
}

function planVakhterBooth(layout: OfficeLayout): PlacedObject {
  const rect = getVakhterBoothRect(layout.hallwayRect);
  return {
    model: "vakhter-booth",
    x: (rect.x + rect.w / 2) * WORLD_SCALE,
    y: 0,
    z: (rect.y + rect.h / 2) * WORLD_SCALE,
    sx: 1,
    sy: 1,
    sz: 1,
    rotY: 0,
  };
}

export function buildOfficeColliders(
  layout: OfficeLayout,
  furniture: readonly PlacedFurniture[],
): Collider[] {
  const workstations = planWorkstations(layout);
  return [
    ...buildRoomWalls(layout),
    ...buildHallwayWalls(layout),
    ...workstations.map(({ desk, back }) =>
      createCollider(
        desk.x / WORLD_SCALE,
        back.z / WORLD_SCALE,
        back.width / 2 / WORLD_SCALE,
        WALL_THICKNESS / 2,
        back.top,
      ),
    ),
    ...placeSolids([
      ...workstations.map(({ desk }) => desk),
      ...planJanitorRoom(layout),
      planVakhterBooth(layout),
      ...furniture.map(furnitureObject),
    ], MODEL_SOLIDS),
  ];
}
