import type { Carver } from "./carver.ts";
import { CELLAR_PROPS } from "./cellar/cellarSteps.ts";
import { CENTRE_PIECES } from "./centrePieces.ts";
import { CINEMA_PROPS } from "./cinemaProps.ts";
import { CITY_PROPS } from "./cityProps.ts";
import { SHOP_EASTER_EGG_PROPS, TOWN_EASTER_EGG_PROPS } from "./easterEggProps.ts";
import { FLORA_RECIPES } from "./flora.ts";
import { GUITAR_SHOP_PROPS } from "./guitarShopProps.ts";
import { HALLWAY_PROPS } from "./houses/open/hallwayProps.ts";
import { carveRecipes, joinKits, type PackedGeometry, type PackedKit, packModel } from "./kitFormat.ts";
import { OFFICE_PROPS } from "./officeProps.ts";
import { BIRD_PROPS } from "./birdProps.ts";
import { PARK_PROPS } from "./parkProps.ts";
import { SHOP_DOOR_PROPS } from "./shopDoorProps.ts";
import { SHOP_PARTS } from "./shopParts.ts";
import { FACADE_PROPS, SHOP_PROPS } from "./shopProps.ts";
import { STREET_PROPS } from "./street.ts";
import { TOWN_PROPS } from "./townProps.ts";
import { carveFleet } from "./vehicles/fleetProps.ts";
import { carvePigeon } from "../pigeons/pigeonModel.ts";
import { assembleThing, carveThings, KINDS, partsOf } from "../things/catalog.ts";

export const WORKSHOPS = {
  town: () => [
    ...carveRecipes({
      ...OFFICE_PROPS,
      ...CITY_PROPS,
      ...PARK_PROPS,
      ...TOWN_PROPS,
      ...CELLAR_PROPS,
      ...BIRD_PROPS,
      ...carvePigeon(),
      ...FACADE_PROPS,
      ...SHOP_DOOR_PROPS,
      ...TOWN_EASTER_EGG_PROPS,
    }),
    ...Object.entries(STREET_PROPS).map(([name, make]): [string, PackedGeometry] => [name, make().build()]),
  ],
  greenery: () => Object.entries(FLORA_RECIPES).map(([name, make]): [string, PackedGeometry] => [name, make()]),
  fleet: carveFleet,
} as const;

export type Workshop = keyof typeof WORKSHOPS;

<<<<<<< feature/hall-craft
const ON_APPROACH: Readonly<Record<string, () => Carver>> = { ...SHOP_PROPS, ...CINEMA_PROPS, ...CENTRE_PIECES, ...GUITAR_SHOP_PROPS, ...HALLWAY_PROPS, ...SHOP_EASTER_EGG_PROPS, ...carveThings() };
=======
const ON_APPROACH: Readonly<Record<string, () => Carver>> = { ...SHOP_PROPS, ...CINEMA_PROPS, ...CENTRE_PIECES, ...GUITAR_SHOP_PROPS, ...SHOP_EASTER_EGG_PROPS, ...SHOP_PARTS, ...carveThings() };
>>>>>>> origin/main
const IN_PIECES = Object.values(KINDS).filter(({ model }) => !(model in ON_APPROACH));

export const CARVED_ON_APPROACH: ReadonlySet<string> = new Set([...Object.keys(ON_APPROACH), ...IN_PIECES.map(({ model }) => model)]);

const familyOf = (name: string): string => name.split("#")[0]!;

export function carveOnApproach(names: readonly string[]): [string, PackedGeometry][] {
  const wanted = new Set(names.map(familyOf));
  const whole = IN_PIECES.filter(({ model }) => wanted.has(familyOf(model)));
  const needed = new Set([...wanted, ...whole.flatMap(partsOf).map(familyOf)]);
  const carved = carveRecipes(Object.fromEntries(Object.entries(ON_APPROACH).filter(([name]) => needed.has(familyOf(name)))));
  const parts = new Map(carved);
  return [...carved, ...whole.map((spec): [string, PackedGeometry] => [spec.model, assembleThing(spec, parts)])];
}

export const packModels = (carved: readonly (readonly [string, PackedGeometry])[]): PackedKit[] => carved.map(([name, geometry]) => packModel(name, geometry));

export const openWorkshop = (workshop: Workshop): PackedKit => joinKits(packModels(WORKSHOPS[workshop]()));

export function openOnApproach(names: readonly string[]): PackedKit {
  const kit = joinKits(packModels(carveOnApproach(names)));
  const carved = new Set(kit.models.map(({ name }) => name));
  const missing = names.find((name) => !carved.has(name));
  if (missing) throw new Error(`Nobody carves ${missing}`);
  return kit;
}
