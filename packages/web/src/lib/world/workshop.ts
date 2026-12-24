import { CITY_PROPS } from "./cityProps.ts";
import { FLORA_RECIPES } from "./flora.ts";
import { type PackedGeometry, type PackedKit, SHADOW_SUFFIX } from "./kitFormat.ts";
import { OFFICE_PROPS } from "./officeProps.ts";
import { STREET_PROPS } from "./street.ts";

export type Recipes = Record<string, () => PackedGeometry>;

export function carveKit(): PackedKit {
  const kit = new Map<string, PackedGeometry>();
  for (const [name, make] of Object.entries({ ...OFFICE_PROPS, ...CITY_PROPS })) {
    const carver = make();
    kit.set(name, carver.build());
    const caster = carver.buildCaster();
    if (caster) kit.set(name + SHADOW_SUFFIX, caster);
  }
  for (const [name, make] of Object.entries(STREET_PROPS)) kit.set(name, make().build());
  for (const [name, make] of Object.entries(FLORA_RECIPES)) kit.set(name, make());
  return kit;
}
