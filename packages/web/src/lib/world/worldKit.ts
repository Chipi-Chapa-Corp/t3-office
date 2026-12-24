import { type KitTape, recordKit } from "./kitTape.ts";
import { type Parcel, wrapParcel } from "./parcel.ts";
import { type Workshop, WORKSHOPS } from "./workshop.ts";

export function bake(): Parcel<KitTape> {
  return wrapParcel(recordKit((Object.keys(WORKSHOPS) as Workshop[]).flatMap((workshop) => WORKSHOPS[workshop]())));
}
