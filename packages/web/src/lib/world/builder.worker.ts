import { raiseBuildings } from "./architecture.ts";
import type { BuildOrder, RaisedTown, TownOrder } from "./buildOrder.ts";
import { type KitTape, playKit } from "./kitTape.ts";
import { openParcel, type Parcel, wrapParcel } from "./parcel.ts";
import { putOnShelf } from "./shelf.ts";

function raiseTown(order: string): RaisedTown {
  const { buildings, groundY } = JSON.parse(order) as TownOrder;
  return { order, blocks: raiseBuildings(buildings, groundY) };
}

self.addEventListener("message", ({ data, ports }: MessageEvent<BuildOrder>) => {
  const [desk] = ports as [MessagePort];
  const goods = data.kind === "kit" ? playKit(openParcel(data.tape)) : raiseTown(data.order);
  const parcel = wrapParcel<unknown>(goods);
  desk.postMessage(parcel, [parcel]);
  if (data.label) putOnShelf(data.label, wrapParcel(goods)).catch(() => undefined);
});
