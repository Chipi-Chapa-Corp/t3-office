import { deflateSync } from "node:zlib";
import { expect, it } from "vitest";
import { joinKits, type PackedKit } from "./kitFormat.ts";
import { openParcel } from "./parcel.ts";
import { fillKit } from "./thinKit.ts";
import { openWorkshop, type Workshop, WORKSHOPS } from "./workshop.ts";
import { carve } from "./worldKit.ts";

const KILOBYTES = 1300;

function bytesOf({ position, normal, tone, index }: PackedKit): Buffer {
  return Buffer.concat([position, normal, tone, index].map(({ buffer, byteOffset, byteLength }) => Buffer.from(buffer, byteOffset, byteLength)));
}

it("delivers every model exactly as it was carved, in a small download", () => {
  const carved = joinKits((Object.keys(WORKSHOPS) as Workshop[]).map(openWorkshop));
  const parcel = carve();
  const delivered = fillKit(openParcel(parcel));
  expect(delivered.models).toEqual(carved.models);
  expect(bytesOf(delivered).equals(bytesOf(carved))).toBe(true);
  expect(deflateSync(new Uint8Array(parcel), { level: 9 }).length / 1024).toBeLessThan(KILOBYTES);
}, 60_000);
