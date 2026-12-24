import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { distanceToCollider, getOfficeFootprint, WORLD_SCALE } from "@t3-office/protocol";
import { buildOfficeWorld3D } from "../../office3dBuilder.ts";
import { createMap } from "../../physics/testing/officeMap.ts";
import { stubBrowser } from "../../physics/testing/realModels.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { type Foothold, GROUND_FLOOR } from "../floors.ts";
import { Neighbourhood } from "../neighbourhood.ts";
import { OfficePlan } from "../officePlan.ts";
import { planPlace } from "../place.ts";
import { boundsOf, inQuad, overlaps, type Quad, toLocalSpot, toWorldSpot } from "../plan.ts";
import { SHOP } from "../shopPlan.ts";
import { furnishCellar } from "./cellarFittings.ts";
import { type Cellar, HATCH, moveWithCellar, STAIRS, WELL } from "./cellarPlan.ts";

const OFFICES = [0, 1, 2, 3, 5, 8, 13, 21, 40].flatMap((rooms) => [0, 3, 7].map((subagents) => [rooms, subagents] as const));
const BODY = PLAYER_COLLISION_RADIUS * WORLD_SCALE;
const HIGHEST_STEP = 0.2;
const STRIDE = 0.1;

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

function roomOf(cellar: Cellar): Quad {
  return boundsOf(cellar, [-cellar.halfWidth, cellar.halfWidth], [cellar.back, SHOP.front]);
}

describe("the cellar", () => {
  it.each(OFFICES)("lies outside of everything an office of %i rooms with up to %i helpers covers", (rooms, subagents) => {
    const layout = createMap(rooms, subagents);
    const place = planPlace(layout, getOfficeFootprint(layout));
    const { cellar, garden, roads, buildings, walkable, placements } = place.plan;
    expect(placements.filter(({ asset }) => asset === "cellar_steps")).toHaveLength(1);
    const { indoor, patio } = new OfficePlan(layout);
    const room = roomOf(cellar);
    for (const taken of [...indoor, patio, garden, ...roads, place.skatepark]) {
      expect(overlaps(cellar.well, taken)).toBe(false);
      expect(overlaps(room, taken)).toBe(false);
    }
    expect(inQuad(walkable, cellar.well.x0, cellar.well.z0) && inQuad(walkable, cellar.well.x1, cellar.well.z1)).toBe(true);
    const others = buildings.filter((building) => building !== cellar.building).map((b) => boundsOf(b, [-b.w / 2, b.w / 2], [-b.d, 0]));
    expect(others.filter((other) => overlaps(other, cellar.well) || overlaps(other, room))).toEqual([]);
  });

  it.each([0, 3, 8])("can be walked down to and through, beside an office of %i rooms", (rooms) => {
    const layout = createMap(rooms, 7);
    const place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
    const { cellar } = place.plan;
    const near = place.town.colliders.filter(({ x, y }) => Math.hypot(x * WORLD_SCALE - cellar.x, y * WORLD_SCALE - cellar.z) < 16);
    const spotAt = (column: number, row: number) => toWorldSpot(cellar, cellar.building.w / 2 + STAIRS.width / 2 + column * STRIDE, 0.5 - row * STRIDE);
    const isFree = ({ x, z }: { readonly x: number; readonly z: number }) => near.every((collider) => distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE >= BODY);
    const seen = new Set<string>();
    const queue: { readonly column: number; readonly row: number; readonly standing: Foothold }[] = [{ column: 0, row: 0, standing: { ...spotAt(0, 0), floor: GROUND_FLOOR } }];
    const inside = { left: Infinity, back: Infinity, front: -Infinity };
    let steepest = 0;
    for (const { column, row, standing } of queue) {
      const { across, out } = toLocalSpot(cellar, standing.x, standing.z);
      if (seen.has(`${column}:${row}`) || out > 0.6 || Math.abs(across) > cellar.building.w / 2 + STAIRS.width ) continue;
      seen.add(`${column}:${row}`);
      const level = place.floors.levelOf(standing, 0);
      if (place.roomAt(standing.x, standing.z, level) === cellar) {
        inside.left = Math.min(inside.left, across);
        inside.back = Math.min(inside.back, out);
        inside.front = Math.max(inside.front, out);
      }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const wanted = spotAt(column + dx, row + dz);
        if (!isFree(wanted)) continue;
        const next = place.floors.walk(standing, wanted, 0);
        if (Math.hypot(next.x - wanted.x, next.z - wanted.z) > 0.01) continue;
        steepest = Math.max(steepest, Math.abs(place.floors.levelOf(next, 0) - level));
        queue.push({ column: column + dx, row: row + dz, standing: next });
      }
    }
    expect(steepest).toBeLessThan(HIGHEST_STEP);
    expect(inside.left).toBeLessThan(-cellar.halfWidth + 1.4);
    expect(inside.back).toBeLessThan(cellar.back + 1.2);
    expect(inside.front).toBeGreaterThan(-2);
  }, 60_000);

  it("shares no name between its furniture and what stands in the town", () => {
    const { plan } = planPlace(createMap(3, 3), getOfficeFootprint(createMap(3, 3)));
    const inTown = new Set(plan.placements.map(({ asset }) => asset));
    expect(inTown).toContain("laundry");
    expect(furnishCellar(plan.cellar).filter(({ asset }) => inTown.has(asset))).toEqual([]);
  });

  it("has a landing level with the floor behind the door", () => {
    const layout = createMap(3, 3);
    const place = planPlace(layout, getOfficeFootprint(layout));
    const { cellar } = place.plan;
    const levelAt = (across: number, out: number, below = cellar.y) => {
      const { x, z } = toWorldSpot(cellar, across, out);
      return place.floors.under(x, below, z, 0).y;
    };
    const wall = cellar.building.w / 2;
    expect(levelAt(wall + 0.6, HATCH.out)).toBeCloseTo(cellar.y);
    expect(levelAt(wall - 0.05, HATCH.out)).toBeCloseTo(cellar.y);
    expect(levelAt(0, cellar.back / 2)).toBeCloseTo(cellar.y);
    expect(levelAt(wall + 0.6, 0.5, 0) - levelAt(wall + 0.6, -WELL.length + 0.2)).toBeCloseTo(STAIRS.depth);
  });

  it("takes its visitors along when the town moves for a bigger office", () => {
    const [before, after] = [3, 21].map((rooms) => {
      const layout = createMap(rooms, 3);
      return planPlace(layout, getOfficeFootprint(layout)).plan.cellar;
    }) as [Cellar, Cellar];
    expect([after.x, after.z]).not.toEqual([before.x, before.z]);
    const moved = moveWithCellar(before, after, { ...toWorldSpot(before, 1, -4), y: before.y });
    expect(toLocalSpot(after, moved.x, moved.z).across).toBeCloseTo(1);
    expect(toLocalSpot(after, moved.x, moved.z).out).toBeCloseTo(-4);
    const passerBy = { ...toWorldSpot(before, 1, 3), y: 0 };
    expect(moveWithCellar(before, after, passerBy)).toEqual(passerBy);
  });
});
