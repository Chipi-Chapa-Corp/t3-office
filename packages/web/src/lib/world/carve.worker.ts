import { raiseBuildings } from "./architecture.ts";
import { joinKits, type PackedKit } from "./kitFormat.ts";
import type { CarveJob, CarveWork, RaisedTown, TownOrder } from "./kitOrder.ts";
import { playKit } from "./kitTape.ts";
import { openParcel, type Parcel, wrapParcel } from "./parcel.ts";
import { putOnShelf } from "./shelf.ts";

function receive(helper: MessagePort): Promise<PackedKit> {
  return new Promise((resolve) => {
    helper.onmessage = ({ data }: MessageEvent<Parcel<PackedKit>>) => resolve(openParcel(data));
  });
}

async function joinParts(own: PackedKit, helpers: readonly MessagePort[]): Promise<PackedKit> {
  return joinKits([own, ...(await Promise.all(helpers.map(receive)))]);
}

function raiseTown(order: string): RaisedTown {
  const { buildings, groundY } = JSON.parse(order) as TownOrder;
  return { order, blocks: raiseBuildings(buildings, groundY) };
}

async function carve(work: CarveWork, helpers: readonly MessagePort[]): Promise<unknown> {
  switch (work.kind) {
    case "part":
      return playKit(openParcel(work.tape));
    case "kit":
      return joinParts(playKit(openParcel(work.tape)), helpers);
    case "town":
      return raiseTown(work.order);
  }
}

self.addEventListener("message", async ({ data: { work, label, isLast }, ports }: MessageEvent<CarveJob>) => {
  const [desk, ...helpers] = ports as [MessagePort, ...MessagePort[]];
  const goods = await carve(work, helpers);
  const parcel = wrapParcel(goods);
  desk.postMessage(parcel, [parcel]);
  if (label) await putOnShelf(label, wrapParcel(goods)).catch(() => undefined);
  if (isLast) self.close();
});
