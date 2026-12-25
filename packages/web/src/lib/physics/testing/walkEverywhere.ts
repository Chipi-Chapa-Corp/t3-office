import { BODY_SLAB, type Collider, getSkateparkBounds, getWalkableRects, isPointWalkable, type OfficeLayout, type Rect } from "@t3-office/protocol";
import { ColliderField } from "../../colliderField.ts";
import { toLayoutX, toLayoutY, toWorldX, toWorldZ } from "../../office3dBuilder.ts";
import { EDGE_MARGIN, type MapPoint, PLAYER_COLLISION_RADIUS, movePlayer } from "../../playerMotion.ts";
import { sampleSkateparkSurface } from "../../skatepark3d.ts";
import { GROUND_FLOOR } from "../../world/floors.ts";
import { boundsOfWalk, CEILING_SLACK, STEP, rasterizeVisible, toWorldDistance, type VisibleWorld } from "./visibleWorld.ts";

const CELL = 0.1;
const TOUCH_GAP = 0.25;
const BODY_OVERLAP = 0.12;
const MAX_OFF_GROUND = 0.05;
const LEDGE_TOLERANCE = 0.15;
const FOOT_REACH = 0.16;
const HIGHEST_STEP = 0.44;
const PLAZA_EDGE = 40;

interface Finding {
  readonly x: number;
  readonly z: number;
  readonly what: string;
}

export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly floorY: number;
}

function summarize(findings: readonly Finding[]): string[] {
  const groups = new Map<string, { count: number; first: Finding }>();
  for (const finding of findings) {
    const key = `${finding.what} ${Math.round(finding.x / 4)}:${Math.round(finding.z / 4)}`;
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { count: 1, first: finding });
  }
  return [...groups.values()].map(
    ({ count, first }) => `${first.what} at ${first.x.toFixed(1)}, ${first.z.toFixed(1)} (${count} steps)`,
  );
}

function isInOneRect(from: MapPoint, to: MapPoint, layout: OfficeLayout): boolean {
  return getWalkableRects(layout).some(
    ({ x, y, w, h }) =>
      Math.min(from.x, to.x) >= x + EDGE_MARGIN && Math.max(from.x, to.x) <= x + w - EDGE_MARGIN && Math.min(from.y, to.y) >= y + EDGE_MARGIN && Math.max(from.y, to.y) <= y + h - EDGE_MARGIN,
  );
}

function findHindered(colliders: readonly Collider[], layout: OfficeLayout, bounds: Rect): (x: number, y: number) => boolean {
  const cols = Math.ceil(bounds.w / STEP);
  const rows = Math.ceil(bounds.h / STEP) + 1;
  const marks = new Uint8Array((cols + 1) * (rows + 1));
  const mark = (x: number, y: number, reachX: number, reachY: number): void => {
    const col1 = Math.min(cols, Math.ceil((x + reachX - bounds.x) / STEP) + 1);
    const row1 = Math.min(rows, Math.ceil((y + reachY - bounds.y) / STEP) + 1);
    for (let row = Math.max(0, Math.floor((y - reachY - bounds.y) / STEP) - 1); row <= row1; row += 1) {
      for (let col = Math.max(0, Math.floor((x - reachX - bounds.x) / STEP) - 1); col <= col1; col += 1) marks[row * (cols + 1) + col] = 1;
    }
  };
  const reach = PLAYER_COLLISION_RADIUS + STEP;
  for (const { x, y, reachX, reachY } of colliders) mark(x, y, reachX + reach, reachY + reach);
  const park = getSkateparkBounds(layout);
  mark(park.x + park.w / 2, park.y + park.h / 2, park.w / 2 + PLAZA_EDGE, park.h / 2 + PLAZA_EDGE);
  return (x, y) => {
    const [col, row] = [Math.round((x - bounds.x) / STEP), Math.round((y - bounds.y) / STEP)];
    return col < 0 || row < 0 || col > cols || row > rows || marks[row * (cols + 1) + col] === 1;
  };
}

