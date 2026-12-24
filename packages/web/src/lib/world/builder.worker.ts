import { raiseBuildings } from "./architecture.ts";
import type { BuildOrder, RaisedTown, TownOrder } from "./buildOrder.ts";
import { openParcel, wrapParcel } from "./parcel.ts";
import { putOnShelf } from "./shelf.ts";
import { fillKit } from "./fillKit.ts";

function raiseTown(order: string): RaisedTown {
  const { buildings, groundY } = JSON.parse(order) as TownOrder;
  return { order, blocks: raiseBuildings(buildings, groundY) };
}

self.addEventListener("message", ({ data, ports }: MessageEvent<BuildOrder>) => {
  const [desk] = ports as [MessagePort];
  const goods = data.kind === "kit" ? fillKit(openParcel(data.delivery)) : raiseTown(data.order);
  const parcel = wrapParcel<unknown>(goods);
  desk.postMessage(parcel, [parcel]);
  if (data.label) putOnShelf(data.label, wrapParcel(goods)).catch(() => undefined);
});
