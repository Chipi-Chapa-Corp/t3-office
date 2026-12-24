import { raiseBuildings } from "./architecture.ts";
import { joinKits, type PackedKit } from "./kitFormat.ts";
import type { CarveJob, RaisedTown, TownOrder } from "./kitOrder.ts";
import { openParcel, type Parcel, wrapParcel } from "./parcel.ts";
import { putOnShelf } from "./shelf.ts";
import { carveModels, openWorkshop } from "./workshop.ts";

function receive(helper: MessagePort): Promise<PackedKit> {
  return new Promise((resolve) => {
    helper.onmessage = ({ data }: MessageEvent<Parcel<PackedKit>>) => resolve(openParcel(data));
  });
}

async function carveKit(helpers: readonly MessagePort[]): Promise<PackedKit> {
  const helped = helpers.map(receive);
  const own = carveModels("town");
  return joinKits([...own, ...(await Promise.all(helped))]);
}

function raiseTown(order: string): RaisedTown {
  const { buildings, groundY } = JSON.parse(order) as TownOrder;
  return { order, blocks: raiseBuildings(buildings, groundY) };
}

function send(desk: MessagePort, goods: unknown, label: string | null): void {
  const parcel = wrapParcel(goods);
  desk.postMessage(parcel, [parcel]);
  if (label) putOnShelf(label, wrapParcel(goods)).catch(() => undefined);
}

self.addEventListener("message", async ({ data: job, ports }: MessageEvent<CarveJob>) => {
  const [desk, ...helpers] = ports as [MessagePort, ...MessagePort[]];
  switch (job.kind) {
    case "workshop":
      send(desk, openWorkshop(job.workshop), null);
      self.close();
      return;
    case "kit":
      send(desk, await carveKit(helpers), job.label);
      return;
    case "town":
      send(desk, raiseTown(job.order), job.label);
  }
});
