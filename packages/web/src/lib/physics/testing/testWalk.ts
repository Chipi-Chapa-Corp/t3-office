import { setImmediate } from "node:timers/promises";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { getOfficeExteriorBounds, type FurnitureKind, type OfficeLayout, type PlacedFurniture } from "@t3-office/protocol";
import { FURNITURE_CATALOG } from "../../furniture3d.ts";
import { loadModel } from "../../modelLoader.ts";
import { carveRecipes } from "../../world/kitFormat.ts";
import { Kit } from "../../world/kitMesh.ts";
import { MILE_PROPS } from "../../world/quarters/mileProps.ts";
import { carveGeometries, openEverything, wrapGeometry } from "../../world/testing/kitModels.ts";
import { MODELS, stubBrowser } from "./realModels.ts";
import { buildVisibleWorld, extractSolidParts, type SolidParts } from "./visibleWorld.ts";
import { walkEverywhere } from "./walkEverywhere.ts";
import { findOutOfReach } from "./withinReach.ts";

const LOOKOUT_FLOOR = 3.9;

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

export function testWalk(layouts: Readonly<Record<string, OfficeLayout>>): void {
  let parts: SolidParts;

  beforeAll(async () => {
    stubBrowser();
    await Promise.all(MODELS.map((model) => loadModel(model)));
    parts = extractSolidParts(new Map([...carveGeometries(), ...carveRecipes(MILE_PROPS).map(([prop, model]) => [prop, wrapGeometry(model)] as const)]));
  }, 60_000);
  afterEach(() => setImmediate());
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it.each(Object.entries(layouts))("what looks solid is solid, what stops a player is visible, and what answers a hand is within its reach: %s", async (_, layout) => {
    const world = await buildVisibleWorld(layout, furnish(layout), parts);
    const { spots, highest, ...findings } = walkEverywhere(world, layout);
    expect(spots.length).toBeGreaterThan(5000);
    expect(highest).toBeGreaterThan(LOOKOUT_FLOOR);
    expect(findings).toEqual({ cliffs: [], invisibleWalls: [], walkedThrough: [], offTheGround: [] });
    expect(findOutOfReach(spots, layout, world.exterior, new Kit(openEverything()))).toEqual([]);
  }, 180_000);
}
