import { setImmediate } from "node:timers/promises";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { getOfficeExteriorBounds, type FurnitureKind, type OfficeLayout, type PlacedFurniture } from "@t3-office/protocol";
import { FURNITURE_CATALOG } from "../../furniture3d.ts";
import { loadModel } from "../../modelLoader.ts";
import { Kit } from "../../world/kitMesh.ts";
import { carveGeometries, openEverything } from "../../world/testing/kitModels.ts";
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

export function testWalk(name: string, layout: OfficeLayout): void {
  let parts: SolidParts;

  beforeAll(async () => {
    stubBrowser();
    await Promise.all(MODELS.map((model) => loadModel(model)));
    parts = extractSolidParts(carveGeometries());
  }, 60_000);
  afterEach(() => setImmediate());
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it(`what looks solid is solid, what stops a player is visible, and what answers a hand is within its reach: ${name}`, () => {
    const world = buildVisibleWorld(layout, furnish(layout), parts);
    const { spots, highest, ...findings } = walkEverywhere(world, layout);
    expect(spots.length).toBeGreaterThan(5000);
    expect(highest).toBeGreaterThan(LOOKOUT_FLOOR);
    expect(findings).toEqual({ cliffs: [], invisibleWalls: [], walkedThrough: [], offTheGround: [] });
    const [W, H] = [160, 125];
    const map = Array.from({ length: H }, () => Array.from({ length: W }, () => " "));
    for (const collider of world.colliders) for (let row = 0; row < H; row += 1) for (let column = 0; column < W; column += 1) if (Math.abs((48 + column * 0.4) / 0.04 - collider.x) <= Math.max(5, collider.reachX) && Math.abs((55 + row * 0.4) / 0.04 - collider.y) <= Math.max(5, collider.reachY)) map[row]![column] = "o";
    for (const { x, y } of spots) { const [column, row] = [Math.round((x * 0.04 - 48) / 0.4), Math.round((y * 0.04 - 55) / 0.4)]; if (map[row]?.[column] !== undefined) map[row]![column] = "."; }
    for (const found of findOutOfReach(spots, layout, world.exterior, new Kit(openEverything()))) { const at = found.split(" at ")[1]!.split(", ").map(Number); const [column, row] = [Math.round((at[0]! - 48) / 0.4), Math.round((at[2]! - 55) / 0.4)]; if (map[row]?.[column] !== undefined) map[row]![column] = "X"; }
    console.log(`MAP ${name}\n${map.map((row) => `|${row.join("")}|`).join("\n")}`);
    expect(findOutOfReach(spots, layout, world.exterior, new Kit(openEverything()))).toEqual([]);
  }, 90_000);
}