export function walkEverywhere(world: VisibleWorld, layout: OfficeLayout) {
  const { grid, distance, names } = rasterizeVisible(world, layout, CELL);
  const hall = layout.hallwayRect;
  const start = { x: hall.x + hall.w / 2, y: hall.y + hall.h * 0.7, floor: GROUND_FLOOR };
  const radius = toWorldDistance(PLAYER_COLLISION_RADIUS);
  const keyOf = (x: number, y: number) => `${Math.round((x - start.x) / STEP)}:${Math.round((y - start.y) / STEP)}`;
  const gapAt = (x: number, y: number) => distance[grid.indexAt(toWorldX(x), toWorldZ(y))]!;
  const offsetsWithin = (reach: number): number[] => {
    const span = Math.ceil(reach / grid.cell);
    const offsets: number[] = [];
    for (let row = -span; row <= span; row += 1) {
      for (let col = -span; col <= span; col += 1) {
        if (Math.hypot(row, col) * grid.cell < reach) offsets.push(row * grid.cols + col);
      }
    }
    return offsets;
  };
  const depth = radius - BODY_OVERLAP;
  const besideCell = offsetsWithin(grid.cell * 1.5);
  const underFoot = offsetsWithin(FOOT_REACH);
  const inBody = offsetsWithin(depth + grid.cell);
  const isLedge = (cell: number) => besideCell.some((offset) => grid.floor[cell + offset]! > grid.top[cell]! - LEDGE_TOLERANCE);
  const measureOffGround = (at: number, floorY: number): number => {
    const sunk = grid.underfoot[at]! - grid.floor[at]!;
    if (sunk > MAX_OFF_GROUND) return -sunk;
    if (grid.underfoot[at]! >= floorY) return 0;
    return Math.max(0, floorY - underFoot.reduce((highest, offset) => Math.max(highest, grid.underfoot[at + offset]!), -Infinity));
  };
  const findOverlap = (at: number, x: number, z: number, floorY: number): string | null => {
    if (distance[at]! >= depth + grid.cell) return null;
    const inTheWay = inBody.find((offset) => {
      const cell = at + offset;
      if (Math.hypot(grid.x(cell) - x, grid.z(cell) - z) >= depth) return false;
      if (grid.bottom[cell]! > floorY + BODY_SLAB.to - CEILING_SLACK) return false;
      const rise = grid.top[cell]! - floorY;
      return rise > HIGHEST_STEP || (rise > BODY_SLAB.from && !isLedge(cell));
    });
    return inTheWay === undefined ? null : names[grid.owner[at + inTheWay]!]!;
  };

  const field = new ColliderField(world.colliders);
  const isHindered = findHindered(world.colliders, layout, boundsOfWalk(layout));
  const levels = new Map<string, { readonly x: number; readonly y: number; readonly level: number }>();
  const levelAt = (key: string, x: number, y: number): number => {
    const known = levels.get(key);
    if (known?.x === x && known.y === y) return known.level;
    const level = world.floorYAt(toWorldX(x), toWorldZ(y));
    levels.set(key, { x, y, level });
    return level;
  };

  const invisibleWalls: Finding[] = [];
  const walkedThrough: Finding[] = [];
  const offTheGround: Finding[] = [];
  const cliffs: Finding[] = [];
  let highest = -Infinity;
  const spots: Spot[] = [];
  const reached = new Set<string>();
  const queue = [start];
  reached.add(keyOf(start.x, start.y));
  for (const from of queue) {
    const at = grid.indexAt(toWorldX(from.x), toWorldZ(from.y));
    const isFree = !isHindered(from.x, from.y);
    const floorY = levelAt(keyOf(from.x, from.y), from.x, from.y);
    spots.push({ x: from.x, y: from.y, floorY });
    highest = Math.max(highest, floorY);
    const overlap = findOverlap(at, toWorldX(from.x), toWorldZ(from.y), floorY);
    const offGround = measureOffGround(at, floorY);
    if (Math.abs(offGround) > MAX_OFF_GROUND) {
      offTheGround.push({ x: toWorldX(from.x), z: toWorldZ(from.y), what: `feet ${offGround.toFixed(2)} m above ${names[grid.underfootOwner[at]!]}` });
    }
    if (overlap) walkedThrough.push({ x: toWorldX(from.x), z: toWorldZ(from.y), what: overlap });
    const colliders = field.around(from.x, from.y);
    const standing = { x: toWorldX(from.x), z: toWorldZ(from.y), floor: from.floor };
    const rise = world.floors.riseOf(standing, 0);
    const surface = isFree ? 0 : sampleSkateparkSurface(from.x, from.y, layout).surfaceY;
    for (const [dx, dy] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]] as const) {
      const target = { x: from.x + dx, y: from.y + dy };
      const isStraight = isFree && isInOneRect(from, target, layout);
      const moved = isStraight ? { ...target, hitWall: false } : movePlayer(from, target, colliders, layout, rise + surface);
      const landing = isStraight ? 0 : sampleSkateparkSurface(moved.x, moved.y, layout).surfaceY;
      const settled = landing < surface ? movePlayer(moved, moved, colliders, layout, rise + landing) : moved;
      const { x, z, floor } = world.floors.walk(standing, { x: toWorldX(settled.x), z: toWorldZ(settled.y) }, 0);
      const to = { x: toLayoutX(x), y: toLayoutY(z), floor };
      const key = keyOf(to.x, to.y);
      const isKnownGround = isStraight && floor === GROUND_FLOOR && reached.has(key);
      if (!isKnownGround && world.isUpstairs({ x, z, floor })) continue;
      const missedBy = Math.hypot(to.x - target.x, to.y - target.y);
      if (missedBy > 2) {
        if (isPointWalkable(target.x, target.y, layout, EDGE_MARGIN) && gapAt(target.x, target.y) > radius + TOUCH_GAP && !moved.hitWall && !settled.hitWall) {
          invisibleWalls.push({ x: toWorldX(target.x), z: toWorldZ(target.y), what: "nothing visible" });
        }
        continue;
      }
      const drop = Math.abs(levelAt(key, to.x, to.y) - landing - floorY + surface);
      if (drop > HIGHEST_STEP) cliffs.push({ x: toWorldX(to.x), z: toWorldZ(to.y), what: `a drop of ${drop.toFixed(2)} m` });
      if (reached.has(key)) continue;
      reached.add(key);
      queue.push(to);
    }
  }
  return { spots, highest, cliffs: summarize(cliffs), invisibleWalls: summarize(invisibleWalls), walkedThrough: summarize(walkedThrough), offTheGround: summarize(offTheGround) };
}
