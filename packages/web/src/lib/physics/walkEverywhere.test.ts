import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  BODY_SLAB,
  getOfficeExteriorBounds,
  type Collider,
  type FurnitureKind,
  type OfficeLayout,
  type PlacedFurniture,
} from "@t3-office/protocol";
import { FURNITURE_CATALOG } from "../furniture3d.ts";
import { loadModel } from "../modelLoader.ts";
import { toWorldX, toWorldZ } from "../office3dBuilder.ts";
import { type MapPoint, PLAYER_COLLISION_RADIUS, movePlayer } from "../playerMotion.ts";
import { sampleSkateparkSurface } from "../skatepark3d.ts";
import { createMap } from "./testing/officeMap.ts";
import { listModelFiles, stubBrowser } from "./testing/realModels.ts";
import { CEILING_SLACK, buildVisibleWorld, rasterizeVisible, toWorldDistance } from "./testing/visibleWorld.ts";

const STEP = 10;
const CELL = 0.1;
const TILE = 200;
const TILE_MARGIN = 40;
const TOUCH_GAP = 0.25;
const BODY_OVERLAP = 0.12;
const MAX_OFF_GROUND = 0.05;
const LEDGE_TOLERANCE = 0.15;
const FOOT_REACH = 0.16;
const HIGHEST_STEP = 0.44;

beforeAll(async () => {
  stubBrowser();
  await Promise.all(listModelFiles().map((model) => loadModel(model)));
}, 60_000);
afterAll(() => {
  vi.unstubAllGlobals();
});

function furnish(layout: OfficeLayout): PlacedFurniture[] {
  const bounds = getOfficeExteriorBounds(layout);
  const hall = layout.hallwayRect;
  const spots = [
    { y: hall.y + hall.h * 0.42, x: hall.x + 420, kinds: FURNITURE_CATALOG.slice(0, 4) },
    { y: bounds.y + bounds.h * 0.86, x: bounds.x + 900, kinds: FURNITURE_CATALOG.slice(4) },
  ];
  return spots.flatMap(({ x, y, kinds }, row) =>
    kinds.map(({ kind }: { readonly kind: FurnitureKind }, i) => ({
      id: `${row}-${i}`,
      kind,
      x: x + (i % 7) * 110,
      y: y + Math.floor(i / 7) * 90,
      rotation: (i * Math.PI) / 5,
      lit: false,
    })),
  );
}

