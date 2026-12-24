import { joinKits } from "./kitFormat.ts";
import { type Parcel, wrapParcel } from "./parcel.ts";
import { type ThinKit, thinKit } from "./thinKit.ts";
import { openWorkshop, type Workshop, WORKSHOPS } from "./workshop.ts";

export function carve(): Parcel<ThinKit> {
  return wrapParcel(thinKit(joinKits((Object.keys(WORKSHOPS) as Workshop[]).map(openWorkshop))));
}
