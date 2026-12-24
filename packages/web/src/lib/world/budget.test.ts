import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { raiseBuildings } from "./architecture.ts";
import { GRASS_LEVELS, growPatches } from "./grass.ts";
import type { PackedKit } from "./kitFormat.ts";
import { Kit } from "./kitMesh.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { VoxelShade } from "./voxelShade.ts";
import { CARVED_ON_APPROACH, openWorkshop, type Workshop, WORKSHOPS } from "./workshop.ts";

const BUDGET = {
  town: { kilobytes: 2250, shadedCorners: 50_000 },
  greenery: { kilobytes: 1800, shadedCorners: 1000 },
  fleet: { kilobytes: 3300, shadedCorners: 60_000 },
} as const satisfies Record<Workshop, { readonly kilobytes: number; readonly shadedCorners: number }>;
const PLACEMENTS = 3200;
const LAWN_CORNERS = 25_000;

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

function kilobytesOf({ position, normal, tone, index }: PackedKit): number {
  return [position, normal, tone, index].reduce((sum, { byteLength }) => sum + byteLength, 0) / 1024;
}

describe("the world stays quick to launch", () => {
  it.each(Object.keys(WORKSHOPS) as Workshop[])("carves the %s within its budget of bytes and shaded corners", (workshop) => {
    const shaded = vi.spyOn(VoxelShade.prototype, "openness");
    const kit = openWorkshop(workshop);
    expect(shaded.mock.calls.length).toBeLessThan(BUDGET[workshop].shadedCorners);
    expect(kilobytesOf(kit)).toBeLessThan(BUDGET[workshop].kilobytes);
    shaded.mockRestore();
  }, 60_000);

  it("hands the carved bytes to the graphics card as they came, without copying them on the main thread", () => {
    const packed = openWorkshop("town");
    const { geometry } = new Kit(packed);
    expect(geometry.getAttribute("position").array).toBe(packed.position);
    expect(geometry.getIndex()!.array).toBe(packed.index);
  }, 60_000);

  it("places a limited number of props around the office", () => {
    const layout = createMap(3, 2);
    const { plan, garden, shops } = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
    expect(plan.placements.length + garden.placements.length + shops.fittings.flat().length).toBeLessThan(PLACEMENTS);
  });

  it("carves whatever stands outdoors before anybody walks, and the rest on approach", () => {
    const layout = createMap(3, 2);
    const { plan, garden, shops } = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
    const early = new Set((Object.keys(WORKSHOPS) as Workshop[]).flatMap((workshop) => WORKSHOPS[workshop]().map(([name]) => name)));
    const outdoors = [...plan.placements, ...garden.placements, ...raiseBuildings(plan.buildings, 0).flatMap((block) => block.outdoors)];
    expect(outdoors.filter(({ asset }) => !early.has(asset))).toEqual([]);
    const indoors = shops.fittings.flat().map(({ placement }) => placement.asset);
    expect(indoors.filter((asset) => !early.has(asset) && !CARVED_ON_APPROACH.has(asset))).toEqual([]);
  }, 60_000);

  it("grows the blades of the lawn once for all distances", () => {
    const patches = growPatches(1);
    const roots = new Set(patches.map((patch) => patch.getAttribute("root")));
    expect(roots.size).toBe(new Set(GRASS_LEVELS.map(({ steps }) => steps)).size);
    expect([...roots].reduce((sum, { count }) => sum + count, 0)).toBeLessThan(LAWN_CORNERS);
  });
});
