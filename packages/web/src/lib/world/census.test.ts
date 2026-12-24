import { mkdirSync, writeFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { stockDesks } from "../things/racks.ts";
import { VENUES } from "../venues/index.ts";
import { standPiece } from "../venues/livingVenue.ts";
import { roomOf } from "../venues/premises.ts";
import type { Recipes, Venue } from "../venues/venue.ts";
import { furnishCellar } from "./cellar/cellarFittings.ts";
import { carveCellar } from "./cellar/cellarProps.ts";
import { type Counted, takeCensus } from "./census.ts";
import { findZones, furnishOffice, OfficePlan } from "./officePlan.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { inQuad } from "./plan.ts";
import { carveRecipes, joinKits, packModel } from "./kitFormat.ts";
import type { Answer } from "./register.ts";
import { openWorkshop } from "./workshop.ts";

const modelsOf = import.meta.glob<{ readonly MODELS: Recipes; readonly ANSWERS: Readonly<Record<string, Answer>> }>("../venues/*/models.ts");
const venueOf = import.meta.glob<{ readonly default: Venue }>("../venues/*/venue.ts");
let rows: readonly Counted[];

beforeAll(async () => {
  stubBrowser();
  const layout = createMap(8, 7);
  const town = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
  const plan = new OfficePlan(layout);
  const { garden, walkable } = town.plan;
  const isInGarden = ({ x, z }: { readonly x: number; readonly z: number }) => inQuad(garden, x, z);
  const sites = [
    { place: "office", placements: furnishOffice(plan, findZones(plan, []), []).placements, things: stockDesks(layout) },
    { place: "park", placements: [...town.garden.placements, ...town.plan.placements.filter(isInGarden)], things: town.outdoorThings.filter(isInGarden) },
    { place: "street", placements: town.plan.placements.filter((prop) => !isInGarden(prop)), things: town.outdoorThings.filter((home) => !isInGarden(home)) },
    ...town.shops.list.map((shop, i) => ({
      place: `shop ${shop.trade}`,
      placements: town.shops.fittings[i]!.map(({ placement }) => placement),
      things: town.shops.wares.filter(({ x, z }) => town.shops.roomAt(x, z) === shop),
    })),
  ];
  const venues = await Promise.all(VENUES.map(async ({ name, trade }) => {
    const [{ MODELS, ANSWERS }, { default: venue }] = await Promise.all([modelsOf[`../venues/${name}/models.ts`]!(), venueOf[`../venues/${name}/venue.ts`]!()]);
    const rooms = town.shops.list.filter((shop) => shop.trade === trade).map((shop) => {
      const { pieces, moving } = venue.furnish(roomOf(shop));
      return { place: `shop ${trade}`, placements: [...pieces, ...Object.values(moving)].map((piece) => standPiece(shop, piece)), things: [] };
    });
    return takeCensus(rooms, joinKits(carveRecipes(MODELS).map(([model, geometry]) => packModel(model, geometry))), walkable, (model) => ANSWERS?.[model]!, "owes take");
  }));
  const cellar = { place: "cellar", placements: furnishCellar(town.plan.cellar), things: [] };
  rows = [...takeCensus([cellar], joinKits(carveCellar().map(([model, geometry]) => packModel(model, geometry))), walkable), ...takeCensus(sites, joinKits([openWorkshop("town"), openWorkshop("greenery"), openWorkshop("shops")]), walkable), ...venues.flat()];
}, 60_000);

describe("the census of the world", () => {
  it.each(VENUES)("has an answer for every model of the venue $name, in the venue's own models.ts", async ({ name }) => {
    const { MODELS, ANSWERS } = await modelsOf[`../venues/${name}/models.ts`]!();
    expect(ANSWERS, "export const ANSWERS = {...} satisfies Readonly<Record<keyof typeof MODELS, Answer>>").toBeDefined();
    expect(Object.keys(MODELS).filter((model) => !(model in ANSWERS))).toEqual([]);
  });

  it("has an answer for every object a person can reach", () => {
    expect(rows.filter(({ answer }) => answer === undefined)).toEqual([]);
    const folder = process.env.CENSUS;
    if (!folder) return;
    mkdirSync(folder, { recursive: true });
    writeFileSync(`${folder}/census.json`, JSON.stringify(rows));
  });
});
