import { expect, it } from "vitest";
import { raiseBuildings } from "./architecture.ts";
import type { Building } from "./plan.ts";
import { openParcel, wrapParcel } from "./parcel.ts";
import { openWorkshop } from "./workshop.ts";

const HOUSE: Building = { kind: "shop", x: 12.3, z: -4.7, rotY: 1.1, w: 9, d: 8, floors: 3, seed: 5, color: 0xb0654a, wall: "brick", style: "canal", roof: "step", sign: 2 };

it("brings the kit and the town back byte for byte", () => {
  for (const goods of [openWorkshop("shops"), openWorkshop("town"), raiseBuildings([HOUSE], 0.1)]) {
    const parcel = wrapParcel<unknown>(goods);
    expect(openParcel(parcel)).toEqual(goods);
    expect(new Uint8Array(wrapParcel(openParcel(parcel)))).toEqual(new Uint8Array(parcel));
  }
});
