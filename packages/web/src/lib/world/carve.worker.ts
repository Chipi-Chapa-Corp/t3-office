import { raiseBuildings } from "./architecture.ts";
import { BUILDER, type CarveJob, type RaisedTown, type TownOrder } from "./kitOrder.ts";
import { wrapParcel } from "./parcel.ts";
import { putOnShelf } from "./shelf.ts";
import { openWorkshop } from "./workshop.ts";

function raiseTown(order: string): RaisedTown {
  const { buildings, groundY } = JSON.parse(order) as TownOrder;
  return { order, blocks: raiseBuildings(buildings, groundY) };
}

self.addEventListener("message", async ({ data: { label, work }, ports: [desk] }: MessageEvent<CarveJob>) => {
  const parcel = wrapParcel("workshop" in work ? openWorkshop(work.workshop) : raiseTown(work.order));
  const kept = label ? putOnShelf(label, parcel) : Promise.resolve();
  desk!.postMessage(parcel, [parcel]);
  await kept.catch(() => undefined);
  if (self.name !== BUILDER) self.close();
});
