import { raiseBuildings } from "./architecture.ts";
import { joinKits, type PackedKit } from "./kitFormat.ts";
import { type CarveJob, HELPERS, type RaisedTown, type TownOrder } from "./kitOrder.ts";
import { openParcel, type Parcel, wrapParcel } from "./parcel.ts";
import { putOnShelf } from "./shelf.ts";
import { openWorkshop, type Workshop } from "./workshop.ts";

function callHelper(workshop: Workshop): Promise<PackedKit> {
  const helper = new Worker(self.location.href, { type: "module", name: workshop });
  return new Promise((resolve) => {
    helper.onmessage = ({ data }: MessageEvent<Parcel<PackedKit>>) => resolve(openParcel(data));
    helper.onerror = ({ message }) => reportError(new Error(`The ${workshop} workshop failed: ${message}`));
  });
}

async function carveKit(): Promise<PackedKit> {
  const helped = HELPERS.map(callHelper);
  const own = openWorkshop("town");
  return joinKits([own, ...(await Promise.all(helped))]);
}

function raiseTown(order: string): RaisedTown {
  const { buildings, groundY } = JSON.parse(order) as TownOrder;
  return { order, blocks: raiseBuildings(buildings, groundY) };
}

const workshop = HELPERS.find((name) => name === self.name);
if (workshop) {
  const parcel = wrapParcel(openWorkshop(workshop));
  postMessage(parcel, { transfer: [parcel] });
  self.close();
}

self.addEventListener("message", async ({ data: { label, order }, ports: [desk] }: MessageEvent<CarveJob>) => {
  const parcel = wrapParcel<unknown>(order === null ? await carveKit() : raiseTown(order));
  if (label) putOnShelf(label, parcel).catch(() => undefined);
  desk!.postMessage(parcel, [parcel]);
});
