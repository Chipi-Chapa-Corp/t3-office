import { raiseBuildings } from "./architecture.ts";
import type { BuildOrder, RaisedTown, TownOrder } from "./buildOrder.ts";
import { openParcel, type Parcel, wrapParcel } from "./parcel.ts";
import { putOnShelf } from "./shelf.ts";
import { fillKit, type ThinKit } from "./thinKit.ts";

async function unpackKit(delivery: ArrayBuffer, desk: MessagePort): Promise<void> {
  const parcel: Parcel<ThinKit> = await new Response(new Blob([delivery]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer();
  const kit = fillKit(openParcel(parcel));
  desk.postMessage(kit, [kit.position.buffer, kit.normal.buffer, kit.tone.buffer, kit.index.buffer]);
}

async function raiseTown(order: string, label: string | null, desk: MessagePort): Promise<void> {
  const { buildings, groundY } = JSON.parse(order) as TownOrder;
  const town: RaisedTown = { order, blocks: raiseBuildings(buildings, groundY) };
  const parcel = wrapParcel(town);
  desk.postMessage(parcel, [parcel]);
  if (label) await putOnShelf(label, wrapParcel(town)).catch(() => undefined);
}

self.addEventListener("message", ({ data, ports }: MessageEvent<BuildOrder>) => {
  const [desk] = ports as [MessagePort];
  const work = data.kind === "kit" ? unpackKit(data.delivery, desk) : raiseTown(data.order, data.label, desk);
  work.catch(reportError);
});
