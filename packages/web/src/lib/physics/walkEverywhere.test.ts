import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  getOfficeExteriorBounds,
  type FurnitureKind,
  type OfficeLayout,
  type PlacedFurniture,
} from "@t3-office/protocol";
import { FURNITURE_CATALOG } from "../furniture3d.ts";
import { loadModel } from "../modelLoader.ts";
import { toWorldX, toWorldZ } from "../office3dBuilder.ts";
import { PLAYER_COLLISION_RADIUS, movePlayer } from "../playerMotion.ts";
import { sampleSkateparkSurface } from "../skatepark3d.ts";
import { createMap } from "./testing/officeMap.ts";
import { listModelFiles, stubBrowser } from "./testing/realModels.ts";
import { buildVisibleWorld, rasterizeVisible, toWorldDistance } from "./testing/visibleWorld.ts";

const STEP = 10;
const CELL = 0.08;
const TOUCH_GAP = 0.2;
const BODY_OVERLAP = 0.12;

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
  const nearest = (x: number, y: number) => {
    const at = grid.indexAt(toWorldX(x), toWorldZ(y));
    return { gap: distance[at]!, at };
  };
  const ownerNear = (at: number): string => {
    const reach = Math.ceil((radius + 0.1) / grid.cell);
    for (let ring = 0; ring <= reach; ring += 1) {
      for (let row = -ring; row <= ring; row += 1) {
        for (let col = -ring; col <= ring; col += 1) {
          const owner = grid.owner[at + row * grid.cols + col];
          if (owner !== undefined && owner >= 0) return names[owner]!;
        }
      }
    }
    return "nothing";
  };

  const invisibleWalls: Finding[] = [];
  const walkedThrough: Finding[] = [];
  const reached = new Set<number>();
  const start = { x: hall.x + hall.w / 2, y: hall.y + hall.h * 0.7 };
  const queue = [start];
  reached.add(keyOf(start.x, start.y));
  for (let from = queue.pop(); from; from = queue.pop()) {
    const { gap, at } = nearest(from.x, from.y);
    if (gap < radius - BODY_OVERLAP) {
      walkedThrough.push({ x: toWorldX(from.x), z: toWorldZ(from.y), what: ownerNear(at) });
    }
    const elevation = sampleSkateparkSurface(from.x, from.y, layout).surfaceY;
    for (const [dx, dy] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]] as const) {
      const target = { x: from.x + dx, y: from.y + dy };
      const to = movePlayer(from, target, world.colliders, layout, elevation);
      const missedBy = Math.hypot(to.x - target.x, to.y - target.y);
      if (missedBy > 2) {
        if (nearest(target.x, target.y).gap > radius + TOUCH_GAP && !to.hitWall) {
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
  return { reached: reached.size, invisibleWalls: summarize(invisibleWalls), walkedThrough: summarize(walkedThrough) };
}

describe("what looks solid is solid, and what stops a player is visible", () => {
  it.each([
    ["empty office", createMap(0, 0)],
    ["3 rooms", createMap(3, 3)],
    ["8 rooms", createMap(8, 7)],
  ] as const)("%s", (_name, layout) => {
    const { reached, invisibleWalls, walkedThrough } = walkEverywhere(layout, furnish(layout));
    expect(reached).toBeGreaterThan(5000);
    expect({ invisibleWalls, walkedThrough }).toEqual({ invisibleWalls: [], walkedThrough: [] });
  }, 90_000);
});