interface Finding {
  readonly x: number;
  readonly z: number;
  readonly what: string;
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

function walkEverywhere(layout: OfficeLayout, furniture: readonly PlacedFurniture[]) {
  const world = buildVisibleWorld(layout, furniture);
  const { grid, distance, names } = rasterizeVisible(world, layout, CELL);
  const bounds = getOfficeExteriorBounds(layout);
  const hall = layout.hallwayRect;
  const radius = toWorldDistance(PLAYER_COLLISION_RADIUS);
  const cols = Math.ceil(bounds.w / STEP);
  const keyOf = (x: number, y: number) =>
    Math.round((y - bounds.y) / STEP) * (cols + 1) + Math.round((x - bounds.x) / STEP);
  const gapAt = (x: number, y: number) => distance[grid.indexAt(toWorldX(x), toWorldZ(y))]!;
  const cellsAround = (at: number, reach: number): number[] => {
    const span = Math.ceil(reach / grid.cell);
    const cells: number[] = [];
    for (let row = -span; row <= span; row += 1) {
      for (let col = -span; col <= span; col += 1) {
        if (Math.hypot(row, col) * grid.cell < reach) cells.push(at + row * grid.cols + col);
      }
    }
    return cells;
  };
  const isLedge = (cell: number) =>
    cellsAround(cell, grid.cell * 1.5).some((near) => grid.floor[near]! > grid.top[cell]! - LEDGE_TOLERANCE);
  const measureOffGround = (at: number, floorY: number): number => {
    const sunk = grid.underfoot[at]! - grid.floor[at]!;
    if (sunk > MAX_OFF_GROUND) return -sunk;
    return Math.max(0, floorY - Math.max(...cellsAround(at, FOOT_REACH).map((cell) => grid.underfoot[cell]!)));
  };
  const findOverlap = (at: number, floorY: number): string | null => {
    const depth = radius - BODY_OVERLAP;
    if (distance[at]! >= depth) return null;
    const inTheWay = cellsAround(at, depth).find((cell) => {
      if (grid.bottom[cell]! > floorY + BODY_SLAB.to - CEILING_SLACK) return false;
      const rise = grid.top[cell]! - floorY;
      return rise > HIGHEST_STEP || (rise > BODY_SLAB.from && !isLedge(cell));
    });
    return inTheWay === undefined ? null : names[grid.owner[inTheWay]!]!;
  };

  const tiles = new Map<string, readonly Collider[]>();
  const collidersNear = ({ x, y }: MapPoint): readonly Collider[] => {
    const col = Math.floor(x / TILE);
    const row = Math.floor(y / TILE);
    const key = `${col}:${row}`;
    const known = tiles.get(key);
    if (known) return known;
    const half = TILE / 2 + TILE_MARGIN;
    const near = world.colliders.filter(
      (collider) =>
        Math.abs(collider.x - (col + 0.5) * TILE) < half + collider.reachX &&
        Math.abs(collider.y - (row + 0.5) * TILE) < half + collider.reachY,
    );
    tiles.set(key, near);
    return near;
  };

  const invisibleWalls: Finding[] = [];
  const walkedThrough: Finding[] = [];
  const offTheGround: Finding[] = [];
  const reached = new Set<number>();
  const start = { x: hall.x + hall.w / 2, y: hall.y + hall.h * 0.7 };
  const queue = [start];
  reached.add(keyOf(start.x, start.y));
  for (let from = queue.pop(); from; from = queue.pop()) {
    const at = grid.indexAt(toWorldX(from.x), toWorldZ(from.y));
    const floorY = world.floorYAt(toWorldX(from.x), toWorldZ(from.y));
    const overlap = findOverlap(at, floorY);
    const offGround = measureOffGround(at, floorY);
    if (Math.abs(offGround) > MAX_OFF_GROUND) {
      offTheGround.push({ x: toWorldX(from.x), z: toWorldZ(from.y), what: `feet ${offGround.toFixed(2)} m above ${names[grid.underfootOwner[at]!]}` });
    }
    if (overlap) walkedThrough.push({ x: toWorldX(from.x), z: toWorldZ(from.y), what: overlap });
    const colliders = collidersNear(from);
    const elevation = sampleSkateparkSurface(from.x, from.y, layout).surfaceY;
    for (const [dx, dy] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]] as const) {
      const target = { x: from.x + dx, y: from.y + dy };
      const moved = movePlayer(from, target, colliders, layout, elevation);
      const landing = sampleSkateparkSurface(moved.x, moved.y, layout).surfaceY;
      const to = landing < elevation ? movePlayer(moved, moved, colliders, layout, landing) : moved;
      const missedBy = Math.hypot(to.x - target.x, to.y - target.y);
      if (missedBy > 2) {
        if (gapAt(target.x, target.y) > radius + TOUCH_GAP && !moved.hitWall && !to.hitWall) {
          invisibleWalls.push({ x: toWorldX(target.x), z: toWorldZ(target.y), what: "nothing visible" });
        }
        continue;
      }
      const key = keyOf(to.x, to.y);
      if (reached.has(key)) continue;
      reached.add(key);
      queue.push(to);
    }
  }
  return { reached: reached.size, invisibleWalls: summarize(invisibleWalls), walkedThrough: summarize(walkedThrough), offTheGround: summarize(offTheGround) };
}

describe("what looks solid is solid, and what stops a player is visible", () => {
  it.each([
    ["empty office", createMap(0, 0)],
    ["3 rooms", createMap(3, 3)],
    ["8 rooms", createMap(8, 7)],
  ] as const)("%s", (_name, layout) => {
    const { reached, ...findings } = walkEverywhere(layout, furnish(layout));
    expect(reached).toBeGreaterThan(5000);
    expect(findings).toEqual({ invisibleWalls: [], walkedThrough: [], offTheGround: [] });
  }, 90_000);
});
