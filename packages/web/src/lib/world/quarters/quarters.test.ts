import { buildOfficeNavGrid, isNavPointWalkable, type OfficeLayout, type OfficeNavGrid, type QuarterName, QuarterNameSchema, WORLD_SCALE } from "@t3-office/protocol";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../../office3dBuilder.ts";
import { createMap } from "../../physics/testing/officeMap.ts";
import { stubBrowser } from "../../physics/testing/realModels.ts";
import { ROAD_Y } from "../levels.ts";
import { Neighbourhood } from "../neighbourhood.ts";
import { boundsOf, type Building, inQuad, overlaps, toWorldSpot } from "../plan.ts";
import { Quarter } from "./quarter.ts";
import { drawQuarter, type QuarterBlueprint } from "./quarterBlueprint.ts";

const DOORSTEP = 1.2;
const PARTY_WALL = 0.1;
const FRAMES_TO_SETTLE = 4;
const STRIDE = 8;
const ROWS = 4096;

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

function openTown(quarters: readonly QuarterName[], rooms = 4): { readonly layout: OfficeLayout; readonly place: Neighbourhood } {
  const layout = { ...createMap(rooms, 7), quarters };
  const draw = (name: QuarterName, ...town: [OfficeLayout, Parameters<typeof drawQuarter>[2]]) => Promise.resolve(drawQuarter(name, ...town));
  return { layout, place: new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint, undefined, draw) };
}

async function walkInto(place: Neighbourhood, { ground }: Quarter): Promise<void> {
  const [x, z] = [(ground.x0 + ground.x1) / 2, (ground.z0 + ground.z1) / 2];
  place.approach(x, z);
  await Promise.resolve();
  await Promise.resolve();
  for (let frame = 0; frame < FRAMES_TO_SETTLE; frame += 1) place.approach(x, z);
}

function groundPlanOf({ x, z, rotY, w, d }: Building) {
  return boundsOf({ x, z, rotY }, [-w / 2 + PARTY_WALL, w / 2 - PARTY_WALL], [-d + PARTY_WALL, -PARTY_WALL]);
}

function spreadFrom(grid: OfficeNavGrid, start: { readonly x: number; readonly y: number }): (x: number, y: number) => boolean {
  const keyOf = (column: number, row: number) => (column + ROWS / 2) * ROWS + row + ROWS / 2;
  const cellOf = (at: number, from: number) => Math.round((at - from) / STRIDE);
  const seen = new Set([keyOf(0, 0)]);
  const edge: [number, number][] = [[0, 0]];
  for (let cell = edge.pop(); cell; cell = edge.pop()) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [column, row] = [cell[0] + dx, cell[1] + dy];
      const key = keyOf(column, row);
      if (seen.has(key) || !isNavPointWalkable(grid, start.x + column * STRIDE, start.y + row * STRIDE)) continue;
      seen.add(key);
      edge.push([column, row]);
    }
  }
  return (x, y) => [-2, -1, 0, 1, 2].some((dx) => [-2, -1, 0, 1, 2].some((dy) => seen.has(keyOf(cellOf(x, start.x) + dx, cellOf(y, start.y) + dy))));
}

const isSquare = ({ rotY }: Building) => Math.abs(Math.sin(rotY * 2)) < 0.01;

