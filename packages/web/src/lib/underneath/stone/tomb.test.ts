import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../../office3dBuilder.ts";
import { createMap } from "../../physics/testing/officeMap.ts";
import { stubBrowser } from "../../physics/testing/realModels.ts";
import { Neighbourhood } from "../../world/neighbourhood.ts";
import { inQuad, type Placement, toLocalSpot, toWorldSpot } from "../../world/plan.ts";
import { THE_GRAVE } from "./grave.ts";
import { LID, TOMB } from "./sizes.ts";

let place: Neighbourhood;
let stone: Placement;

beforeAll(() => {
  stubBrowser();
  const layout = createMap(3, 3);
  place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
  stone = place.plan.placements.filter(({ asset }) => asset === "headstone")[THE_GRAVE]!;
}, 60_000);
afterAll(() => void vi.unstubAllGlobals());

describe("the tomb in the churchyard", () => {
  const front = TOMB.fromStone + TOMB.length / 2 + LID.slide + 0.05;

  it("stands on the lawn with its lid open", () => {
    const lawn = place.plan.lawns.find((quad) => inQuad(quad, stone.x, stone.z))!;
    for (const across of [-LID.width / 2, LID.width / 2]) for (const out of [0, front]) {
      const { x, z } = toWorldSpot(stone, across, out);
      expect(inQuad(lawn, x, z), `${across} ${out}: ${x} ${z} in ${JSON.stringify(lawn)}`).toBe(true);
    }
  });

  it("has nothing growing or standing in it", () => {
    const inTheWay = place.plan.placements.filter((prop) => {
      if (prop === stone) return false;
      const { across, out } = toLocalSpot(stone, prop.x, prop.z);
      return Math.abs(across) < LID.width / 2 + 0.25 && out > 0.1 && out < front + 0.2;
    });
    expect(inTheWay.map(({ asset, x, z }) => [asset, x, z])).toEqual([]);
  });
});
