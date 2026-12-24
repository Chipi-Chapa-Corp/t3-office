import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { GRASS_LEVELS, growPatches } from "./grass.ts";
import type { PackedKit } from "./kitFormat.ts";
import { Kit } from "./kitMesh.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { VoxelShade } from "./voxelShade.ts";
import { openWorkshop, type Workshop, WORKSHOPS } from "./workshop.ts";

const BUDGET = {
  town: { kilobytes: 3200, shadedCorners: 74_000 },
  greenery: { kilobytes: 1800, shadedCorners: 1000 },
  shops: { kilobytes: 2900, shadedCorners: 85_000 },
  fleet: { kilobytes: 3300, shadedCorners: 90_000 },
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
    const packed = openWorkshop("shops");
    const { geometry } = new Kit(packed);
    expect(geometry.getAttribute("position").array).toBe(packed.position);
    expect(geometry.getIndex()!.array).toBe(packed.index);
  }, 60_000);

  it("places a limited number of props around the office", () => {
    const layout = createMap(3, 2);
    const { plan, garden, shops } = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
    expect(plan.placements.length + garden.placements.length + shops.fittings.flat().length).toBeLessThan(PLACEMENTS);
  });

  it("grows the blades of the lawn once for all distances", () => {
    const patches = growPatches(1);
    const roots = new Set(patches.map((patch) => patch.getAttribute("root")));
    expect(roots.size).toBe(new Set(GRASS_LEVELS.map(({ steps }) => steps)).size);
    expect([...roots].reduce((sum, { count }) => sum + count, 0)).toBeLessThan(LAWN_CORNERS);
  });
});
