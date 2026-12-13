import type { FurnitureKind, OfficeLayout, PlacedFurniture, Rect } from "@t3-office/protocol";

export const FURNITURE_FOOTPRINTS: Record<FurnitureKind, { readonly w: number; readonly h: number }> = {
  sofa: { w: 86, h: 36 },
  armchair: { w: 38, h: 36 },
  plant: { w: 28, h: 28 },
  bookshelf: { w: 48, h: 18 },
  coffee_table: { w: 50, h: 34 },
  espresso_bar: { w: 54, h: 28 },
  arcade: { w: 30, h: 32 },
  floor_lamp: { w: 20, h: 20 },
  whiteboard: { w: 52, h: 18 },
  beanbag: { w: 34, h: 34 },
};

export const SITTABLE_FURNITURE: ReadonlySet<FurnitureKind> = new Set([
  "sofa",
  "armchair",
  "beanbag",
]);

export function getSeatHeight(kind: FurnitureKind): number {
  if (kind === "beanbag") return 0.34;
  if (kind === "armchair") return 0.44;
  return 0.48;
}

export function buildOfficeColliders(
  layout: OfficeLayout,
  furniture: readonly PlacedFurniture[],
): Rect[] {
  const boxes: Rect[] = [];
  const wallT = 10;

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
    const quarterTurns = Math.round(item.rotation / (Math.PI / 2)) % 2;
    const rotated = Math.abs(quarterTurns) === 1;
    const w = rotated ? fp.h : fp.w;
    const h = rotated ? fp.w : fp.h;
    boxes.push({
      x: item.x - w / 2,
      y: item.y - h / 2,
      w,
      h,
    });
  }

  return boxes;
}

export function resolveCircleCollisions(
  x: number,
  y: number,
  radius: number,
  colliders: readonly Rect[],
): { x: number; y: number } {
  let px = x;
  let py = y;

  for (let pass = 0; pass < 3; pass += 1) {
    for (const box of colliders) {
      const closestX = Math.max(box.x, Math.min(px, box.x + box.w));
      const closestY = Math.max(box.y, Math.min(py, box.y + box.h));
      const dx = px - closestX;
      const dy = py - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq >= radius * radius) continue;

      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        px += (dx / dist) * overlap;
        py += (dy / dist) * overlap;
      } else {
        const leftPen = px - box.x;
        const rightPen = box.x + box.w - px;
        const topPen = py - box.y;
        const bottomPen = box.y + box.h - py;
        const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
        if (minPen === leftPen) px = box.x - radius;
        else if (minPen === rightPen) px = box.x + box.w + radius;
        else if (minPen === topPen) py = box.y - radius;
        else py = box.y + box.h + radius;
      }
    }
  }

  return { x: px, y: py };
}
