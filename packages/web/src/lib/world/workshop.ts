import type { Carver } from "./carver.ts";
import { CENTRE_PIECES } from "./centrePieces.ts";
import { CINEMA_PROPS } from "./cinemaProps.ts";
import { CITY_PROPS } from "./cityProps.ts";
import { SHOP_EASTER_EGG_PROPS, TOWN_EASTER_EGG_PROPS } from "./easterEggProps.ts";
import { FLORA_RECIPES } from "./flora.ts";
import { GUITAR_SHOP_PROPS } from "./guitarShopProps.ts";
import { joinKits, type PackedGeometry, type PackedKit, packModel, SHADOW_SUFFIX } from "./kitFormat.ts";
import { OFFICE_PROPS } from "./officeProps.ts";
import { BIRD_PROPS } from "./birdProps.ts";
import { PARK_PROPS } from "./parkProps.ts";
import { SHOP_DOOR_PROPS } from "./shopDoorProps.ts";
import { SHOP_PROPS } from "./shopProps.ts";
import { STREET_PROPS } from "./street.ts";
import { TOWN_PROPS } from "./townProps.ts";
import { carveFleet } from "./vehicles/fleetProps.ts";
import { carvePigeon } from "../pigeons/pigeonModel.ts";
import { carveThings } from "../things/catalog.ts";
import { carvePlushes } from "../things/kinds/plush.ts";

function carve(recipes: Readonly<Record<string, () => Carver>>): [string, PackedGeometry][] {
  return Object.entries(recipes).flatMap(([name, make]) => {
    const carver = make();
    const caster = carver.buildCaster();
    const body: [string, PackedGeometry] = [name, carver.build()];
    return caster ? [body, [name + SHADOW_SUFFIX, caster]] : [body];
  });
}

export const WORKSHOPS = {
  town: () => [
    ...carve({ ...OFFICE_PROPS, ...CITY_PROPS, ...PARK_PROPS, ...BIRD_PROPS, ...TOWN_PROPS, ...carveThings(), ...carvePigeon() }),
    ...Object.entries(STREET_PROPS).map(([name, make]): [string, PackedGeometry] => [name, make().build()]),
    ...Object.entries(FLORA_RECIPES).map(([name, make]): [string, PackedGeometry] => [name, make()]),
  ],
  shops: () => carve({ ...SHOP_PROPS, ...CINEMA_PROPS, ...CENTRE_PIECES, ...GUITAR_SHOP_PROPS, ...SHOP_DOOR_PROPS, ...TOWN_EASTER_EGG_PROPS, ...SHOP_EASTER_EGG_PROPS, ...carvePlushes() }),
  fleet: carveFleet,
} as const;

export type Workshop = keyof typeof WORKSHOPS;

export function carveModels(workshop: Workshop): PackedKit[] {
  return WORKSHOPS[workshop]().map(([name, geometry]) => packModel(name, geometry));
}

export function openWorkshop(workshop: Workshop): PackedKit {
  return joinKits(carveModels(workshop));
}
