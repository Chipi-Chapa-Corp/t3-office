import { brotliCompressSync, constants } from "node:zlib";
import { expect, it } from "vitest";
import { joinKits, type PackedGeometry } from "./kitFormat.ts";
import { playKit } from "./kitTape.ts";
import { openParcel } from "./parcel.ts";
import { openWorkshop, type Workshop, WORKSHOPS } from "./workshop.ts";
import { fleet, shops, town } from "./worldKit.ts";

const KILOBYTES = 360;

function furthest(at: "position" | "normal" | "tone", { index, [at]: one }: PackedGeometry, { index: otherIndex, [at]: other }: PackedGeometry): number {
  let most = 0;
  for (let i = 0; i < index.length; i += 1) for (let part = 0; part < 4; part += 1) most = Math.max(most, Math.abs(one[index[i]! * 4 + part]! - other[otherIndex[i]! * 4 + part]!));
  return most;
}

it("delivers every model as it was carved, in a small download", () => {
  const carved = joinKits((Object.keys(WORKSHOPS) as Workshop[]).map(openWorkshop));
  const parcels = [town(), shops(), fleet()];
  const delivered = joinKits(parcels.map((parcel) => playKit(openParcel(parcel))));
  expect(delivered.models.map(({ name, start, count }) => ({ name, start, count }))).toEqual(carved.models.map(({ name, start, count }) => ({ name, start, count })));
  expect(furthest("position", carved, delivered)).toBeLessThanOrEqual(1);
  expect(furthest("tone", carved, delivered)).toBeLessThanOrEqual(8);
  expect(parcels.reduce((sum, parcel) => sum + brotliCompressSync(new Uint8Array(parcel), { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length, 0) / 1024).toBeLessThan(KILOBYTES);
}, 60_000);
