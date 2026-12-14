import {
  FURNITURE_FOOTPRINTS,
  getVakhterBoothRect,
  type FurnitureKind,
  type OfficeLayout,
  type PlacedFurniture,
  type Rect,
} from "@t3-office/protocol";

export { FURNITURE_FOOTPRINTS };

export interface ColliderBox extends Rect {
  readonly rotation?: number;
  readonly cos?: number;
  readonly sin?: number;
  readonly cx?: number;
  readonly cy?: number;
  readonly halfW?: number;
  readonly halfH?: number;
  readonly boundMinX?: number;
  readonly boundMaxX?: number;
  readonly boundMinY?: number;
  readonly boundMaxY?: number;
}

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

export function buildOfficeColliders(
  layout: OfficeLayout,
  furniture: readonly PlacedFurniture[],
): ColliderBox[] {
  const boxes: ColliderBox[] = [];
  const wallT = 6;

  for (const room of layout.rooms) {
    const r = room.rect;
    const d = room.doorRect;
    const doorOnBottom = d.y > r.y + r.h / 2;

    boxes.push({ x: r.x - wallT / 2, y: r.y, w: wallT, h: r.h });
    boxes.push({ x: r.x + r.w - wallT / 2, y: r.y, w: wallT, h: r.h });

    const doorPad = 8;
    const doorLeft = d.x - doorPad;
    const doorRight = d.x + d.w + doorPad;

    if (doorOnBottom) {
      boxes.push({ x: r.x, y: r.y - wallT / 2, w: r.w, h: wallT });
      if (doorLeft > r.x + 4) {
        boxes.push({ x: r.x, y: r.y + r.h - wallT / 2, w: doorLeft - r.x, h: wallT });
      }
      if (r.x + r.w > doorRight + 4) {
        boxes.push({
          x: doorRight,
          y: r.y + r.h - wallT / 2,
          w: r.x + r.w - doorRight,
          h: wallT,
        });
      }
    } else {
      boxes.push({ x: r.x, y: r.y + r.h - wallT / 2, w: r.w, h: wallT });
      if (doorLeft > r.x + 4) {
        boxes.push({ x: r.x, y: r.y - wallT / 2, w: doorLeft - r.x, h: wallT });
      }
      if (r.x + r.w > doorRight + 4) {
        boxes.push({
          x: doorRight,
          y: r.y - wallT / 2,
          w: r.x + r.w - doorRight,
          h: wallT,
        });
      }
    }
  }

  const h = layout.hallwayRect;
  const d = layout.newRoomDoor.rect;
  const worldScale = 0.054;
  const portalCenterY = d.y + d.h / 2;
  const eastDoorSpan = Math.min(2.2 / worldScale, Math.max(0, h.h - 1.0 / worldScale));
  const eastDoorTop = Math.max(h.y + 0.4 / worldScale, portalCenterY - eastDoorSpan / 2);
  const eastDoorBottom = Math.min(h.y + h.h - 0.4 / worldScale, portalCenterY + eastDoorSpan / 2);
  const actualEastSpan = Math.max(0, eastDoorBottom - eastDoorTop);
  const bridgeD = Math.min(d.h - 0.6 / worldScale, actualEastSpan + 0.36 / worldScale);
  const openHalf = Math.min(d.h * 0.34, bridgeD / 2 + 0.04 / worldScale);
  const gateTop = portalCenterY - openHalf;
  const gateBot = portalCenterY + openHalf;

  if (eastDoorTop > h.y + 2) {
    boxes.push({ x: h.x + h.w - wallT / 2, y: h.y, w: wallT, h: eastDoorTop - h.y });
  }
  if (h.y + h.h > eastDoorBottom + 2) {
    boxes.push({
      x: h.x + h.w - wallT / 2,
      y: eastDoorBottom,
      w: wallT,
      h: h.y + h.h - eastDoorBottom,
    });
  }
  if (gateTop > d.y + 2) {
    boxes.push({ x: d.x - wallT / 2, y: d.y, w: wallT, h: gateTop - d.y });
  }
  if (d.y + d.h > gateBot + 2) {
    boxes.push({ x: d.x - wallT / 2, y: gateBot, w: wallT, h: d.y + d.h - gateBot });
  }
  if (d.x > h.x + h.w + 2) {
    const railW = d.x - (h.x + h.w);
    boxes.push({ x: h.x + h.w, y: gateTop - wallT / 2, w: railW, h: wallT });
    boxes.push({ x: h.x + h.w, y: gateBot - wallT / 2, w: railW, h: wallT });
  }
  boxes.push({ x: d.x, y: d.y - wallT / 2, w: d.w, h: wallT });
  boxes.push({ x: d.x, y: d.y + d.h - wallT / 2, w: d.w, h: wallT });
  boxes.push({ x: d.x + d.w - wallT / 2, y: d.y, w: wallT, h: d.h });

  const vakhterBooth = getVakhterBoothRect(h);
  boxes.push({
    x: vakhterBooth.x - 2,
    y: vakhterBooth.y - 2,
    w: vakhterBooth.w + 4,
    h: vakhterBooth.h + 6,
  });

  const roomFacingSouth = new Set<string>();
  for (const room of layout.rooms) {
    if (room.doorRect.y < room.rect.y + room.rect.h / 2) {
      roomFacingSouth.add(room.id);
    }
  }

  for (const zone of layout.zones) {
    const facingSouth = Boolean(zone.roomId && roomFacingSouth.has(zone.roomId));
    if (zone.kind === "main_desk") {
      const deskW = Math.min(zone.rect.w - 36, 118);
      const deskH = 34;
      const deskY = facingSouth ? zone.rect.y + zone.rect.h - 10 - deskH : zone.rect.y + 10;
      const seatY = facingSouth ? zone.rect.y + zone.rect.h - 46 - 20 : zone.rect.y + 46;
      const slatY = facingSouth ? zone.rect.y + zone.rect.h - 6 : zone.rect.y;
      boxes.push({
        x: zone.rect.x + (zone.rect.w - deskW) / 2,
        y: deskY,
        w: deskW,
        h: deskH,
      });
      boxes.push({
        x: zone.rect.x + zone.rect.w / 2 - 12,
        y: seatY,
        w: 24,
        h: 20,
      });
      const slatW = Math.min(zone.rect.w - 12, 155);
      boxes.push({
        x: zone.rect.x + (zone.rect.w - slatW) / 2,
        y: slatY,
        w: slatW,
        h: 6,
      });
    } else if (zone.kind === "cubicle") {
      const deskW = Math.min(zone.rect.w - 36, 72);
      const deskH = 26;
      const deskY = facingSouth ? zone.rect.y + zone.rect.h - 8 - deskH : zone.rect.y + 8;
      const seatY = facingSouth ? zone.rect.y + zone.rect.h - 36 - 16 : zone.rect.y + 36;
      const backY = facingSouth ? zone.rect.y + zone.rect.h - 6 : zone.rect.y;
      boxes.push({
        x: zone.rect.x + (zone.rect.w - deskW) / 2,
        y: deskY,
        w: deskW,
        h: deskH,
      });
      boxes.push({
        x: zone.rect.x + zone.rect.w / 2 - 9,
        y: seatY,
        w: 18,
        h: 16,
      });
      boxes.push({
        x: zone.rect.x + 14,
        y: backY,
        w: Math.max(20, zone.rect.w - 28),
        h: 6,
      });
    }
  }

  for (const item of furniture) {
    const fp = FURNITURE_FOOTPRINTS[item.kind];
    const halfW = fp.w / 2;
    const halfH = fp.h / 2;
    const rot = item.rotation;
    if (rot !== 0) {
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const extX = Math.abs(halfW * cos) + Math.abs(halfH * sin);
      const extY = Math.abs(halfW * sin) + Math.abs(halfH * cos);
      boxes.push({
        x: item.x - halfW,
        y: item.y - halfH,
        w: fp.w,
        h: fp.h,
        rotation: rot,
        cos,
        sin,
        cx: item.x,
        cy: item.y,
        halfW,
        halfH,
        boundMinX: item.x - extX,
        boundMaxX: item.x + extX,
        boundMinY: item.y - extY,
        boundMaxY: item.y + extY,
      });
    } else {
      boxes.push({
        x: item.x - halfW,
        y: item.y - halfH,
        w: fp.w,
        h: fp.h,
      });
    }
  }

  return boxes;
}

