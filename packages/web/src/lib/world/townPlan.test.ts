import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeNavGrid, WORLD_SCALE } from "@t3-office/protocol";
import { loadModel } from "../modelLoader.ts";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { MODELS, stubBrowser } from "../physics/testing/realModels.ts";
import { EDGE_MARGIN, PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import { venueOf } from "../venues/index.ts";
import { ACCENTS } from "./accents.ts";
import { SIGNS } from "./houseRow.ts";
import type { RoadGate } from "./cityPlan.ts";
import { ROAD_Y } from "./levels.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { frameCity } from "./place.ts";
import { hasShop } from "./shopPlan.ts";
import { measureOverlap, type Spot } from "./testing/footprints.ts";
import { walkFrom } from "./testing/walkFrom.ts";
import { LAMP } from "./townPlan.ts";
import { boundsOf, type Building, type BuildingKind, inQuad, overlaps, padded, type Quad, toWorldSpot, UNPAINTED } from "./plan.ts";
import { planQuarter } from "./quarters/quarterBlueprint.ts";

const TOUCHING = 0.12;
const ARM_REACH = 1.6;
const CLEAR_OF_VIEW = 15;
const BESIDE_ROAD = 14;
const BESIDE_GATE = 6;
const SPANS_THE_ROAD: ReadonlySet<BuildingKind> = new Set(["gate", "skybridge"]);
const LANDMARKS: ReadonlySet<BuildingKind> = new Set(["gate", "church", "water_tower", "skybridge", "barn"]);
const EDGE = EDGE_MARGIN * WORLD_SCALE;
const USED_ON_FOOT: ReadonlySet<string> = new Set(["bench", "cafe_set", "picnic_table", "bike_rack", "bus_stop", "poster_column", "fountain", "bandstand", "telescope", "stall_fruit", "stall_craft", "stall_flowers", "stall_bread"]);

beforeAll(async () => {
  stubBrowser();
  await Promise.all(MODELS.map((model) => loadModel(model)));
}, 60_000);
afterAll(() => {
  vi.unstubAllGlobals();
});

function cornersOf({ x, z, rotY, w, d }: Pick<Building, "x" | "z" | "rotY" | "w" | "d">): Spot[] {
  const [cos, sin] = [Math.cos(rotY), Math.sin(rotY)];
  return ([[-w / 2, 0], [w / 2, 0], [w / 2, -d], [-w / 2, -d]] as const).map(([u, v]) => [x + u * cos + v * sin, z - u * sin + v * cos]);
}

describe.each([["a new office", 0], ["three rooms", 3], ["eight rooms", 8]] as const)("the town around %s", (_name, rooms) => {
  const layout = createMap(rooms, 7);
  let place: Neighbourhood;
  let skyline: readonly Building[];
  beforeAll(() => {
    const footprint = buildOfficeWorld3D(layout).exteriorFootprint;
    place = new Neighbourhood(layout, footprint);
    skyline = [...place.plan.buildings, ...layout.quarters.flatMap((name) => planQuarter(name, frameCity(layout, footprint), UNPAINTED).buildings)];
  });

  const outwardAt = ({ axis, at }: Pick<RoadGate, "axis" | "at">) => (at > (axis === "x" ? place.pickupRoad.kerbX : place.pickupRoad.slotZ[0]!) ? 1 : -1);

  it("has no building inside another or on a road", () => {
    const { buildings, roads } = place.plan;
    const shapes = buildings.map((building) => ({ building, corners: cornersOf(building) }));
    const streets = roads.map(({ x0, x1, z0, z1 }: Quad): Spot[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    const clashes = shapes.flatMap(({ building, corners }, i) => [
      ...shapes.slice(i + 1).filter((other) => measureOverlap(corners, other.corners) > TOUCHING).map((other) => `${building.kind} and ${other.building.kind} at ${building.x.toFixed(1)}, ${building.z.toFixed(1)}`),
      ...(SPANS_THE_ROAD.has(building.kind) ? [] : streets).filter((street) => measureOverlap(corners, street) > 0).map(() => `${building.kind} on a road at ${building.x.toFixed(1)}, ${building.z.toFixed(1)}`),
    ]);
    expect(clashes).toEqual([]);
  });

  it("leaves dark between the street lamps, and lights nothing without one", () => {
    const lamps = place.plan.placements.filter(({ asset }) => asset === "lamp");
    const doubled = lamps.flatMap((a, i) => lamps.slice(i + 1).filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < LAMP.radius * 1.39).map((b) => `${a.x.toFixed(1)}, ${a.z.toFixed(1)} and ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`));
    expect(lamps.length).toBeGreaterThan(70);
    expect(doubled).toEqual([]);
    const pools = place.plan.glows.filter(({ radius }) => radius === LAMP.radius);
    expect(pools.filter((pool) => !lamps.some(({ x, z }) => x === pool.x && z === pool.z))).toEqual([]);
  });

  it("has a shop of every trade, in the old town or in a quarter", () => {
    const inTown = new Set(place.shops.list.filter(({ x, z }) => inQuad(place.plan.walkable, x, z)).map(({ trade }) => trade));
    const inQuarters = new Set(skyline.filter((building) => !place.plan.buildings.includes(building) && hasShop(building)).map(({ sign }) => SIGNS[sign]));
    expect(SIGNS.filter((trade) => !venueOf(trade)?.hall && !inTown.has(trade) && !inQuarters.has(trade))).toEqual([]);
  });

  it("has no shop the edge of the town cuts through", () => {
    const { x0, x1, z0, z1 } = place.plan.walkable;
    const cut = place.shops.list.filter((shop) => {
      const room = boundsOf(shop, [-shop.halfWidth, shop.halfWidth], [shop.back, 1]);
      const isInside = room.x0 > x0 + EDGE && room.x1 < x1 - EDGE && room.z0 > z0 + EDGE && room.z1 < z1 - EDGE;
      const isOutside = room.x0 > x1 || room.x1 < x0 || room.z0 > z1 || room.z1 < z0;
      return !isInside && !isOutside;
    });
    expect(cut.map(({ trade, x, z }) => `${trade} at ${x.toFixed(1)}, ${z.toFixed(1)}`)).toEqual([]);
  });

  it("keeps the roads and the delivery bays clear of street furniture", () => {
    const { placements } = place.plan;
    expect(placements.filter(({ y }) => y === ROAD_Y).map(({ asset, x, z }) => `${asset} at ${x.toFixed(1)}, ${z.toFixed(1)}`)).toEqual([]);
  });

  it("ends the view down every long street with something tall beside the road", () => {
    const { placements, gates } = place.plan;
    const tall = [...skyline.filter(({ kind }) => LANDMARKS.has(kind)), ...placements.filter(({ asset }) => asset === "windmill")];
    const plain = gates.filter(({ axis, at, from, to }) => {
      const outward = outwardAt({ axis, at });
      return !tall.some(({ x, z }) => {
        const [along, aside] = axis === "x" ? [x, z] : [z, x];
        return (along - at) * outward > -BESIDE_GATE && Math.abs(aside - (from + to) / 2) < BESIDE_ROAD;
      });
    });
    expect(plain.map(({ axis, at }) => `${axis} ${at.toFixed(1)}`)).toEqual([]);
  });

  it("keeps the tall accents of the skyline out of the view down every long street", () => {
    const { gates } = place.plan;
    const accents = skyline.filter(({ kind }) => kind in ACCENTS);
    const views = gates.map(({ axis, at, from, to }): Quad => {
      const [near, far] = outwardAt({ axis, at }) > 0 ? [at, Infinity] : [-Infinity, at];
      return padded(axis === "x" ? { x0: near, x1: far, z0: from, z1: to } : { x0: from, x1: to, z0: near, z1: far }, CLEAR_OF_VIEW);
    });
    expect(accents.length).toBe(Object.keys(ACCENTS).length);
    expect(accents.filter((b) => views.some((view) => overlaps(boundsOf(b, [-b.w / 2, b.w / 2], [-b.d, 0]), view))).map(({ kind }) => kind)).toEqual([]);
  });

  it("lets a walker reach every seat and stall and step into every shop from the kerb of the office", () => {
    const { plan, pickupRoad, town, shops } = place;
    const canReach = walkFrom(buildOfficeNavGrid(layout, [], { includeExterior: true, outdoorColliders: town.colliders, cellSize: 4, agentRadius: PLAYER_COLLISION_RADIUS }), pickupRoad.kerbX + 0.5, pickupRoad.slotZ[0]!);
    const things = plan.placements.filter(({ asset, x, z }) => USED_ON_FOOT.has(asset) && inQuad(plan.walkable, x, z, -1));
    const doors = shops.list.map((shop) => ({ trade: shop.trade, pavement: toWorldSpot(shop, shop.doorX, 1), room: toWorldSpot(shop, shop.doorX, -1.4) })).filter(({ pavement }) => inQuad(plan.walkable, pavement.x, pavement.z, -1));
    const stranded = things.filter(({ asset, x, z }) => !canReach(x, z, asset === "fountain" || asset === "bandstand" ? 3.4 : ARM_REACH)).map(({ asset, x, z }) => `${asset} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    const shut = doors.filter(({ room }) => !canReach(room.x, room.z, 0.3)).map(({ trade, room }) => `${trade} at ${room.x.toFixed(1)}, ${room.z.toFixed(1)}`);
    expect(things.length).toBeGreaterThan(40);
    expect(doors.length).toBeGreaterThan(20);
    expect([...stranded, ...shut]).toEqual([]);
  });
});
