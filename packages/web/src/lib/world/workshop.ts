import { type Carver, inDetail } from "./carver.ts";
import { CELLAR_ROOM_PROPS } from "./cellar/cellarProps.ts";
import { CELLAR_PROPS } from "./cellar/cellarSteps.ts";
import { CENTRE_PIECES } from "./centrePieces.ts";
import { CINEMA_PROPS } from "./cinemaProps.ts";
import { CITY_PROPS } from "./cityProps.ts";
import { SHOP_EASTER_EGG_PROPS, TOWN_EASTER_EGG_PROPS } from "./easterEggProps.ts";
import { FLORA_RECIPES } from "./flora.ts";
import { FLORIST_PROPS } from "./floristProps.ts";
import { GUITAR_SHOP_PROPS } from "./guitarShopProps.ts";
import { HALLWAY_PROPS } from "./houses/open/hallwayProps.ts";
import { YARD_PROPS } from "./houses/open/yardProps.ts";
import { carveRecipes, familyOf, joinKits, LEVEL_SUFFIXES, NEAR_SUFFIX, nearOf, type PackedGeometry, type PackedKit, packModel, SHADOW_SUFFIX } from "./kitFormat.ts";
import { OFFICE_PROPS } from "./officeProps.ts";
import { BIRD_PROPS } from "./birdProps.ts";
import { PARK_PROPS } from "./parkProps.ts";
import { SHOP_DOOR_PROPS } from "./shopDoorProps.ts";
import { SHOP_PARTS } from "./shopParts.ts";
import { FACADE_PROPS, SHOP_PROPS } from "./shopProps.ts";
import { STREET_PROPS } from "./street.ts";
import { TOWN_PROPS } from "./townProps.ts";
import { TRAIN_PROPS } from "./trainTable.ts";
import { VAKHTER_PROPS } from "./vakhterProps.ts";
import { carveFleet } from "./vehicles/fleetProps.ts";
import { carvePigeon } from "../pigeons/pigeonModel.ts";
import { carvePot, POT } from "../venues/pottery/making.ts";
import { assembleThing, carveThings, KINDS, partsOf } from "../things/catalog.ts";

export const FOR_AFAR = [SHADOW_SUFFIX, ...LEVEL_SUFFIXES] as const;

type RecipeBook = Readonly<Record<string, () => Carver>>;

const OUTDOORS: RecipeBook = {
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
};

export const WORKSHOPS = {
  town: () => [
    ...sketches(OUTDOORS, Object.keys(OUTDOORS)),
    ...Object.entries(STREET_PROPS).map(([name, make]): [string, PackedGeometry] => [name, make().build()]),
  ],
  greenery: () => Object.entries(FLORA_RECIPES).map(([name, make]): [string, PackedGeometry] => [name, make()]),
  fleet: carveFleet,
} as const;

export type Workshop = keyof typeof WORKSHOPS;

const ON_APPROACH: RecipeBook = { ...SHOP_PROPS, ...CELLAR_ROOM_PROPS, ...CINEMA_PROPS, ...CENTRE_PIECES, ...GUITAR_SHOP_PROPS, ...FLORIST_PROPS, ...TRAIN_PROPS, ...HALLWAY_PROPS, ...VAKHTER_PROPS, ...YARD_PROPS, ...SHOP_EASTER_EGG_PROPS, ...SHOP_PARTS, ...carveThings() };
const IN_PIECES = Object.values(KINDS).filter(({ model }) => !(model in ON_APPROACH));

export const CARVED_ON_APPROACH: ReadonlySet<string> = new Set([...Object.keys(ON_APPROACH), ...IN_PIECES.map(({ model }) => model)]);

function carve(book: RecipeBook, names: readonly string[]): [string, PackedGeometry][] {
  const wanted = new Set(names.map(familyOf));
  const whole = IN_PIECES.filter(({ model }) => wanted.has(familyOf(model)));
  const needed = new Set([...wanted, ...whole.flatMap(partsOf).map(familyOf)]);
  const carved = carveRecipes(Object.fromEntries(Object.entries(book).filter(([name]) => needed.has(familyOf(name)))));
  const parts = new Map(carved);
  return [...carved, ...whole.map((spec): [string, PackedGeometry] => [spec.model, assembleThing(spec, parts)])];
}

const sketches = (book: RecipeBook, names: readonly string[]): [string, PackedGeometry][] =>
  carve(book, names).map(([name, geometry]) => [name, { ...geometry, isSketch: true }]);

const turnPots = (names: readonly string[]): [string, PackedGeometry][] => names.filter((name) => name.startsWith(`${POT}-`)).map((name) => [name, carvePot(name)]);

export const carveOnApproach = (names: readonly string[]): [string, PackedGeometry][] => [...sketches(ON_APPROACH, names), ...turnPots(names)];

export const carveNear = (names: readonly string[]): [string, PackedGeometry][] =>
  inDetail(() => carve({ ...OUTDOORS, ...ON_APPROACH }, names)).flatMap(([name, geometry]) => (FOR_AFAR.some((suffix) => name.endsWith(suffix)) ? [] : [[nearOf(name), geometry]]));

export const packModels = (carved: readonly (readonly [string, PackedGeometry])[]): PackedKit[] => carved.map(([name, geometry]) => packModel(name, geometry));

export const openWorkshop = (workshop: Workshop): PackedKit => joinKits(packModels(WORKSHOPS[workshop]()));

const isNear = (name: string): boolean => name.includes(NEAR_SUFFIX);

export function openOnApproach(names: readonly string[]): PackedKit {
  const kit = joinKits(packModels([...carveOnApproach(names.filter((name) => !isNear(name))), ...carveNear(names.filter(isNear))]));
  const carved = new Set(kit.models.map(({ name }) => name));
  const missing = names.find((name) => !carved.has(name));
  if (missing) throw new Error(`Nobody carves ${missing}`);
  return kit;
}
