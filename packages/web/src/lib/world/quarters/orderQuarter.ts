import type { OfficeLayout, QuarterName } from "@t3-office/protocol";
import { openParcel, type Parcel } from "../parcel.ts";
import type { Footprint } from "../place.ts";
import quarterUrl from "./quarter.worker.ts?worker&url";
import type { QuarterBlueprint } from "./quarterBlueprint.ts";

export interface QuarterOrder {
  readonly name: QuarterName;
  readonly layout: OfficeLayout;
  readonly footprint: Footprint;
}

export function orderQuarter(name: QuarterName, layout: OfficeLayout, footprint: Footprint): Promise<QuarterBlueprint> {
  const worker = new Worker(quarterUrl, { type: "module" });
  return new Promise((resolve, reject) => {
    worker.addEventListener("message", ({ data }: MessageEvent<Parcel<QuarterBlueprint>>) => resolve(openParcel(data)));
    worker.addEventListener("error", ({ message }) => reject(new Error(`The quarter ${name} was not built: ${message}`)));
    worker.postMessage({ name, layout, footprint } satisfies QuarterOrder);
  });
}
