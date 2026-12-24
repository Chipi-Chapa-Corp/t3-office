import { mkdirSync, writeFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { flatsIn } from "../homes/flats/index.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { stockDesks } from "../things/racks.ts";
import { VENUES } from "../venues/index.ts";
import { standPiece } from "../venues/livingVenue.ts";
import { hallPremisesOf, type Premises, premisesOf } from "../venues/premises.ts";
import type { Recipes, Venue } from "../venues/venue.ts";
import { furnishCellar } from "./cellar/cellarFittings.ts";
import { carveCellar } from "./cellar/cellarProps.ts";
import { type Counted, takeCensus } from "./census.ts";
import { findZones, furnishOffice, OfficePlan } from "./officePlan.ts";
import { inQuad } from "./plan.ts";
import { carveRecipes, joinKits, packModel } from "./kitFormat.ts";
import { MILE_PROPS } from "./quarters/mileProps.ts";
import type { Answer } from "./register.ts";
import { openEverything } from "./testing/kitModels.ts";
import { drawTown, walkInto } from "./testing/openTown.ts";

const modelsOf = import.meta.glob<{ readonly MODELS: Recipes; readonly ANSWERS: Readonly<Record<string, Answer>> }>(["../venues/*/models.ts", "../homes/flats/*/models.ts"]);
const venueOf = import.meta.glob<{ readonly default: Venue }>(["../venues/*/venue.ts", "../homes/flats/*/venue.ts"]);
const FOLDERS = { venues: "../venues", flats: "../homes/flats" } as const;
const kitOf = (recipes: Recipes) => joinKits(carveRecipes(recipes).map(([model, geometry]) => packModel(model, geometry)));
let rows: readonly Counted[];

beforeAll(async () => {
  stubBrowser();
  const layout = { ...createMap(8, 7), quarters: ["the-mile" as const] };
  const place = drawTown(layout);
  for (const quarter of place.quarters) await walkInto(place, quarter);
  const plan = new OfficePlan(layout);
  const { town, open, plan: { garden, walkable, cellar } } = place;
  const isInGarden = ({ x, z }: { readonly x: number; readonly z: number }) => inQuad(garden, x, z);
  const sites = [
    { place: "office", placements: furnishOffice(plan, findZones(plan, []), []).placements, things: stockDesks(layout) },
    { place: "park", placements: town.placements.filter(isInGarden), things: town.outdoorThings.filter(isInGarden) },
    { place: "street", placements: town.placements.filter((prop) => !isInGarden(prop)), things: town.outdoorThings.filter((home) => !isInGarden(home)) },
    ...open.all.filter((ward) => ward !== town).map(({ placements, outdoorThings }) => ({ place: "the mile", placements, things: outdoorThings })),
    ...open.all.flatMap(({ shops }) =>
      shops.list.map((shop, i) => ({
        place: `shop ${shop.trade}`,
        placements: shops.fittings[i]!.map(({ placement }) => placement),
        things: shops.wares.filter(({ x, z }) => shops.roomAt(x, z) === shop),
      })),
    ),
  ];
  const premises = open.all.flatMap(({ shops, buildings }) => [...premisesOf(shops.list), ...hallPremisesOf(shops.halls), ...flatsIn(buildings)]);
  const furnished = premises.map(async ({ name, quarter, stance, room }: Premises) => {
    const folder = `${FOLDERS[quarter]}/${name}`;
    const [{ MODELS, ANSWERS }, { default: venue }] = await Promise.all([modelsOf[`${folder}/models.ts`]!(), venueOf[`${folder}/venue.ts`]!()]);
    const { pieces, moving } = venue.furnish(room);
    const lying = new Set(pieces.map(({ asset }) => asset));
    const placements = [...pieces, ...Object.values(moving).filter(({ asset }) => !lying.has(asset))].map((piece) => standPiece(stance, piece));
    return takeCensus([{ place: `${quarter} ${name}`, placements, things: [] }], kitOf(MODELS), walkable, (model) => ANSWERS[model]!);
  });
  const indoors = joinKits(carveCellar().map(([model, geometry]) => packModel(model, geometry)));
  const own = place.quarters.map(({ standing }) => ({ place: "the mile", placements: standing!.blueprint.own.placements, things: [] }));
  rows = [
    ...takeCensus([{ place: "cellar", placements: furnishCellar(cellar), things: [] }], indoors, walkable),
    ...takeCensus(own, kitOf(MILE_PROPS), walkable),
    ...takeCensus(sites, openEverything(), walkable),
    ...(await Promise.all(furnished)).flat(),
  ];
}, 90_000);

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
