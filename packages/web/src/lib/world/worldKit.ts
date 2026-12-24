import type { ThinKit } from "./fillKit.ts";
import { type Parcel, wrapParcel } from "./parcel.ts";
import { thinKit } from "./thinKit.ts";
import { type Workshop, WORKSHOPS } from "./workshop.ts";

export function kit(): Parcel<ThinKit> {
  return wrapParcel(thinKit((Object.keys(WORKSHOPS) as Workshop[]).flatMap((workshop) => WORKSHOPS[workshop]())));
}
