import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeNavGrid, type OfficeNavGrid, WORLD_SCALE } from "@t3-office/protocol";
import { loadModel } from "../modelLoader.ts";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { listModelFiles, stubBrowser } from "../physics/testing/realModels.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { type Building, inQuad, type Quad } from "./plan.ts";

const TOUCHING = 0.12;
const ARM_REACH = 1.6;
const USED_ON_FOOT: ReadonlySet<string> = new Set(["bench", "cafe_set", "picnic_table", "bike_rack", "bus_stop", "poster_column", "fountain", "bandstand", "stall_fruit", "stall_craft", "stall_flowers", "stall_bread"]);
type Spot = readonly [number, number];

beforeAll(async () => {
  stubBrowser();
  await Promise.all(listModelFiles().map((model) => loadModel(model)));
}, 60_000);
afterAll(() => {
  vi.unstubAllGlobals();
});

function cornersOf({ x, z, rotY, w, d }: Pick<Building, "x" | "z" | "rotY" | "w" | "d">): Spot[] {
  const [cos, sin] = [Math.cos(rotY), Math.sin(rotY)];
  return ([[-w / 2, 0], [w / 2, 0], [w / 2, -d], [-w / 2, -d]] as const).map(([u, v]) => [x + u * cos + v * sin, z - u * sin + v * cos]);
}

function measureOverlap(a: readonly Spot[], b: readonly Spot[]): number {
  return Math.min(
    ...[a, b].flatMap((shape) =>
      [0, 1].map((side) => {
        const [from, to] = [shape[side]!, shape[side + 1]!];
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const span = (corners: readonly Spot[]) => corners.map(([x, z]) => (x * (to[0] - from[0]) + z * (to[1] - from[1])) / length);
        const [first, second] = [span(a), span(b)];
        return Math.min(Math.max(...first), Math.max(...second)) - Math.max(Math.min(...first), Math.min(...second));
      }),
    ),
  );
}

function walkFrom(grid: OfficeNavGrid, x: number, z: number): (x: number, z: number, reach: number) => boolean {
  const cellAt = (value: number, from: number) => Math.floor((value / WORLD_SCALE - from) / grid.cellSize);
  const reached = new Set<number>();
  const queue = [cellAt(z, grid.minY) * grid.cols + cellAt(x, grid.minX)];
  for (let cell = queue.pop(); cell !== undefined; cell = queue.pop()) {
    if (reached.has(cell) || !grid.cells[cell]) continue;
    reached.add(cell);
    queue.push(cell - 1, cell + 1, cell - grid.cols, cell + grid.cols);
  }
  return (px, pz, reach) => {
    const [col, row] = [cellAt(px, grid.minX), cellAt(pz, grid.minY)];
    const span = Math.ceil(reach / WORLD_SCALE / grid.cellSize);
    for (let i = -span; i <= span; i += 1) for (let j = -span; j <= span; j += 1) if (reached.has((row + i) * grid.cols + col + j)) return true;
    return false;
  };
}

describe.each([["a new office", 0], ["three rooms", 3], ["eight rooms", 8]] as const)("the town around %s", (_name, rooms) => {
  const layout = createMap(rooms, 7);
  let place: Neighbourhood;
  beforeAll(() => {
    place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
  });

  it("has no building inside another or on a road", () => {
    const { buildings, roads } = place.plan;
    const shapes = buildings.map((building) => ({ building, corners: cornersOf(building) }));
    const streets = roads.map(({ x0, x1, z0, z1 }: Quad): Spot[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    const clashes = shapes.flatMap(({ building, corners }, i) => [
      ...shapes.slice(i + 1).filter((other) => measureOverlap(corners, other.corners) > TOUCHING).map((other) => `${building.kind} and ${other.building.kind} at ${building.x.toFixed(1)}, ${building.z.toFixed(1)}`),
      ...streets.filter((street) => measureOverlap(corners, street) > 0).map(() => `${building.kind} on a road at ${building.x.toFixed(1)}, ${building.z.toFixed(1)}`),
    ]);
    expect(clashes).toEqual([]);
  });

  it("lets a walker reach every seat, stall and shop door from the kerb of the office", () => {
    const { plan, pickupRoad, colliders } = place;
    const canReach = walkFrom(buildOfficeNavGrid(layout, [], { includeExterior: true, outdoorColliders: colliders }), pickupRoad.kerbX + 0.5, pickupRoad.slotZ[0]!);
    const things = plan.placements.filter(({ asset, x, z }) => USED_ON_FOOT.has(asset) && inQuad(plan.walkable, x, z, -1));
    const shops = plan.buildings.filter(({ sign, x, z, rotY }) => sign >= 0 && inQuad(plan.walkable, x + Math.sin(rotY), z + Math.cos(rotY), -1));
    const stranded = things.filter(({ asset, x, z }) => !canReach(x, z, asset === "fountain" || asset === "bandstand" ? 3.4 : ARM_REACH)).map(({ asset, x, z }) => `${asset} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    const shut = shops.filter(({ x, z, rotY }) => !canReach(x + Math.sin(rotY) * 0.9, z + Math.cos(rotY) * 0.9, 0.6)).map(({ x, z }) => `shop at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    expect(things.length).toBeGreaterThan(40);
    expect(shops.length).toBeGreaterThan(20);
    expect([...stranded, ...shut]).toEqual([]);
  });
});
