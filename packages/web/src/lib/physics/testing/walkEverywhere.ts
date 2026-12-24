import { BODY_SLAB, distanceToCollider, getOfficeExteriorBounds, type OfficeLayout } from "@t3-office/protocol";
import { ColliderField } from "../../colliderField.ts";
import { toLayoutX, toLayoutY, toWorldX, toWorldZ } from "../../office3dBuilder.ts";
import { PLAYER_COLLISION_RADIUS, movePlayer } from "../../playerMotion.ts";
import { sampleSkateparkSurface } from "../../skatepark3d.ts";
import { GROUND_FLOOR } from "../../world/floors.ts";
import { CEILING_SLACK, rasterizeVisible, toWorldDistance, type VisibleWorld } from "./visibleWorld.ts";

const STEP = 10;
const CELL = 0.1;
const TOUCH_GAP = 0.25;
const BODY_OVERLAP = 0.12;
const MAX_OFF_GROUND = 0.05;
const LEDGE_TOLERANCE = 0.15;
const FOOT_REACH = 0.16;
const HIGHEST_STEP = 0.44;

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

export function walkEverywhere(world: VisibleWorld, layout: OfficeLayout) {
  const { grid, distance, names } = rasterizeVisible(world, layout, CELL);
  const bounds = getOfficeExteriorBounds(layout);
  const hall = layout.hallwayRect;
  const radius = toWorldDistance(PLAYER_COLLISION_RADIUS);
  const keyOf = (x: number, y: number) => `${Math.round((x - bounds.x) / STEP)}:${Math.round((y - bounds.y) / STEP)}`;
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

  const invisibleWalls: Finding[] = [];
  const walkedThrough: Finding[] = [];
  const offTheGround: Finding[] = [];
  const cliffs: Finding[] = [];
  let highest = -Infinity;
  const spots: Spot[] = [];
  const reached = new Set<string>();
  const start = { x: hall.x + hall.w / 2, y: hall.y + hall.h * 0.7, floor: GROUND_FLOOR };
  const queue = [start];
  reached.add(keyOf(start.x, start.y));
  for (const from of queue) {
    const at = grid.indexAt(toWorldX(from.x), toWorldZ(from.y));
    const floorY = world.floorYAt(toWorldX(from.x), toWorldZ(from.y));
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
    const surface = sampleSkateparkSurface(from.x, from.y, layout).surfaceY;
    for (const [dx, dy] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]] as const) {
      const target = { x: from.x + dx, y: from.y + dy };
      const moved = movePlayer(from, target, colliders, layout, rise + surface);
      const landing = sampleSkateparkSurface(moved.x, moved.y, layout).surfaceY;
      const settled = landing < surface ? movePlayer(moved, moved, colliders, layout, rise + landing) : moved;
      const { x, z, floor } = world.floors.walk(standing, { x: toWorldX(settled.x), z: toWorldZ(settled.y) }, 0);
      const to = { x: toLayoutX(x), y: toLayoutY(z), floor };
      if (dx > 0 && standing.x > 57.3 && standing.x < 58.9 && standing.z > 82 && standing.z < 83.5) {
        console.log("STEP", JSON.stringify({ standing, target: [toWorldX(target.x), toWorldZ(target.y)], moved: [toWorldX(moved.x), toWorldZ(moved.y), moved.hitWall], settled: [toWorldX(settled.x), toWorldZ(settled.y)], to: [x, z, floor], rise, surface, upstairs: world.isUpstairs({ x, z, floor }), known: reached.has(keyOf(to.x, to.y)), touching: colliders.filter((one) => distanceToCollider(one, target.x, target.y) < PLAYER_COLLISION_RADIUS) }));
      }
      if (world.isUpstairs({ x, z, floor })) continue;
      const missedBy = Math.hypot(to.x - target.x, to.y - target.y);
      if (missedBy > 2) {
        if (gapAt(target.x, target.y) > radius + TOUCH_GAP && !moved.hitWall && !settled.hitWall) {
          invisibleWalls.push({ x: toWorldX(target.x), z: toWorldZ(target.y), what: "nothing visible" });
        }
        continue;
      }
      const drop = Math.abs(world.floorYAt(toWorldX(to.x), toWorldZ(to.y)) - landing - floorY + surface);
      if (drop > HIGHEST_STEP) cliffs.push({ x: toWorldX(to.x), z: toWorldZ(to.y), what: `a drop of ${drop.toFixed(2)} m` });
      const key = keyOf(to.x, to.y);
      if (reached.has(key)) continue;
      reached.add(key);
      queue.push(to);
    }
  }
  return { spots, highest, cliffs: summarize(cliffs), invisibleWalls: summarize(invisibleWalls), walkedThrough: summarize(walkedThrough), offTheGround: summarize(offTheGround) };
}
