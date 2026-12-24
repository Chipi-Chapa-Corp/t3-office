import { getOfficeFootprint } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { createMap } from "../../physics/testing/officeMap.ts";
import { Floors, GROUND_FLOOR, type Foothold } from "../floors.ts";
import { BLOCK_Y } from "../levels.ts";
import { planPlace } from "../place.ts";
import { overlaps, type Quad, toLocalSpot, toWorldSpot } from "../plan.ts";
import { floorHouse } from "./houseFloors.ts";
import { surveyLots } from "./house.ts";
import { type HousePlan, planHouse, THICK } from "./housePlan.ts";

const STRIDE = 0.1;
const EASY_RISER = 0.19;
const inset = ({ x0, x1, z0, z1 }: Quad) => ({ x0: x0 + 0.01, x1: x1 - 0.01, z0: z0 + 0.01, z1: z1 - 0.01 });

function planAll() {
  const layout = createMap(8, 7);
  const { buildings } = planPlace(layout, getOfficeFootprint(layout)).plan;
  const lots = surveyLots(buildings);
  return buildings.filter(({ kind }) => kind === "shop").flatMap((building) => {
    const plan = planHouse(building, lots.get(building)!);
    return plan ? [{ building, plan, name: `${building.style} ${building.seed}` }] : [];
  });
}

function doorsReached({ building, plan }: { readonly building: Parameters<typeof floorHouse>[0]; readonly plan: HousePlan }): readonly string[] {
  const floors = new Floors([floorHouse(building, plan)], () => BLOCK_Y);
  const start: Foothold = { ...toWorldSpot(building, plan.stair.entry.x, 1.4), floor: GROUND_FLOOR };
  const keyOf = (at: Foothold) => {
    const { across, out } = toLocalSpot(building, at.x, at.z);
    return `${Math.round(across / STRIDE)}:${Math.round(out / STRIDE)}:${Math.round(floors.riseOf(at, 0))}`;
  };
  const seen = new Set([keyOf(start)]);
  const queue = [start];
  const reached = new Set<string>();
  for (const at of queue) {
    const { across, out } = toLocalSpot(building, at.x, at.z);
    const rise = floors.riseOf(at, 0);
    for (const { id, parts } of plan.flats) {
      if (parts.some(({ x0, x1, z0, z1, storey }) => across > x0 && across < x1 && out > z0 && out < z1 && Math.abs(plan.storeys[storey]!.y - rise) < 0.05 && !plan.stair.halls.some((hall) => hall.storey === storey && hall.x0 === x0 && hall.z0 === z0))) reached.add(id);
    }
    for (const [dx, dz] of [[STRIDE, 0], [-STRIDE, 0], [0, STRIDE], [0, -STRIDE]] as const) {
      const [toAcross, toOut] = [across + dx, out + dz];
      if (toOut > 2) continue;
      const next = floors.walk(at, toWorldSpot(building, toAcross, toOut), 0);
      const key = keyOf(next);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return [...reached].toSorted();
}

describe("the plan of a house", () => {
  const all = planAll();

  it("covers a good part of the town, of every way to live", () => {
    expect(all.length).toBeGreaterThan(40);
    expect(new Set(all.map(({ building }) => building.style)).size).toBeGreaterThan(4);
    const t0 = performance.now(); planAll(); const t1 = performance.now();
    console.log("ALLMS", t1 - t0, all.length);
    for (const { building: { x, z, rotY, w, d, floors, seed, style, sign, roof }, plan } of all) console.log("HOUSE", style, seed, sign, roof, floors, [x, z, rotY, w, d].map((v) => v.toFixed(2)).join(" "), plan.stair.from, plan.flats.map(({ id, bays, windows }) => `${id}:${windows.length}w${bays.length}b`).join(","));
    console.log("PLAN", JSON.stringify(all.find(({ building }) => building.seed === 95094)?.plan));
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
      for (const { id, windows } of flats) expect(windows.length, `${name} ${id}`).toBeGreaterThan(0);
      const owned = [...flats.flatMap(({ windows }) => windows), ...stair.windows];
      expect(new Set(owned).size, name).toBeGreaterThanOrEqual(owned.length - stair.windows.length);
    }
  });

  it("has stairs one can climb", () => {
    for (const { plan: { storeys }, name } of all) for (const [i, { y, height }] of storeys.entries()) {
      expect(height, name).toBeGreaterThan(2.2);
      if (i > 0) expect((y - storeys[i - 1]!.y) / 16, name).toBeLessThan(EASY_RISER);
    }
  });

  it("lets you walk from the street into every flat", () => {
    const fromStreet = all.filter(({ plan }) => plan.stair.from === "street");
    const picked = [...new Set(fromStreet.map(({ building }) => building.style))].map((style) => fromStreet.find(({ building }) => building.style === style)!);
    for (const house of picked) expect(doorsReached(house), house.name).toEqual(house.plan.flats.map(({ id }) => id).toSorted());
  }, 60_000);
});
