import type { Recipes, VenuePack } from "../src/lib/venues/venue.ts";
import { type Parcel, wrapParcel } from "../src/lib/world/parcel.ts";
import { packProps } from "../src/lib/world/propPack.ts";

export function bakeVenue(recipes: Recipes): Parcel<VenuePack> {
  return wrapParcel(packProps(recipes));
}
