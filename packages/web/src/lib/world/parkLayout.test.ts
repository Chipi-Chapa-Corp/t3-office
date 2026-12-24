import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { layPark, POND } from "./parkLayout.ts";
import { inQuad } from "./plan.ts";

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

const SIZES = [0, 1, 2, 3, 4, 6, 8, 11, 15].flatMap((rooms) => [0, 3, 7].map((subagents) => [rooms, subagents] as const));

function settle(rooms: number, subagents: number) {
  const layout = createMap(rooms, subagents);
  const { exteriorFootprint, bounds } = buildOfficeWorld3D(layout);
  return { layout, bounds, place: new Neighbourhood(layout, exteriorFootprint) };
}

describe("the park of the office", () => {
  it.each(SIZES)("keeps its plan with %i rooms of %i subagents", (rooms, subagents) => {
    const { place } = settle(rooms, subagents);
    const { office, garden } = place;
    const { terrace, pond, shore, glade, lookout, walks, lawn } = layPark(office, place);
    expect(garden.placements.filter(({ x, z }) => office.isIndoor(x, z))).toEqual([]);
    if (office.southDoor !== null) expect(inQuad(terrace, office.southDoor, terrace.z0 + 1)).toBe(true);
    expect(pond).not.toBeNull();
    expect(lawn.x1 - lawn.x0).toBeGreaterThan(5);
    const around = Array.from({ length: 16 }, (_, i) => [Math.cos((i / 8) * Math.PI), Math.sin((i / 8) * Math.PI)] as const);
    const banks = around.map(([cos, sin]) => [pond!.x + cos * POND.halfLength * 1.15, pond!.z + sin * POND.halfWidth * 1.15] as const);
    const rims = [shore!, glade, lookout].flatMap(({ x, z, r }) => around.map(([cos, sin]) => [x + cos * r, z + sin * r] as const));
    expect([...banks, ...rims].filter(([x, z]) => office.isIndoor(x, z))).toEqual([]);
    for (const [x, z] of walks.flatMap(({ points }) => points)) expect(office.isIndoor(x, z, 0.6)).toBe(false);
  });

  it("is planned around a bare hall before the first room is known", () => {
    const { janitorRoom, ...bare } = createMap(0, 0);
    expect(janitorRoom).toBeDefined();
    for (const w of [896, 1400, 2600]) {
      const layout = { ...bare, hallwayRect: { ...bare.hallwayRect, w }, newRoomDoor: { ...bare.newRoomDoor, rect: { ...bare.newRoomDoor.rect, x: bare.hallwayRect.x + w + 28 } } };
      const place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
      expect(place.garden.placements.length).toBeGreaterThan(300);
      expect(place.garden.placements.filter(({ x, z }) => place.office.isIndoor(x, z))).toEqual([]);
    }
  });

  it("is laid out again when a new room takes its ground, and stays when nothing changed", () => {
    const { place } = settle(2, 3);
    const grown = createMap(3, 3);
    const office = buildOfficeWorld3D(grown);
    const next = Neighbourhood.around(grown, place.footprint, { ...office.bounds, ...settle(2, 3).bounds }, place);
    expect(next.garden.placements.filter(({ x, z }) => next.office.isIndoor(x, z))).toEqual([]);
    expect(next.office.rooms.length).toBe(place.office.rooms.length + 1);
    expect(Neighbourhood.around(grown, next.footprint, settle(2, 3).bounds, next)).toBe(next);
  });
});
