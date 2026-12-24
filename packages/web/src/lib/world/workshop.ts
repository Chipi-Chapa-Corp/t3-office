import { CELLAR_PROPS } from "./cellar/cellarSteps.ts";
import { CENTRE_PIECES } from "./centrePieces.ts";
import { CINEMA_PROPS } from "./cinemaProps.ts";
import { CITY_PROPS } from "./cityProps.ts";
import { SHOP_EASTER_EGG_PROPS, TOWN_EASTER_EGG_PROPS } from "./easterEggProps.ts";
import { FLORA_RECIPES } from "./flora.ts";
import { GUITAR_SHOP_PROPS } from "./guitarShopProps.ts";
import { carveRecipes, joinKits, type PackedGeometry, type PackedKit, packModel } from "./kitFormat.ts";
import { OFFICE_PROPS } from "./officeProps.ts";
import { BIRD_PROPS } from "./birdProps.ts";
import { PARK_PROPS } from "./parkProps.ts";
import { SHOP_DOOR_PROPS } from "./shopDoorProps.ts";
import { SHOP_PARTS } from "./shopParts.ts";
import { SHOP_PROPS } from "./shopProps.ts";
import { STREET_PROPS } from "./street.ts";
import { TOWN_PROPS } from "./townProps.ts";
import { carveFleet } from "./vehicles/fleetProps.ts";
import { carvePigeon } from "../pigeons/pigeonModel.ts";
import { assembleThings, carveShopThings, carveTownThings } from "../things/catalog.ts";

export const WORKSHOPS = {
  town: () => [
    ...carveRecipes({ ...OFFICE_PROPS, ...CITY_PROPS, ...PARK_PROPS, ...TOWN_PROPS, ...CELLAR_PROPS, ...BIRD_PROPS, ...carvePigeon() }),
    ...assembleThings(carveRecipes(carveTownThings())),
    ...Object.entries(STREET_PROPS).map(([name, make]): [string, PackedGeometry] => [name, make().build()]),
  ],
  greenery: () => Object.entries(FLORA_RECIPES).map(([name, make]): [string, PackedGeometry] => [name, make()]),
  shops: () => carveRecipes({ ...SHOP_PROPS, ...SHOP_PARTS, ...CINEMA_PROPS, ...CENTRE_PIECES, ...GUITAR_SHOP_PROPS, ...SHOP_DOOR_PROPS, ...TOWN_EASTER_EGG_PROPS, ...SHOP_EASTER_EGG_PROPS, ...carveShopThings() }),
  fleet: carveFleet,
} as const;

export type Workshop = keyof typeof WORKSHOPS;

export function carveModels(workshop: Workshop): PackedKit[] {
  return WORKSHOPS[workshop]().map(([name, geometry]) => packModel(name, geometry));
}

export function openWorkshop(workshop: Workshop): PackedKit {
  return joinKits(carveModels(workshop));
}
