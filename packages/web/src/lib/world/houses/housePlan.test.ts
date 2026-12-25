import { getOfficeFootprint, WORLD_SCALE } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { ColliderField } from "../../colliderField.ts";
import { resolveCircleCollisions } from "../../collisions.ts";
import { createMap } from "../../physics/testing/officeMap.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { planCity } from "../cityPlan.ts";
import { type Foothold, Floors, GROUND_FLOOR } from "../floors.ts";
import { BLOCK_Y } from "../levels.ts";
import { frameCity } from "../place.ts";
import { type Address, type Building, overlaps, type Quad, toLocalSpot, toWorldSpot, UNPAINTED } from "../plan.ts";
import { planQuarter } from "../quarters/quarterBlueprint.ts";
import { floorHouse, layStairs } from "./houseFloors.ts";
import { surveyLots } from "./house.ts";
import { planYard } from "./yard.ts";
import { fenceYardStair, fitsYardStair, planYardStair } from "./yardStair.ts";
import { type HousePlan, planHouse, THICK } from "./housePlan.ts";
import type { Tenants } from "./open/addresses.ts";
import { wallsOf } from "./open/houseWalls.ts";
import { OpenHouse } from "./open/openHouses.ts";

const STRIDE = 0.1;
const EASY_RISER = 0.19;
const FILES: Readonly<Record<Address, { readonly name: string; readonly file: string }>> = { second_hand: { name: "SECOND_HAND", file: "./open/secondHand.generated.ts" }, south_street_63: { name: "SOUTH_STREET_63", file: "./open/southStreet63.generated.ts" } };
const inset = ({ x0, x1, z0, z1 }: Quad) => ({ x0: x0 + 0.01, x1: x1 - 0.01, z0: z0 + 0.01, z1: z1 - 0.01 });

interface Planned {
  readonly building: Building;
  readonly plan: HousePlan;
  readonly name: string;
}

function planAll(rooms: readonly [number, number]): Planned[] {
  const layout = createMap(...rooms);
  const frame = frameCity(layout, getOfficeFootprint(layout));
  const isOpen = ({ address }: Building) => address !== null;
  const isHouse = ({ kind }: Building) => kind === "shop";
  return ([[planCity(frame, UNPAINTED), isHouse], [planQuarter("the-mile", frame, UNPAINTED), isOpen]] as const).flatMap(([{ buildings }, isPicked]) => {
    const lots = surveyLots(buildings);
    return buildings.filter(isPicked).flatMap((building) => {
      const plan = planHouse(building, lots.get(building)!);
      return plan ? [{ building, plan, name: `${building.style} ${building.seed}` }] : [];
    });
  });
}

const all = planAll([8, 7]);
const letTo = ({ flats }: HousePlan): Tenants => Object.fromEntries(flats.map(({ id }) => [id, "tram_driver" as const]));

