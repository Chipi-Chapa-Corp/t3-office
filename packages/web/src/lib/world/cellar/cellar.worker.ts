import type { RaisedBlock } from "../architecture.ts";
import { wrapParcel } from "../parcel.ts";
import type { Cellar } from "./cellarPlan.ts";
import { raiseCellar } from "./cellarShell.ts";

self.addEventListener("message", ({ data: cellar }: MessageEvent<Cellar>) => {
  const parcel = wrapParcel<RaisedBlock>(raiseCellar(cellar));
  self.postMessage(parcel, { transfer: [parcel] });
  self.close();
});
