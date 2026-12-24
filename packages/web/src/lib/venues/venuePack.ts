import { type Numbers, toColumns, toRows } from "../columns.ts";
import type { PackedKit } from "../world/kitFormat.ts";
import { openParcel, type Parcel, wrapParcel } from "../world/parcel.ts";
import type { VenuePack } from "./venue.ts";

type Rearrange = <T extends Numbers>(numbers: T, width: number) => T;

function rearranged({ kit, ...pack }: VenuePack, rearrange: Rearrange): VenuePack {
  const { position, normal, tone, index } = kit;
  const numbers: Pick<PackedKit, "position" | "normal" | "tone" | "index"> = {
    position: rearrange(position, 4),
    normal: rearrange(normal, 4),
    tone: rearrange(tone, 4),
    index: rearrange(index, 1),
  };
  return { ...pack, kit: { ...kit, ...numbers } };
}

export const wrapVenue = (pack: VenuePack): Parcel<VenuePack> => wrapParcel(rearranged(pack, toColumns));

export const openVenue = (parcel: Parcel<VenuePack>): VenuePack => rearranged(openParcel(parcel), toRows);