function reach({ building, plan }: Planned, tenants: Tenants): { readonly flats: readonly string[]; readonly highest: number } {
  const floors = new Floors([floorHouse(building, plan)], () => BLOCK_Y);
  const walls = new ColliderField(wallsOf(building, plan, tenants));
  const isFromYard = plan.stair.from === "yard";
  const start: Foothold = { ...(isFromYard ? toWorldSpot(building, 0, -building.d - 2.4) : toWorldSpot(building, plan.stair.entry.x, 1.4)), floor: GROUND_FLOOR };
  const keyOf = (at: Foothold) => {
    const { across, out } = toLocalSpot(building, at.x, at.z);
    return `${Math.round(across / STRIDE)}:${Math.round(out / STRIDE)}:${Math.round(floors.riseOf(at, 0))}`;
  };
  const seen = new Set([keyOf(start)]);
  const queue = [start];
  const flats = new Set<string>();
  let highest = 0;
  for (const at of queue) {
    const { across, out } = toLocalSpot(building, at.x, at.z);
    const rise = floors.riseOf(at, 0);
    highest = Math.max(highest, rise);
    for (const { id, parts } of plan.flats) {
      if (parts.some(({ x0, x1, z0, z1, storey }) => across > x0 && across < x1 && out > z0 && out < z1 && Math.abs(plan.storeys[storey]!.y - rise) < 0.05)) flats.add(id);
    }
    for (const [dx, dz] of [[STRIDE, 0], [-STRIDE, 0], [0, STRIDE], [0, -STRIDE]] as const) {
      if (out + dz > 2 || out + dz < -building.d - 2.6 || Math.abs(across + dx) > building.w / 2 + (isFromYard ? 0.8 : 0)) continue;
      const wish = toWorldSpot(building, across + dx, out + dz);
      const [x, y] = [wish.x / WORLD_SCALE, wish.z / WORLD_SCALE];
      const free = resolveCircleCollisions(x, y, PLAYER_COLLISION_RADIUS, walls.around(x, y), rise);
      const next = floors.walk(at, { x: free.x * WORLD_SCALE, z: free.y * WORLD_SCALE }, 0);
      const key = keyOf(next);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return { flats: [...flats].toSorted(), highest };
}

function climbAlongTheRail({ building, plan }: Planned, from: number): number {
  const { stair, storeys } = plan;
  const stairs = layStairs(stair);
  const middleOf = ({ x0, x1 }: Quad) => (x0 + x1) / 2;
  const [up, down] = [middleOf(stairs.up), middleOf(stairs.down)];
  const ahead = stair.from === "street" ? 1 : -1;
  const floors = new Floors([floorHouse(building, plan)], () => BLOCK_Y);
  const walls = new ColliderField(wallsOf(building, plan, {}));
  const low = storeys[stair.lowest]!.y;
  const half = (low + storeys[stair.lowest + 1]!.y) / 2;
  const start = toWorldSpot(building, up + (down - up) * from, (stairs.turn.z0 + stairs.turn.z1) / 2);
  let at: Foothold = { ...start, floor: floors.under(start.x, BLOCK_Y + half, start.z, 0).floor };
  const heading = toWorldSpot({ x: 0, z: 0, rotY: building.rotY }, Math.sign(up - down) * STRIDE * 0.4, ahead * STRIDE);
  for (let step = 0; step < 60; step += 1) {
    const [x, y] = [(at.x + heading.x) / WORLD_SCALE, (at.z + heading.z) / WORLD_SCALE];
    const free = resolveCircleCollisions(x, y, PLAYER_COLLISION_RADIUS, walls.around(x, y), floors.riseOf(at, 0));
    at = floors.walk(at, { x: free.x * WORLD_SCALE, z: free.y * WORLD_SCALE }, 0);
  }
  return floors.riseOf(at, 0) - half;
}

describe("the plan of a house", () => {
  it("covers a good part of the town, of every way to live", () => {
    expect(all.length).toBeGreaterThan(40);
    expect(new Set(all.map(({ building }) => building.style)).size).toBeGreaterThan(4);
  });

  it("keeps rooms and stairwell apart and inside the outer walls", () => {
    for (const { building: { w, d }, plan: { stair, flats }, name } of all) {
      const rooms = flats.flatMap(({ parts }) => parts).filter((part) => !stair.halls.includes(part));
      for (const [i, part] of rooms.entries()) {
        expect(part.x0 >= THICK.party - w / 2 - 0.001 && part.x1 <= w / 2 - THICK.party + 0.001 && part.z0 >= -d && part.z1 <= 0, name).toBe(true);
        for (const other of [...rooms.slice(i + 1), ...stair.halls]) if (other.storey === part.storey) expect(overlaps(inset(part), inset(other)), name).toBe(false);
      }
    }
  });

  it("gives every flat daylight and every window to one room", () => {
    for (const { plan: { stair, flats }, name } of all) {
      for (const { id, windows, bays } of flats) expect(windows.length + bays.length, `${name} ${id}`).toBeGreaterThan(0);
      const owned = [...flats.flatMap(({ windows }) => windows), ...stair.windows];
      expect(new Set(owned).size, name).toBeGreaterThanOrEqual(owned.length - stair.windows.length);
    }
  });

  it("has stairs one can climb", () => {
    for (const { plan: { storeys, stair }, name } of all) for (const [i, { y, height }] of storeys.entries()) {
      expect(height, name).toBeGreaterThan(2.2);
      if (i > stair.lowest) expect((y - storeys[i - 1]!.y) / 16, name).toBeLessThan(EASY_RISER);
    }
  });

  const fromStreet = all.filter(({ plan }) => plan.stair.from === "street");
  const fromYard = all.filter(({ plan, building }) => plan.stair.from === "yard" && fitsYardStair(building));
  const picked = [...new Set(fromStreet.map(({ building }) => building.style))].map((style) => fromStreet.find(({ building }) => building.style === style)!);

  it.each(picked)("lets you walk from the street into every flat: $name", (house) => {
    expect(reach(house, letTo(house.plan)).flats).toEqual(house.plan.flats.map(({ id }) => id).toSorted());
  }, 60_000);

  it.each(fromYard.toSorted((a, b) => a.building.w - b.building.w).filter((_, i, { length }) => i === 0 || i === length - 1))("lets you walk up the iron stair from the yard into every flat above a shop: $name", (house) => {
    expect(reach(house, letTo(house.plan)).flats).toEqual(house.plan.flats.map(({ id }) => id).toSorted());
  }, 60_000);

  it("keeps the iron stair easy, and the back door of the shop free below it", () => {
    expect(fromYard.length).toBeGreaterThan(5);
    for (const { building, name } of fromYard) {
      const { door } = planYard(building);
      const stair = planYardStair(building);
      expect(stair.riser, name).toBeLessThan(EASY_RISER);
      const low = fenceYardStair(stair).filter(({ x0, x1, bottom }) => bottom < 2 && x1 > -door.x - door.w / 2 && x0 < -door.x + door.w / 2);
      expect(low, name).toEqual([]);
    }
  });
});

describe("a house with an address", () => {
  const open = all.filter(({ building }) => building.address);

  it("stands in the town once, however large the office is, and keeps its plan", () => {
    const known = JSON.stringify(open.map(({ plan }) => plan));
    for (const rooms of [[0, 0], [2, 1], [20, 19]] as const) expect(JSON.stringify(planAll(rooms).filter(({ building }) => building.address).map(({ plan }) => plan))).toBe(known);
    expect(open.map(({ building }) => building.address).toSorted()).toEqual(Object.keys(FILES).toSorted());
  });

  it.each(open)("comes to the visitor without being planned again (vitest -u writes it down): $building.address", async ({ building, plan }) => {
    const { name, file } = FILES[building.address!];
    const written = JSON.stringify(plan, (_, value: unknown) => (typeof value === "number" ? Math.round(value * 10_000) / 10_000 : value));
    await expect(`import type { HousePlan } from "../housePlan.ts";\n\nexport const ${name}: HousePlan = ${written};\n`).toMatchFileSnapshot(file);
  });

  it("has its own number at the door, between those of its neighbours", () => {
    const layout = createMap(2, 1);
    const { buildings } = planCity(frameCity(layout, getOfficeFootprint(layout)), UNPAINTED);
    const lots = [...surveyLots(buildings)];
    const at = lots.findIndex(([building]) => building.address === "south_street_63");
    expect(lots.slice(at - 1, at + 2).map(([, { number }]) => number)).toEqual([61, 63, 65]);
    expect(new Set(lots.map(([, { number }]) => number)).size).toBe(lots.length);
    expect(lots.every(([, { number }]) => number > 0 && number % 2 === 1)).toBe(true);
  });

  it("gives every flat in South Street 63 a bay to the street, and nobody a window to the yard", () => {
    const { flats, stair } = open.find(({ building }) => building.address === "south_street_63")!.plan;
    expect(flats.map(({ id, bays }) => [id, bays.length])).toEqual([["0b", 1], ["1b", 1], ["2b", 1]]);
    for (const { z } of [...flats.flatMap(({ windows }) => windows), ...stair.windows]) expect(z).toBeGreaterThan(-1);
  });

  it.each(open.filter(({ plan }) => plan.stair.lowest === 0))("is cut open only around the stairs until you step into a flat: $building.address", ({ building, plan }) => {
    const house = new OpenHouse(building, plan, letTo(plan));
    const { stair, flats, storeys } = plan;
    for (const { parts: [part], door } of flats) {
      const { storey } = door;
      const cutAt = (across: number, out: number) => {
        const { x, z } = toWorldSpot(building, across, out);
        const { halfWidth, back, canopy, ...room } = house.roomAt(x, z, storey);
        return { ...toLocalSpot(building, room.x, room.z), halfWidth, back, canopy };
      };
      const stairs = cutAt((stair.x0 + stair.x1) / 2, stair.z1 - 0.3);
      expect([stairs.across - stairs.halfWidth, stairs.across + stairs.halfWidth]).toEqual([expect.closeTo(stair.x0), expect.closeTo(stair.x1)]);
      expect(stairs.out + stairs.back).toBeCloseTo(stair.z0);
      if (storey > 0) expect(stairs.out + stairs.canopy).toBeLessThan(stair.z1 + 0.5);
      const flat = cutAt((part!.x0 + part!.x1) / 2, (part!.z0 + part!.z1) / 2);
      expect(flat.halfWidth).toBeCloseTo(building.w / 2 - THICK.party);
      expect(house.roomAt(building.x, building.z, storey).y).toBeCloseTo(BLOCK_Y + storeys[storey]!.y);
    }
  });

  it.each(open)("does not hold you at the turn of the stairs when you hug the rail: $building.address", (house) => {
    const [first, second] = house.plan.storeys.slice(house.plan.stair.lowest);
    for (const from of [0.75, 0.8, 0.9, 1]) expect(climbAlongTheRail(house, from), `from ${from}`).toBeCloseTo((second!.y - first!.y) / 2);
  });

  it.each(open)("lets you up to the top landing, but not through the doors of flats nobody lives in: $building.address", (house) => {
    const { flats, highest } = reach(house, {});
    expect(flats).toEqual([]);
    expect(highest).toBeCloseTo(house.plan.storeys.at(-1)!.y);
  }, 60_000);
});
