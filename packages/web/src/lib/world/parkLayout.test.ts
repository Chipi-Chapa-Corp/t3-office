import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { layPark, POND } from "./parkLayout.ts";
import { PERENNIAL_RECIPES } from "./perennials.ts";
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

  it.each(SIZES)("lights its paved walks at night with %i rooms of %i subagents", (rooms, subagents) => {
    const { garden, plan } = settle(rooms, subagents).place;
    const lamps = [...garden.glows, ...plan.glows];
    const steps = garden.walks.filter(({ isMown }) => !isMown).flatMap(({ points }) =>
      points.slice(1).flatMap(([x1, z1], i) => {
        const [x0, z0] = points[i]!;
        const count = Math.ceil(Math.hypot(x1 - x0, z1 - z0));
        return Array.from({ length: count }, (_, k) => [x0 + ((x1 - x0) * k) / count, z0 + ((z1 - z0) * k) / count] as const);
      }),
    );
    const lit = steps.filter(([x, z]) => lamps.some((lamp) => Math.hypot(lamp.x - x, lamp.z - z) < lamp.radius));
    expect(lit.length / steps.length).toBeGreaterThan(0.9);
  });

  it.each(SIZES)("shows a lamp or bulbs in every pool of light with %i rooms of %i subagents", (rooms, subagents) => {
    const { garden, office } = settle(rooms, subagents).place;
    const lights = garden.placements.filter(({ asset }) => ["lamp", "lantern", "parasol", "light_pole", "string_lights"].includes(asset));
    const pools = garden.glows.filter(({ x, z }) => !inQuad(office.patio, x, z));
    expect(pools.length).toBeGreaterThan(10);
    expect(pools.filter((pool) => !lights.some(({ x, z }) => Math.hypot(x - pool.x, z - pool.z) < pool.radius))).toEqual([]);
  });

  it.each(SIZES)("keeps most of the meadow a calm lawn with %i rooms of %i subagents", (rooms, subagents) => {
    const { place } = settle(rooms, subagents);
    const { meadow } = layPark(place.office, place);
    const flowers = place.garden.placements.filter(({ asset }) => asset in PERENNIAL_RECIPES);
    const [across, along] = [Math.floor(meadow.x1 - meadow.x0), Math.floor(meadow.z1 - meadow.z0)];
    const spots = Array.from({ length: across * along }, (_, i) => [meadow.x0 + (i % across) + 0.5, meadow.z0 + Math.floor(i / across) + 0.5] as const);
    const planted = spots.filter(([x, z]) => flowers.some((flower) => Math.hypot(flower.x - x, flower.z - z) < 1));
    expect(flowers.length).toBeGreaterThan(100);
    expect(planted.length / spots.length).toBeLessThan(0.4);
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
