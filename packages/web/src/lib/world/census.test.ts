import { mkdirSync, writeFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { type Counted, sum, takeCensus } from "./census.ts";
import { findZones, furnishOffice, OfficePlan } from "./officePlan.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { inQuad } from "./plan.ts";
import { joinKits } from "./kitFormat.ts";
import { openWorkshop } from "./workshop.ts";

let rows: readonly Counted[];

beforeAll(() => {
  stubBrowser();
  const layout = createMap(8, 7);
  const town = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
  const plan = new OfficePlan(layout);
  const { garden, walkable } = town.plan;
  const isInGarden = ({ x, z }: { readonly x: number; readonly z: number }) => inQuad(garden, x, z);
  const sites = [
    { place: "office", placements: furnishOffice(plan, findZones(plan, []), []).placements, things: [] },
    { place: "park", placements: [...town.garden.placements, ...town.plan.placements.filter(isInGarden)], things: town.outdoorThings.filter(isInGarden) },
    { place: "street", placements: town.plan.placements.filter((prop) => !isInGarden(prop)), things: town.outdoorThings.filter((home) => !isInGarden(home)) },
    ...town.shops.list.map((shop, i) => ({
      place: `shop ${shop.trade}`,
      placements: town.shops.fittings[i]!.map(({ placement }) => placement),
      things: town.shops.wares.filter(({ x, z }) => town.shops.roomAt(x, z) === shop),
    })),
  ];
  rows = takeCensus(sites, joinKits([openWorkshop("town"), openWorkshop("shops")]), walkable, () => false);
}, 60_000);

describe("the census of the world", () => {
  it("has an answer for every object a person can reach", () => {
    expect(rows.filter(({ answer }) => answer === undefined)).toEqual([]);
    process.stdout.write(rows.map(({ place, what, on, answer, count }) => `CENSUS|${place}|${what}|${on ?? ""}|${answer}|${count}\n`).join(""));
    const folder = process.env.CENSUS;
    if (!folder) return;
    mkdirSync(folder, { recursive: true });
    writeFileSync(`${folder}/census.json`, JSON.stringify(rows));
    process.stdout.write(`${sum(rows)} pieces\n`);
  });
});
