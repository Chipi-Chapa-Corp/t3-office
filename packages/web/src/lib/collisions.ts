import {
  BODY_SLAB,
  distanceToCollider,
  isElsewhere,
  getEastGate,
  getOfficeExteriorBounds,
  type Collider,
  type FurnitureKind,
  type OfficeLayout,
  type PlacedFurniture,
  type Rect,
} from "@t3-office/protocol";

export const STEP_UP_HEIGHT = 0.14;

export const SITTABLE_FURNITURE: ReadonlySet<FurnitureKind> = new Set([
  "sofa",
  "armchair",
  "beanbag",
  "lounge_bench",
  "meeting_table",
]);

export function getSeatHeight(kind: FurnitureKind): number {
  if (kind === "beanbag") return 0.44;
  if (kind === "armchair") return 0.46;
  if (kind === "lounge_bench") return 0.46;
  if (kind === "sofa") return 0.49;
  return 0.48;
}

export interface SeatSlotPlacement {
  readonly slot: number;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly seatY: number;
}

export function getSeatSlots(item: PlacedFurniture): SeatSlotPlacement[] {
  const seatY = getSeatHeight(item.kind);
  const cos = Math.cos(item.rotation);
  const sin = Math.sin(item.rotation);
  const toWorldOffset = (localX: number, localY: number) => ({
    x: item.x + localX * cos + localY * sin,
    y: item.y - localX * sin + localY * cos,
  });

  if (item.kind === "sofa") {
    return [-20, 0, 20].map((lx, slot) => {
      const p = toWorldOffset(lx, 3.4);
      return { slot, x: p.x, y: p.y, rotation: item.rotation, seatY };
    });
  }
  if (item.kind === "lounge_bench") {
    return [-12.4, 12.4].map((lx, slot) => {
      const p = toWorldOffset(lx, 0);
      return { slot, x: p.x, y: p.y, rotation: item.rotation, seatY };
    });
  }
  if (item.kind === "meeting_table") {
    const blenderAngles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
    const radius = 19;
    return blenderAngles.map((ang, slot) => {
      const lx = Math.cos(ang) * radius;
      const ly = -Math.sin(ang) * radius;
      const p = toWorldOffset(lx, ly);
      const faceCenterYaw = Math.atan2(item.x - p.x, item.y - p.y);
      return { slot, x: p.x, y: p.y, rotation: faceCenterYaw, seatY };
    });
  }
  if (item.kind === "armchair") {
    const p = toWorldOffset(0, 3.0);
    return [{ slot: 0, x: p.x, y: p.y, rotation: item.rotation, seatY }];
  }
  if (item.kind === "beanbag") {
    return [{ slot: 0, x: item.x, y: item.y, rotation: item.rotation, seatY }];
  }
  return [];
}