describe.each(QuarterNameSchema.options)("the quarter %s", (name) => {
  let layout: OfficeLayout;
  let place: Neighbourhood;
  let quarter: Quarter;
  let blueprint: QuarterBlueprint;

  beforeAll(async () => {
    ({ layout, place } = openTown([name]));
    quarter = place.quarters[0]!;
    await walkInto(place, quarter);
    blueprint = quarter.standing!.blueprint;
  }, 60_000);

  it("keeps its houses on its own ground, off the roads and apart from each other and the old town", () => {
    const { buildings } = blueprint.plan;
    const all = [...buildings, ...place.plan.buildings];
    for (const building of buildings) {
      const label = `${building.kind} at ${building.x.toFixed(1)}, ${building.z.toFixed(1)}`;
      expect(inQuad(quarter.ground, building.x, building.z), label).toBe(true);
      for (const [across, out] of [[-building.w / 2, 0], [building.w / 2, 0], [-building.w / 2, -building.d], [building.w / 2, -building.d]] as const) {
        const { x, z } = toWorldSpot(building, across, out);
        expect(place.sampleGroundY(x, z), label).toBeGreaterThan(ROAD_Y);
      }
      const clashes = all.filter((other) => other !== building && isSquare(other) && isSquare(building) && overlaps(groundPlanOf(other), groundPlanOf(building)));
      expect(clashes.map(({ kind, x, z }) => `${kind} at ${x.toFixed(1)}, ${z.toFixed(1)}`), label).toEqual([]);
    }
  });

  it("names its seats and things apart from those of the old town", () => {
    const ids = place.open.all.flatMap(({ seats, things }) => [...seats.all.map(({ id }) => id), ...things.map(({ id }) => id)]);
    expect(place.open.all).toHaveLength(2);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("can be walked from the kerb at the office to every shop door", () => {
    const grid = buildOfficeNavGrid(layout, [], { includeExterior: true, outdoorColliders: place.open.colliders });
    const { kerbX, slotZ } = place.pickupRoad;
    const canReach = spreadFrom(grid, { x: (kerbX + 0.5) / WORLD_SCALE, y: slotZ[0]! / WORLD_SCALE });
    const { list } = quarter.open!.shops;
    const shut = list.filter((shop) => {
      const { x, z } = toWorldSpot(shop, shop.doorX, DOORSTEP);
      return !canReach(x / WORLD_SCALE, z / WORLD_SCALE);
    });
    expect(list.length).toBeGreaterThan(0);
    expect(shut.map(({ trade, x, z }) => `${trade} at ${x.toFixed(1)}, ${z.toFixed(1)}`)).toEqual([]);
  }, 60_000);
});

describe("a quarter that people come near and leave", () => {
  const ground = { x0: 0, x1: 100, z0: 0, z1: 100 };
  let blueprint: QuarterBlueprint;

  beforeAll(() => {
    const layout = { ...createMap(2, 3), quarters: ["the-mile"] as const };
    blueprint = drawQuarter("the-mile", layout, buildOfficeWorld3D(layout).exteriorFootprint);
  }, 60_000);

  const stand = () => {
    const deliveries: ((drawn: QuarterBlueprint) => void)[] = [];
    const quarter = new Quarter("the-mile", ground, { draw: () => new Promise((resolve) => deliveries.push(resolve)), survey: () => () => 0 });
    const deliver = async (order: number) => {
      deliveries[order]!(blueprint);
      await Promise.resolve();
      await Promise.resolve();
    };
    const stay = (gap: number) => {
      for (let frame = 0; frame < FRAMES_TO_SETTLE; frame += 1) quarter.approach(50, -gap);
    };
    return { quarter, deliveries, deliver, stay };
  };

  it("is ordered once from afar, stands before it opens, and closes later than it opened", async () => {
    const { quarter, deliveries, deliver, stay } = stand();
    stay(400);
    expect(deliveries).toHaveLength(0);
    stay(200);
    expect(deliveries).toHaveLength(1);
    expect(quarter.standing).toBeNull();
    await deliver(0);
    stay(200);
    expect(quarter.standing).not.toBeNull();
    expect(quarter.open).toBeNull();
    stay(20);
    const { open } = quarter;
    expect(open).not.toBeNull();
    stay(48);
    expect(quarter.open).toBe(open);
    stay(80);
    expect(quarter.open).toBeNull();
    stay(48);
    expect(quarter.open).toBeNull();
    expect(deliveries).toHaveLength(1);
  });

  it("is forgotten far away and drawn anew on return, whatever arrives late", async () => {
    const { quarter, deliveries, deliver, stay } = stand();
    stay(100);
    stay(400);
    await deliver(0);
    stay(100);
    expect(quarter.standing).toBeNull();
    expect(deliveries).toHaveLength(2);
    await deliver(1);
    stay(100);
    expect(quarter.standing).not.toBeNull();
    stay(400);
    expect(quarter.standing).toBeNull();
  });
});
