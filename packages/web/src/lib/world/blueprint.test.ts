import { getOfficeFootprint } from "@t3-office/protocol";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { drawBlueprint } from "./blueprint.ts";
import { openParcel, wrapParcel } from "./parcel.ts";

const layout = createMap(5, 3);
const footprint = getOfficeFootprint(layout);

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

it("comes back from another thread or an earlier visit exactly as it was drawn", () => {
  const drawn = drawBlueprint(layout, footprint);
  const kept = openParcel(wrapParcel(drawn));
  expect(kept.ground).toEqual(drawn.ground);
  expect(JSON.stringify(kept)).toBe(JSON.stringify(drawn));
});

it("depends on nothing but the outline it is kept under", () => {
  const renamed = {
    ...layout,
    zones: [],
    rooms: layout.rooms.map((room) => ({ ...room, title: "Another", ownerName: "Somebody", status: "failed" as const, hostEnabled: !room.hostEnabled, unlocked: !room.unlocked })),
  };
  expect(drawBlueprint(renamed, footprint)).toEqual(drawBlueprint(layout, footprint));
  const grown = createMap(6, 3);
  expect(drawBlueprint(grown, getOfficeFootprint(grown)).outline).not.toBe(drawBlueprint(layout, footprint).outline);
});

it("is ordered for the same ground the office is then built on", () => {
  for (const rooms of [0, 1, 4, 9]) {
    const office = createMap(rooms, 2);
    expect(buildOfficeWorld3D(office).exteriorFootprint).toMatchObject(getOfficeFootprint(office));
  }
});
