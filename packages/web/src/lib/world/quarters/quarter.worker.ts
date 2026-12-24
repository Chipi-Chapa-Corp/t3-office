import { wrapParcel } from "../parcel.ts";
import { drawQuarter } from "./quarterBlueprint.ts";
import type { QuarterOrder } from "./orderQuarter.ts";

self.addEventListener("message", ({ data: { name, layout, footprint } }: MessageEvent<QuarterOrder>) => {
  const parcel = wrapParcel(drawQuarter(name, layout, footprint));
  self.postMessage(parcel, { transfer: [parcel] });
  self.close();
});
