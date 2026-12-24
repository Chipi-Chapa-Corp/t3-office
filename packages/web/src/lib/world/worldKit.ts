import { type KitTape, recordKit } from "./kitTape.ts";
import { type Parcel, wrapParcel } from "./parcel.ts";
import { type Workshop, WORKSHOPS } from "./workshop.ts";

function bake(workshop: Workshop): Parcel<KitTape> {
  return wrapParcel(recordKit(WORKSHOPS[workshop]()));
}

export const town = () => bake("town");
export const shops = () => bake("shops");
export const fleet = () => bake("fleet");
