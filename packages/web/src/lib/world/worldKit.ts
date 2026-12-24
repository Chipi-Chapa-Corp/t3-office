import { type Parcel, wrapParcel } from "./parcel.ts";
import { type ThinKit, thinKit } from "./thinKit.ts";
import { type Workshop, WORKSHOPS } from "./workshop.ts";

export function kit(): Parcel<ThinKit> {
  return wrapParcel(thinKit((Object.keys(WORKSHOPS) as Workshop[]).flatMap((workshop) => WORKSHOPS[workshop]())));
}