export function resolveCircleCollisions(
  x: number,
  y: number,
  radius: number,
  colliders: readonly ColliderBox[],
): { x: number; y: number } {
  let px = x;
  let py = y;
  const radiusSq = radius * radius;
  const count = colliders.length;

  for (let pass = 0; pass < 3; pass += 1) {
    let anyHit = false;
    for (let i = 0; i < count; i += 1) {
      const box = colliders[i]!;
      const rotation = box.rotation ?? 0;
      if (rotation !== 0) {
        if (
          box.boundMinX !== undefined &&
          (px + radius < box.boundMinX ||
            px - radius > box.boundMaxX! ||
            py + radius < box.boundMinY! ||
            py - radius > box.boundMaxY!)
        ) {
          continue;
        }
        const halfW = box.halfW ?? box.w / 2;
        const halfH = box.halfH ?? box.h / 2;
        const cx = box.cx ?? box.x + halfW;
        const cy = box.cy ?? box.y + halfH;
        const cos = box.cos ?? Math.cos(rotation);
        const sin = box.sin ?? Math.sin(rotation);
        const wx = px - cx;
        const wy = py - cy;
        const lx = wx * cos - wy * sin;
        const ly = wx * sin + wy * cos;
        const clampedX = lx < -halfW ? -halfW : lx > halfW ? halfW : lx;
        const clampedY = ly < -halfH ? -halfH : ly > halfH ? halfH : ly;
        const dlx = lx - clampedX;
        const dly = ly - clampedY;
        const distSq = dlx * dlx + dly * dly;

        if (distSq >= radiusSq) continue;
        anyHit = true;

        let pushLX = 0;
        let pushLY = 0;
        if (distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          pushLX = (dlx / dist) * overlap;
          pushLY = (dly / dist) * overlap;
        } else {
          const leftPen = lx + halfW;
          const rightPen = halfW - lx;
          const topPen = ly + halfH;
          const bottomPen = halfH - ly;
          const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
          if (minPen === leftPen) pushLX = -halfW - radius - lx;
          else if (minPen === rightPen) pushLX = halfW + radius - lx;
          else if (minPen === topPen) pushLY = -halfH - radius - ly;
          else pushLY = halfH + radius - ly;
        }

        px += pushLX * cos + pushLY * sin;
        py += -pushLX * sin + pushLY * cos;
        continue;
      }

      const maxX = box.x + box.w;
      const maxY = box.y + box.h;
      if (px + radius < box.x || px - radius > maxX || py + radius < box.y || py - radius > maxY) {
        continue;
      }

      const closestX = px < box.x ? box.x : px > maxX ? maxX : px;
      const closestY = py < box.y ? box.y : py > maxY ? maxY : py;
      const dx = px - closestX;
      const dy = py - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq >= radiusSq) continue;
      anyHit = true;

      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        px += (dx / dist) * overlap;
        py += (dy / dist) * overlap;
      } else {
        const leftPen = px - box.x;
        const rightPen = maxX - px;
        const topPen = py - box.y;
        const bottomPen = maxY - py;
        const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
        if (minPen === leftPen) px = box.x - radius;
        else if (minPen === rightPen) px = maxX + radius;
        else if (minPen === topPen) py = box.y - radius;
        else py = maxY + radius;
      }
    }
    if (!anyHit) break;
  }

  return { x: px, y: py };
}

