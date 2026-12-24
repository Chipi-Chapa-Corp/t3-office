import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { raiseBuildings } from "./architecture.ts";
import { MASONRY_UNIT } from "./masonry.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { heightOf } from "./site.ts";

const ORNAMENT = 4;
const TOWER_TOP = 14;

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

it("packs every building of the city where the plan puts it", () => {
  const layout = createMap(8, 7);
  const { buildings } = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint).plan;
  for (const building of buildings) {
    const [{ x, z, stone }] = raiseBuildings([building], 0) as [ReturnType<typeof raiseBuildings>[number]];
    const [cos, sin] = [Math.cos(building.rotY), Math.sin(building.rotY)];
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < stone.position.length; i += 4) {
      const [dx, dz] = [x + stone.position[i]! * MASONRY_UNIT - building.x, z + stone.position[i + 2]! * MASONRY_UNIT - building.z];
      [dx * cos - dz * sin, stone.position[i + 1]! * MASONRY_UNIT, dx * sin + dz * cos].forEach((value, axis) => {
        low[axis] = Math.min(low[axis]!, value);
        high[axis] = Math.max(high[axis]!, value);
      });
    }
    const name = `${building.kind} at ${building.x.toFixed(1)}, ${building.z.toFixed(1)}`;
    expect(low[0], name).toBeGreaterThan(-building.w / 2 - ORNAMENT);
    expect(high[0], name).toBeLessThan(building.w / 2 + ORNAMENT);
    expect(low[1], name).toBeGreaterThan(-0.01);
    expect(high[1], name).toBeGreaterThan(heightOf(building) * 0.6);
    expect(high[1], name).toBeLessThan(heightOf(building) + TOWER_TOP);
    expect(low[2], name).toBeGreaterThan(-building.d - ORNAMENT);
    expect(high[2], name).toBeLessThan(ORNAMENT);
  }
});
