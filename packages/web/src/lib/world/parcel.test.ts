import { expect, it } from "vitest";
import { raiseBuildings } from "./architecture.ts";
import type { PackedGeometry } from "./kitFormat.ts";
import { openParcel, wrapParcel } from "./parcel.ts";
import type { Building } from "./plan.ts";
import { openWorkshop } from "./workshop.ts";

const HOUSE: Building = { kind: "shop", x: 12.3, z: -4.7, rotY: 1.1, w: 9, d: 8, floors: 3, seed: 5, color: 0xb0654a, wall: "brick", style: "canal", roof: "step", sign: 2 };

function bytesOf(geometries: readonly Pick<PackedGeometry, "position" | "normal" | "index">[]): Buffer {
  return Buffer.concat(geometries.flatMap(({ position, normal, index }) => [position, normal, index].map(({ buffer, byteOffset, byteLength }) => Buffer.from(buffer, byteOffset, byteLength))));
}

it("brings the kit and the town back byte for byte", () => {
  const goods = { shops: openWorkshop("shops"), blocks: raiseBuildings([HOUSE], 0.1) };
  const parcel = wrapParcel(goods);
  const opened = openParcel(parcel);
  expect(bytesOf(opened.shops.map(([, model]) => model)).equals(bytesOf(goods.shops.map(([, model]) => model)))).toBe(true);
  expect(bytesOf(opened.blocks.map(({ stone }) => stone)).equals(bytesOf(goods.blocks.map(({ stone }) => stone)))).toBe(true);
  expect(Buffer.from(wrapParcel(opened)).equals(Buffer.from(parcel))).toBe(true);
});