const walkableRectsCache = new WeakMap<OfficeLayout, Map<number, Rect[]>>();

export function getWalkableRects(layout: OfficeLayout, pad = 12): Rect[] {
  let byPad = walkableRectsCache.get(layout);
  if (byPad) {
    const cached = byPad.get(pad);
    if (cached) return cached;
  } else {
    byPad = new Map<number, Rect[]>();
    walkableRectsCache.set(layout, byPad);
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

  const worldScale = 0.054;
  const portalCenterY = d.y + d.h / 2;
  const eastDoorSpan = Math.min(2.2 / worldScale, Math.max(0, h.h - 1.0 / worldScale));
  const eastDoorTop = Math.max(h.y + 0.4 / worldScale, portalCenterY - eastDoorSpan / 2);
  const eastDoorBottom = Math.min(h.y + h.h - 0.4 / worldScale, portalCenterY + eastDoorSpan / 2);
  const actualEastSpan = Math.max(0, eastDoorBottom - eastDoorTop);
  const bridgeD = Math.min(d.h - 0.6 / worldScale, actualEastSpan + 0.36 / worldScale);
  const openHalf = Math.min(d.h * 0.34, bridgeD / 2 + 0.04 / worldScale);
  const gateTop = Math.max(eastDoorTop, portalCenterY - openHalf);
  const gateBot = Math.min(eastDoorBottom, portalCenterY + openHalf);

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

  for (const room of layout.rooms) {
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

const THIN_NON_COVER_FURNITURE: ReadonlySet<FurnitureKind> = new Set([
  "floor_lamp",
  "table_lamp",
  "neon_sign",
]);

export function buildStealthOccluders(
  layout: OfficeLayout,
  furniture: readonly PlacedFurniture[],
): ColliderBox[] {
  const coverFurniture = furniture.filter((f) => !THIN_NON_COVER_FURNITURE.has(f.kind));
  return buildOfficeColliders(layout, coverFurniture);
}

export function segmentIntersectsCollider(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  box: ColliderBox,
): boolean {
  let x0 = ax;
  let y0 = ay;
  let x1 = bx;
  let y1 = by;
  let minX = box.x;
  let maxX = box.x + box.w;
  let minY = box.y;
  let maxY = box.y + box.h;

  if (
    box.cos !== undefined &&
    box.sin !== undefined &&
    box.cx !== undefined &&
    box.cy !== undefined &&
    box.halfW !== undefined &&
    box.halfH !== undefined
  ) {
    if (
      box.boundMinX !== undefined &&
      box.boundMaxX !== undefined &&
      box.boundMinY !== undefined &&
      box.boundMaxY !== undefined
    ) {
      if (
        Math.max(ax, bx) < box.boundMinX ||
        Math.min(ax, bx) > box.boundMaxX ||
        Math.max(ay, by) < box.boundMinY ||
        Math.min(ay, by) > box.boundMaxY
      ) {
        return false;
      }
    }
    const dax = ax - box.cx;
    const day = ay - box.cy;
    const dbx = bx - box.cx;
    const dby = by - box.cy;
    x0 = dax * box.cos - day * box.sin;
    y0 = dax * box.sin + day * box.cos;
    x1 = dbx * box.cos - dby * box.sin;
    y1 = dbx * box.sin + dby * box.cos;
    minX = -box.halfW;
    maxX = box.halfW;
    minY = -box.halfH;
    maxY = box.halfH;
  }

  const dx = x1 - x0;
  const dy = y1 - y0;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (x0 < minX || x0 > maxX) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - x0) * inv;
    let t2 = (maxX - x0) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dy) < 1e-8) {
    if (y0 < minY || y0 > maxY) return false;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - y0) * inv;
    let t2 = (maxY - y0) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return tMax >= 0 && tMin <= 1;
}

export function hasLineOfSight(
  observerX: number,
  observerY: number,
  targetX: number,
  targetY: number,
  occluders: readonly ColliderBox[],
): boolean {
  for (let i = 0; i < occluders.length; i += 1) {
    if (segmentIntersectsCollider(observerX, observerY, targetX, targetY, occluders[i]!)) {
      return false;
    }
  }
  return true;
}
