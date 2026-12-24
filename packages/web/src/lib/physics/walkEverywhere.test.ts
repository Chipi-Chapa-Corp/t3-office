import { setImmediate } from "node:timers/promises";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getOfficeExteriorBounds, type FurnitureKind, type OfficeLayout, type PlacedFurniture } from "@t3-office/protocol";
import { FURNITURE_CATALOG } from "../furniture3d.ts";
import { loadModel } from "../modelLoader.ts";
import { createMap } from "./testing/officeMap.ts";
import { listModelFiles, stubBrowser } from "./testing/realModels.ts";
import { carveKit } from "../world/workshop.ts";
import { unpackKit } from "../world/kit.ts";
import { buildVisibleWorld, extractSolidParts, type SolidParts } from "./testing/visibleWorld.ts";
import { walkEverywhere } from "./testing/walkEverywhere.ts";

let parts: SolidParts;

beforeAll(async () => {
  stubBrowser();
  await Promise.all(listModelFiles().map((model) => loadModel(model)));
  parts = extractSolidParts(unpackKit(carveKit()));
}, 60_000);
afterEach(() => setImmediate());
afterAll(() => {
  vi.unstubAllGlobals();
});

function furnish(layout: OfficeLayout): PlacedFurniture[] {
  const bounds = getOfficeExteriorBounds(layout);
  const hall = layout.hallwayRect;
  const spots = [
    { y: hall.y + hall.h * 0.42, x: hall.x + 420, kinds: FURNITURE_CATALOG.slice(0, 4) },
    { y: bounds.y + bounds.h * 0.86, x: bounds.x + 900, kinds: FURNITURE_CATALOG.slice(4) },
  ];
  return spots.flatMap(({ x, y, kinds }, row) =>
    kinds.map(({ kind }: { readonly kind: FurnitureKind }, i) => ({
      id: `${row}-${i}`,
      kind,
      x: x + (i % 7) * 110,
      y: y + Math.floor(i / 7) * 90,
      rotation: (i * Math.PI) / 5,
      lit: false,
    })),
  );
}

describe("what looks solid is solid, and what stops a player is visible", () => {
  it.each([
    ["empty office", createMap(0, 0)],
    ["3 rooms", createMap(3, 3)],
    ["8 rooms", createMap(8, 7)],
  ] as const)("%s", (_name, layout) => {
    const { reached, ...findings } = walkEverywhere(buildVisibleWorld(layout, furnish(layout), parts), layout);
    expect(reached).toBeGreaterThan(5000);
    expect(findings).toEqual({ invisibleWalls: [], walkedThrough: [], offTheGround: [] });
  }, 90_000);
});
