import type { Carver } from "./carver.ts";
import { CITY_PROPS } from "./cityProps.ts";
import { FLORA_RECIPES } from "./flora.ts";
import { GUITAR_SHOP_PROPS } from "./guitarShopProps.ts";
import { joinKits, type PackedKit, packModel, SHADOW_SUFFIX } from "./kitFormat.ts";
import { buildModel, type Model } from "./kitTape.ts";
import { OFFICE_PROPS } from "./officeProps.ts";
import { PARK_PROPS } from "./parkProps.ts";
import { SHOP_DOOR_PROPS } from "./shopDoorProps.ts";
import { SHOP_PROPS } from "./shopProps.ts";
import { STREET_PROPS } from "./street.ts";
import { TOWN_PROPS } from "./townProps.ts";
import { carveFleet } from "./vehicles/fleetProps.ts";
import { carveThings } from "../things/catalog.ts";

function carve(recipes: Readonly<Record<string, () => Carver>>): [string, Model][] {
  return Object.entries(recipes).flatMap(([name, make]): [string, Model][] => {
    const carver = make();
    return carver.shadow ? [[name, carver], [name + SHADOW_SUFFIX, carver.shadow]] : [[name, carver]];
  });
}

export const WORKSHOPS = {
  town: () => [
    ...carve({ ...OFFICE_PROPS, ...CITY_PROPS, ...PARK_PROPS, ...TOWN_PROPS, ...carveThings() }),
    ...Object.entries(STREET_PROPS).map(([name, make]): [string, Model] => [name, make().build()]),
    ...Object.entries(FLORA_RECIPES).map(([name, make]): [string, Model] => [name, make()]),
  ],
  shops: () => carve({ ...SHOP_PROPS, ...GUITAR_SHOP_PROPS, ...SHOP_DOOR_PROPS }),
  fleet: carveFleet,
} as const;

export type Workshop = keyof typeof WORKSHOPS;

export function openWorkshop(workshop: Workshop): PackedKit {
  return joinKits(WORKSHOPS[workshop]().map(([name, model]) => packModel(name, buildModel(model))));
}
