import type { Recipes } from "../../venues/venue.ts";
import { KINDS } from "../../things/catalog.ts";
import { carveCellar } from "../cellar/cellarProps.ts";
import { carveRecipes, nearOf, type PackedGeometry } from "../kitFormat.ts";
import { FLEET, HIRED, HIRED_PAINT, TWO_WHEELERS } from "../vehicles/catalog.ts";
import { CARVED_ON_APPROACH, carveNear, carveOnApproach, type Workshop, WORKSHOPS } from "../workshop.ts";

const VENUES = import.meta.glob<{ readonly MODELS: Recipes }>("../../venues/*/models.ts", { eager: true });
const SHOP_PAINT = 0x7f9f8c;
const PAINTS = new Map<string, number>([
  ...Object.values(KINDS).map(({ model, paints }) => [model, paints[0]!] as const),
  ...Object.entries({ ...FLEET, ...TWO_WHEELERS }).map(([model, { paints }]) => [model, paints[0]!] as const),
  ...Object.keys(HIRED).map((model) => [model, HIRED_PAINT] as const),
]);

export interface Exhibit {
  readonly pack: string;
  readonly model: string;
  readonly paint: number;
  readonly geometry: PackedGeometry;
}

type Carved = readonly (readonly [string, PackedGeometry])[];

const exhibit = (pack: string, carved: Carved): Exhibit[] =>
  carved.filter(([model]) => !model.includes("#")).map(([model, geometry]) => ({ pack, model, paint: PAINTS.get(model) ?? SHOP_PAINT, geometry }));

function sharpened(carved: Carved): Carved {
  const near = new Map(carveNear(carved.flatMap(([name, { isSketch }]) => (isSketch ? [name] : []))));
  return carved.map(([name, geometry]) => [name, near.get(nearOf(name)) ?? geometry]);
}

export function carveGallery(isFromAfar: boolean): Exhibit[] {
  const seen = isFromAfar ? (carved: Carved) => carved : sharpened;
  return [
    ...(Object.keys(WORKSHOPS) as Workshop[]).flatMap((workshop) => exhibit(workshop, seen(WORKSHOPS[workshop]()))),
    ...exhibit("rooms", seen(carveOnApproach([...CARVED_ON_APPROACH]))),
    ...exhibit("cellar", carveCellar()),
    ...Object.entries(VENUES).flatMap(([path, { MODELS }]) => exhibit(path.split("/").at(-2)!, carveRecipes(MODELS))),
  ];
}