export function pickAvailableSeatSlot(
  item: PlacedFurniture,
  clickLayoutX: number,
  clickLayoutY: number,
  occupiedSlots: ReadonlySet<number>,
): SeatSlotPlacement | null {
  const slots = getSeatSlots(item);
  if (slots.length === 0) return null;
  const free = slots.filter((s) => !occupiedSlots.has(s.slot));
  if (free.length === 0) return null;
  const candidates = free;
  let best = candidates[0]!;
  let bestDist = Infinity;
  for (const s of candidates) {
    const d = Math.hypot(s.x - clickLayoutX, s.y - clickLayoutY);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

export function furnitureForLayout(layout: OfficeLayout, furniture: readonly PlacedFurniture[]) {
  const rooms = new Set(layout.rooms.map((room) => room.id));
  return furniture.filter(({ anchor }) => anchor?.area !== "room" || rooms.has(anchor.roomId));
}

export function sampleColliderSupportY(
  x: number,
  y: number,
  radius: number,
  colliders: readonly Collider[],
  currentElevY: number,
  floorY = 0,
): number {
  const footPad = radius * 0.55;
  let best = floorY;
  for (const collider of colliders) {
    if (collider.top <= best || collider.top > currentElevY + 0.24) continue;
    if (Math.abs(x - collider.x) > collider.reachX + footPad || Math.abs(y - collider.y) > collider.reachY + footPad) continue;
    if (distanceToCollider(collider, x, y) <= footPad) best = collider.top;
  }
  return best;
}

export function resolveCircleCollisions(
  x: number,
  y: number,
  radius: number,
  colliders: readonly Collider[],
  currentElevY = 0,
): { x: number; y: number } {
  let px = x;
  let py = y;
  for (let pass = 0; pass < 3; pass += 1) {
    let anyHit = false;
    for (const collider of colliders) {
      const dx = px - collider.x;
      const dy = py - collider.y;
      if (Math.abs(dx) >= collider.reachX + radius || Math.abs(dy) >= collider.reachY + radius) continue;
      if (currentElevY >= collider.top - STEP_UP_HEIGHT || currentElevY + BODY_SLAB.to <= collider.bottom) continue;
      const { cos, sin, halfW, halfH } = collider;
      const localX = dx * cos - dy * sin;
      const localY = dx * sin + dy * cos;
      const awayX = localX - Math.max(-halfW, Math.min(halfW, localX));
      const awayY = localY - Math.max(-halfH, Math.min(halfH, localY));
      const reach = radius + collider.round;
      const distance = Math.hypot(awayX, awayY);
      if (distance >= reach) continue;
      anyHit = true;

      let pushX = 0;
      let pushY = 0;
      if (distance > 0.01) {
        pushX = (awayX / distance) * (reach - distance);
        pushY = (awayY / distance) * (reach - distance);
      } else if (halfW - Math.abs(localX) < halfH - Math.abs(localY)) {
        pushX = (localX < 0 ? -1 : 1) * (halfW + reach) - localX;
      } else {
        pushY = (localY < 0 ? -1 : 1) * (halfH + reach) - localY;
      }
      px += pushX * cos + pushY * sin;
      py += -pushX * sin + pushY * cos;
    }
    if (!anyHit) break;
  }
  return { x: px, y: py };
}

const buildingRectsCache = new WeakMap<OfficeLayout, Map<number, Rect[]>>();
const walkableRectsCache = new WeakMap<OfficeLayout, Map<number, Rect[]>>();

export function getBuildingRects(layout: OfficeLayout, pad = 12): Rect[] {
  let byPad = buildingRectsCache.get(layout);
  if (byPad) {
    const cached = byPad.get(pad);
    if (cached) return cached;
  } else {
    byPad = new Map<number, Rect[]>();
    buildingRectsCache.set(layout, byPad);
  }

  const rects: Rect[] = [];
  const h = layout.hallwayRect;
  const d = layout.newRoomDoor.rect;

  rects.push({
    x: h.x + pad,
    y: h.y + pad,
    w: Math.max(16, h.w - pad * 2),
    h: Math.max(16, h.h - pad * 2),
  });

  const gate = getEastGate(layout);
  const gateTop = Math.max(gate.doorTop, gate.gateTop);
  const gateBot = Math.min(gate.doorBottom, gate.gateBottom);

  const bridgeX = h.x + h.w - pad;
  const bridgeEndX = d.x + pad;
  if (bridgeEndX > bridgeX && gateBot - gateTop > 12) {
    rects.push({
      x: bridgeX,
      y: gateTop + 4,
      w: bridgeEndX - bridgeX,
      h: Math.max(12, gateBot - gateTop - 8),
    });
  }
  rects.push({
    x: d.x + pad,
    y: d.y + pad,
    w: Math.max(16, d.w - pad * 2),
    h: Math.max(16, d.h - pad * 2),
  });

  const buildingRooms: Array<{ rect: Rect; doorRect: Rect }> = [...layout.rooms];
  if (layout.janitorRoom) {
    buildingRooms.push({ rect: layout.janitorRoom.rect, doorRect: layout.janitorRoom.doorRect });
  }
  for (const room of buildingRooms) {
    const r = room.rect;
    rects.push({
      x: r.x + pad,
      y: r.y + pad,
      w: Math.max(16, r.w - pad * 2),
      h: Math.max(16, r.h - pad * 2),
    });

    const dr = room.doorRect;
    const doorOnBottom = dr.y > r.y + r.h / 2;
    const apronTop = doorOnBottom ? r.y + r.h + 4 : h.y + h.h - pad - 2;
    const apronBottom = doorOnBottom ? h.y + pad + 2 : r.y - 4;
    if (apronBottom > apronTop) {
      rects.push({
        x: Math.max(h.x + pad, r.x + pad),
        y: apronTop,
        w: Math.max(16, Math.min(h.x + h.w - pad, r.x + r.w - pad) - Math.max(h.x + pad, r.x + pad)),
        h: apronBottom - apronTop,
      });
    }

    const bridgeLeft = dr.x + 10;
    const bridgeW = Math.max(20, dr.w - 20);
    const bridgeTop = doorOnBottom ? r.y + r.h - pad - 6 : h.y + h.h - pad - 6;
    const bridgeBottom = doorOnBottom ? h.y + pad + 6 : r.y + pad + 6;
    if (bridgeBottom > bridgeTop) {
      rects.push({
        x: bridgeLeft,
        y: bridgeTop,
        w: bridgeW,
        h: bridgeBottom - bridgeTop,
      });
    }
  }

  byPad.set(pad, rects);
  return rects;
}

export function isPointInsideBuilding(
  x: number,
  y: number,
  layout: OfficeLayout,
  pad = 0,
): boolean {
  const rects = getBuildingRects(layout, pad);
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i]!;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      return true;
    }
  }
  return false;
}

