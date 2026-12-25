import { buildOfficeNavGrid, type OfficeLayout, QuarterNameSchema } from "@t3-office/protocol";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../../office3dBuilder.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { createMap } from "../../physics/testing/officeMap.ts";
import { stubBrowser } from "../../physics/testing/realModels.ts";
import { pitsOf } from "../halls.ts";
import { ROAD_Y } from "../levels.ts";
import type { Neighbourhood } from "../neighbourhood.ts";
import { boundsOf, type Building, type BuildingKind, inQuad, overlaps, toLocalSpot, toWorldSpot } from "../plan.ts";
import type { PackedSurface } from "../surfaceBuilder.ts";
import { drawTown, walkInto } from "../testing/openTown.ts";
import { walkFrom } from "../testing/walkFrom.ts";
import { Quarter } from "./quarter.ts";
import { drawQuarter, type QuarterBlueprint } from "./quarterBlueprint.ts";

const SKYLINE: ReadonlySet<BuildingKind> = new Set(["backdrop", "horizon", "gate", "minster"]);
const DOORSTEP = 1.2;
const SHELTER = { along: 3.5, across: 1 } as const;
const PARTY_WALL = 0.1;
const FRAMES_TO_SETTLE = 4;

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

function groundPlanOf({ x, z, rotY, w, d }: Building) {
  return boundsOf({ x, z, rotY }, [-w / 2 + PARTY_WALL, w / 2 - PARTY_WALL], [-d + PARTY_WALL, -PARTY_WALL]);
}

function highestAt({ position, index }: PackedSurface, x: number, z: number): number {
  let highest = -Infinity;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((corner) => position.subarray(index[i + corner]! * 3, index[i + corner]! * 3 + 3)) as [Float32Array, Float32Array, Float32Array];
    const area = (b[0]! - a[0]!) * (c[2]! - a[2]!) - (c[0]! - a[0]!) * (b[2]! - a[2]!);
    const toB = ((x - a[0]!) * (c[2]! - a[2]!) - (c[0]! - a[0]!) * (z - a[2]!)) / area;
    const toC = ((b[0]! - a[0]!) * (z - a[2]!) - (x - a[0]!) * (b[2]! - a[2]!)) / area;
    if (toB >= 0 && toC >= 0 && toB + toC <= 1) highest = Math.max(highest, a[1]! + toB * (b[1]! - a[1]!) + toC * (c[1]! - a[1]!));
  }
  return highest;
}

const isSquare =({ rotY }: Building) => Math.abs(Math.sin(rotY * 2)) < 0.01;

describe.each(QuarterNameSchema.options)("the quarter %s", (name) => {
  let layout: OfficeLayout;
  let place: Neighbourhood;
  let quarter: Quarter;
  let blueprint: QuarterBlueprint;

  beforeAll(async () => {
    layout = { ...createMap(4, 7), quarters: [name] };
    place = drawTown(layout);
    quarter = place.quarters[0]!;
    await walkInto(place, quarter);
    blueprint = quarter.standing!.blueprint;
  }, 60_000);

  it("keeps its houses on its own ground, off the roads and apart from each other and the old town", () => {
    const { buildings } = blueprint.plan;
    const all = [...buildings, ...place.plan.buildings];
    for (const building of buildings) {
      const label = `${building.kind} at ${building.x.toFixed(1)}, ${building.z.toFixed(1)}`;
      if (!SKYLINE.has(building.kind)) expect(inQuad(quarter.ground, building.x, building.z), label).toBe(true);
      for (const [across, out] of [[-building.w / 2, 0], [building.w / 2, 0], [-building.w / 2, -building.d], [building.w / 2, -building.d]] as const) {
        const { x, z } = toWorldSpot(building, across, out);
        expect(place.sampleGroundY(x, z), label).not.toBeCloseTo(ROAD_Y, 3);
      }
      const clashes = all.filter((other) => other !== building && isSquare(other) && isSquare(building) && overlaps(groundPlanOf(other), groundPlanOf(building)));
      expect(clashes.map(({ kind, x, z }) => `${kind} at ${x.toFixed(1)}, ${z.toFixed(1)}`), label).toEqual([]);
    }
  });

  it("keeps what stands on its pavements out of the tram shelters", () => {
    const { plan, own } = blueprint;
    const shelters = plan.placements.filter(({ asset }) => asset === "bus_stop");
    expect(shelters.length).toBeGreaterThan(0);
    for (const { asset, x, z } of own.placements) {
      const inside = shelters.filter((shelter) => {
        const { across, out } = toLocalSpot(shelter, x, z);
        return Math.abs(across) < SHELTER.along && Math.abs(out) < SHELTER.across;
      });
      expect(inside, `${asset} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toEqual([]);
    }
  });

  it("lets no lawn grow over the sunken floors of its halls", () => {
    const surfaces = [...place.ground, blueprint.ground];
    for (const hall of quarter.standing!.ward.shops.halls) {
      const floor = hall.y + Math.min(...hall.plan.spaces.map(({ low }) => low));
      for (const { x0, x1, z0, z1 } of pitsOf(hall)) {
        for (const [across, along] of [[0.5, 0.5], [0.2, 0.3], [0.8, 0.3], [0.2, 0.7], [0.8, 0.7]] as const) {
          const heights = surfaces.map((surface) => highestAt(surface, x0 + (x1 - x0) * across, z0 + (z1 - z0) * along));
          expect(Math.max(...heights), `${hall.venue} at ${hall.x.toFixed(1)}, ${hall.z.toFixed(1)}`).toBeLessThan(floor);
        }
      }
      for (const { quad: { x0, x1, z0, z1 }, low, high } of hall.plan.wings.flatMap(({ spaces }) => spaces)) {
        const { x, z } = toWorldSpot(hall, (x0 + x1) / 2, (z0 + z1) / 2);
        const within = surfaces.map((surface) => highestAt(surface, x, z) - hall.y).filter((height) => height > low && height < high);
        expect(within, `a wing of ${hall.venue} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toEqual([]);
      }
    }
  });

  it("names its seats and things apart from those of the old town", () => {
    const ids = place.open.all.flatMap(({ seats, things }) => [...seats.all.map(({ id }) => id), ...things.map(({ id }) => id)]);
    expect(place.open.all).toHaveLength(2);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("can be walked from the kerb at the office into every shop", () => {
    const grid = buildOfficeNavGrid(layout, [], { includeExterior: true, outdoorColliders: place.open.colliders, cellSize: 4, agentRadius: PLAYER_COLLISION_RADIUS });
    const canReach = walkFrom(grid, place.pickupRoad.kerbX + 0.5, place.pickupRoad.slotZ[0]!);
    const { list } = quarter.open!.shops;
    const shut = list.filter((shop) => [DOORSTEP, -DOORSTEP].some((out) => {
      const { x, z } = toWorldSpot(shop, shop.doorX, out);
      return !canReach(x, z, 0.3);
    }));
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
    const quarter = new Quarter("the-mile", ground, { draw: () => new Promise((resolve) => deliveries.push(resolve)), survey: () => ({ levelAt: () => 0, isPavedAt: () => true }) });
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
