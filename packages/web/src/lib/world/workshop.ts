import type { Carver } from "./carver.ts";
import { CITY_PROPS } from "./cityProps.ts";
import { FLORA_RECIPES } from "./flora.ts";
import { measure, type PackedKit, type PackedShape, SHADOW_SUFFIX } from "./kitFormat.ts";
import { OFFICE_PROPS } from "./officeProps.ts";
import { PARK_PROPS } from "./parkProps.ts";
import { SHOP_DOOR_PROPS } from "./shopDoorProps.ts";
import { SHOP_PROPS } from "./shopProps.ts";
import { STREET_PROPS } from "./street.ts";
import { carveFleet } from "./vehicles/fleetProps.ts";
import { carveThings } from "../things/catalog.ts";

function carve(recipes: Readonly<Record<string, () => Carver>>): PackedShape[] {
  return Object.entries(recipes).flatMap(([name, make]) => {
    const carver = make();
    const caster = carver.buildCaster();
    const body: PackedShape = [name, carver.build()];
    return caster ? [body, [name + SHADOW_SUFFIX, caster]] : [body];
  });
}

function finish(shapes: readonly PackedShape[]): PackedKit {
  return shapes.map(([name, geometry]) => [name, measure(geometry)]);
}

export const WORKSHOPS = {
  town: () => finish([
    ...carve({ ...OFFICE_PROPS, ...CITY_PROPS, ...PARK_PROPS, ...carveThings() }),
    ...Object.entries(STREET_PROPS).map(([name, make]): PackedShape => [name, make().build()]),
    ...Object.entries(FLORA_RECIPES).map(([name, make]): PackedShape => [name, make()]),
  ]),
  shops: () => finish(carve({ ...SHOP_PROPS, ...SHOP_DOOR_PROPS })),
  fleet: () => finish(carveFleet()),
} as const;

export type Workshop = keyof typeof WORKSHOPS;

export function carveKit(): PackedKit {
  return Object.values(WORKSHOPS).flatMap((open) => open());
}