export function getWalkableRects(layout: OfficeLayout, pad = 12): Rect[] {
  let byPad = walkableRectsCache.get(layout);
  if (byPad) {
    const cached = byPad.get(pad);
    if (cached) return cached;
  } else {
    byPad = new Map<number, Rect[]>();
    walkableRectsCache.set(layout, byPad);
  }

  const ext = getOfficeExteriorBounds(layout);
  const rects: Rect[] = [
    {
      x: ext.x + pad,
      y: ext.y + pad,
      w: Math.max(16, ext.w - pad * 2),
      h: Math.max(16, ext.h - pad * 2),
    },
  ];

  byPad.set(pad, rects);
  return rects;
}

export function isPointWalkable(
  x: number,
  y: number,
  layout: OfficeLayout,
  pad = 12,
): boolean {
  const rects = getWalkableRects(layout, pad);
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i]!;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      return true;
    }
  }
  return false;
}

export function clampToWalkableOffice(
  x: number,
  y: number,
  layout: OfficeLayout,
  pad = 8,
): { x: number; y: number } {
  if (isElsewhere(x)) return { x, y };
  const rects = getWalkableRects(layout, pad);
  let bestX = x;
  let bestY = y;
  let bestDistSq = Infinity;

  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i]!;
    const cx = x < r.x ? r.x : x > r.x + r.w ? r.x + r.w : x;
    const cy = y < r.y ? r.y : y > r.y + r.h ? r.y + r.h : y;
    const dx = x - cx;
    const dy = y - cy;
    const dSq = dx * dx + dy * dy;
    if (dSq === 0) {
      return { x, y };
    }
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = cx;
      bestY = cy;
    }
  }

  return { x: bestX, y: bestY };
}

export function moveCircleThroughOffice(
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
  radius: number,
  colliders: readonly Collider[],
  layout: OfficeLayout,
  currentElevY = 0,
): { x: number; y: number } {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (radius / 2)));
  const stepX = (to.x - from.x) / steps;
  const stepY = (to.y - from.y) / steps;
  let pos = { x: from.x, y: from.y };
  for (let i = 0; i < steps; i += 1) {
    const inside = clampToWalkableOffice(pos.x + stepX, pos.y + stepY, layout, 8);
    pos = resolveCircleCollisions(inside.x, inside.y, radius, colliders, currentElevY);
  }
  return pos;
}
