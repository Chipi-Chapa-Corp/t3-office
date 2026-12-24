import type { RaisedBlock } from "../../architecture.ts";
import { joinKits, type PackedKit, packModel } from "../../kitFormat.ts";
import { wrapParcel } from "../../parcel.ts";
import type { Building } from "../../plan.ts";
import type { HousePlan } from "../housePlan.ts";
import { carveHallway } from "./hallwayProps.ts";
import { raiseStairwell } from "./stairwell.ts";

export interface HouseOrder {
  readonly building: Building;
  readonly plan: HousePlan;
}

export interface FittedHouse {
  readonly stairwell: RaisedBlock;
  readonly kit: PackedKit;
}

self.addEventListener("message", ({ data: { building, plan } }: MessageEvent<HouseOrder>) => {
  const kit = joinKits(carveHallway().map(([name, geometry]) => packModel(name, geometry)));
  const parcel = wrapParcel<FittedHouse>({ stairwell: raiseStairwell(building, plan), kit });
  self.postMessage(parcel, { transfer: [parcel] });
  self.close();
});
