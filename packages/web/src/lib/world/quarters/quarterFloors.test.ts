import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../../office3dBuilder.ts";
import { createMap } from "../../physics/testing/officeMap.ts";
import { stubBrowser } from "../../physics/testing/realModels.ts";
import { FOUL_LINE, HALL } from "../../venues/bowling/hall.ts";
import { LANES } from "../../venues/testing/lanes.ts";
import { type Foothold, GROUND_FLOOR } from "../floors.ts";
import type { Hall } from "../halls.ts";
import { SIGNS } from "../houseRow.ts";
import { Neighbourhood } from "../neighbourhood.ts";
import { type Building, toLocalSpot, toWorldSpot } from "../plan.ts";
import type { PackedSurface } from "../surfaceBuilder.ts";
import { walkInto } from "../testing/openTown.ts";
import { drawQuarter } from "./quarterBlueprint.ts";

const PLOT = { w: 10, d: 26 } as const;
const FAR = 400;
const ON_THE_APPROACH: readonly [number, number] = [2, -7];
const DOWN_THE_LANE: readonly [number, number] = [2, -20];

vi.mock(import("../../venues/index.ts"), async (load) => {
  const { venueOf, ...rest } = await load();
  return { ...rest, venueOf: (trade) => (trade === "HOTEL" ? { name: "lanes", trade, hall: LANES } : venueOf(trade)) };
});

let place: Neighbourhood;
let ground: PackedSurface;
let hall: Hall;

const isPlot = ({ w, d }: Building) => w === PLOT.w && d === PLOT.d;

beforeAll(async () => {
  stubBrowser();
  const layout = { ...createMap(4, 7), quarters: ["the-mile"] as const };
  place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint, undefined, async (...order) => {
    const { plan, ...drawn } = drawQuarter(...order);
    ground = drawn.ground;
    const buildings = plan.buildings.map((building): Building => (isPlot(building) ? { ...building, kind: "hall", sign: SIGNS.indexOf("HOTEL") } : building));
    return { ...drawn, plan: { ...plan, buildings } };
  });
  await walkInto(place, place.quarters[0]!);
  hall = place.quarters[0]!.standing!.ward.shops.halls[0]!;
}, 60_000);
afterAll(() => vi.unstubAllGlobals());

const enter = ([across, out]: readonly [number, number], up: number): Foothold => {
  const { x, z } = toWorldSpot(hall, across, out);
  return { x, z, floor: place.floors.under(x, hall.y + up, z, 0).floor };
};
const heightAt = (at: Foothold) => place.floors.levelOf(at, 0) - hall.y;

describe("a hall inside a quarter", () => {
  it("has its own floors and is one place for everybody who asks", () => {
    const feet = enter(ON_THE_APPROACH, 0);
    expect(feet.floor).not.toBe(GROUND_FLOOR);
    expect(heightAt(feet)).toBeCloseTo(0, 5);
    const y = place.floors.levelOf(feet, 0);
    expect(place.roomAt(feet.x, feet.z, y)).toBe(hall);
    expect(place.isTiledAt(feet.x, feet.z, y)).toBe(true);
    expect(place.coverAt(feet.x, feet.z, y)).not.toBeNull();
    const goal = toWorldSpot(hall, ...DOWN_THE_LANE);
    const stopped = place.floors.walk(feet, goal, 0);
    expect(toLocalSpot(hall, stopped.x, stopped.z).out).toBeGreaterThanOrEqual(FOUL_LINE - 0.001);
  });

  it("stands over a hole in the ground of its quarter and of the city, and nowhere else is the ground open", () => {
    const covers = ({ position, index }: PackedSurface, across: number, out: number) => {
      const { x, z } = toWorldSpot(hall, across, out);
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((corner) => [position[index[i + corner]! * 3]!, position[index[i + corner]! * 3 + 2]!] as const);
        const sides = [[a!, b!], [b!, c!], [c!, a!]].map(([from, to]) => (to![0] - from![0]) * (z - from![1]) - (to![1] - from![1]) * (x - from![0]));
        if (sides.every((side) => side > 0) || sides.every((side) => side < 0)) return true;
      }
      return false;
    };
    const isCovered = ([across, out]: readonly [number, number]) => [ground, ...place.ground].some((surface) => covers(surface, across, out));
    expect(([ON_THE_APPROACH, DOWN_THE_LANE, [-4.7, -1], [4.7, -25]] as const).map(isCovered)).toEqual([false, false, false, false]);
    expect(([[0.1, 1.5], [-9.1, -3.2], [30.3, -41.7], [-20.9, 60.3]] as const).map(isCovered)).toEqual([true, true, true, true]);
  });

  it("keeps its floors while the quarter stands closed, and gives them back when it is forgotten", () => {
    const { ground } = place.quarters[0]!;
    place.approach(ground.x0 - 100, (ground.z0 + ground.z1) / 2);
    expect(place.quarters[0]!.open).toBeNull();
    expect(enter(ON_THE_APPROACH, 0).floor).not.toBe(GROUND_FLOOR);
    place.approach(ground.x0 - FAR, (ground.z0 + ground.z1) / 2);
    expect(place.quarters[0]!.standing).toBeNull();
    expect(enter(ON_THE_APPROACH, HALL.drop).floor).toBe(GROUND_FLOOR);
  });
});
