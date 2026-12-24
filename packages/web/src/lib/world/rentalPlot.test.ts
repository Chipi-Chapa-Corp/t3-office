import { distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { ROAD_Y } from "./levels.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { boundsOf, inQuad, overlaps, type Quad, toWorldSpot } from "./plan.ts";

const CAR = { halfWidth: 0.9, halfLength: 2.3 } as const;
const STEP = 0.4;

beforeAll(stubBrowser);
afterAll(() => void vi.unstubAllGlobals());

function along(from: number, to: number): number[] {
  const steps = Math.ceil((to - from) / STEP);
  return Array.from({ length: steps }, (_, i) => from + ((i + 0.5) * (to - from)) / steps);
}

const spotsIn = ({ x0, x1, z0, z1 }: Quad) => along(x0, x1).flatMap((x) => along(z0, z1).map((z) => [x, z] as const));

describe.each([0, 1, 3, 8])("the car rental beside an office of %i rooms", (rooms) => {
  let place: Neighbourhood;
  beforeAll(() => {
    const layout = createMap(rooms, 7);
    place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
  });

  it("lies inside the town, with one office and nothing else built on it", () => {
    const { ground, office } = place.plan.rental;
    const { x0, x1, z0, z1 } = ground;
    expect([[x0, z0], [x1, z0], [x0, z1], [x1, z1]].every(([x, z]) => inQuad(place.plan.walkable, x!, z!))).toBe(true);
    const built = place.plan.buildings.filter((house) => overlaps(boundsOf(house, [-house.w / 2, house.w / 2], [-house.d, 0]), ground));
    expect(built.map(({ x, z }) => [x, z])).toEqual([[office.x, office.z]]);
    expect(place.shops.list.filter(({ trade }) => trade === "CAR RENTAL")).toHaveLength(1);
  });

  it("is one level with the road from the street to the last place", () => {
    const { yard, lane } = place.plan.rental;
    const heights = new Set([yard, lane].flatMap(spotsIn).map(([x, z]) => place.sampleGroundY(x, z)));
    expect([...heights]).toEqual([ROAD_Y]);
  });

  it("has nothing standing in the lane, the yard or a place", () => {
    const { yard, lane } = place.plan.rental;
    const solids = place.town.colliders;
    const taken = [yard, lane].flatMap(spotsIn).filter(([x, z]) => solids.some((solid) => distanceToCollider(solid, x / WORLD_SCALE, z / WORLD_SCALE) <= 0));
    expect(taken).toEqual([]);
  });

  it("gives every car a place of its own that ends before the way out", () => {
    const { yard, lane, places } = place.plan.rental;
    const parked = places.map((footing) => boundsOf(footing, [-CAR.halfWidth, CAR.halfWidth], [-CAR.halfLength, CAR.halfLength]));
    parked.forEach((car, i) => {
      expect(parked.slice(i + 1).some((other) => overlaps(car, other))).toBe(false);
      expect(car.x0 > yard.x0 && car.z0 > yard.z0 && car.z1 < yard.z1).toBe(true);
      expect(car.x1).toBeLessThan(lane.x0);
    });
    const { x: ahead } = toWorldSpot(places[0]!, 0, 1);
    expect(ahead).toBeGreaterThan(places[0]!.x);
  });
});
