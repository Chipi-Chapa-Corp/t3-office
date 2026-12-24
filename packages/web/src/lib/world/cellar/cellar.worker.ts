import { type PackedKit, joinKits, packModel } from "../kitFormat.ts";
import type { RaisedBlock } from "../architecture.ts";
import { wrapParcel } from "../parcel.ts";
import type { Cellar } from "./cellarPlan.ts";
import { carveCellar } from "./cellarProps.ts";
import { raiseCellar } from "./cellarShell.ts";

export interface FittedCellar {
  readonly shell: RaisedBlock;
  readonly kit: PackedKit;
}

self.addEventListener("message", ({ data: cellar }: MessageEvent<Cellar>) => {
  const kit = joinKits(carveCellar().map(([name, geometry]) => packModel(name, geometry)));
  const parcel = wrapParcel<FittedCellar>({ shell: raiseCellar(cellar), kit });
  self.postMessage(parcel, { transfer: [parcel] });
  self.close();
});
