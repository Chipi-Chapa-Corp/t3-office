import { distanceToCollider, isTownSeat, WORLD_SCALE } from "@t3-office/protocol";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { inQuad } from "./plan.ts";
import { TownSeats } from "./seats.ts";
import { type SolidProp, WORLD_SOLIDS } from "./solids.generated.ts";

const DIRECTIONS = Array.from({ length: 16 }, (_, i) => (i / 8) * Math.PI);
const STEPS_BACK = [0.5, 0.75, 1, 1.25];
const SURROUNDINGS = 2.5;

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

describe("seats of the town", () => {
  const seatsOf = (asset: string) => new TownSeats([{ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1 }]);

  it.each(["bench", "picnic_table", "log_seat", "sitting_steps", "bleacher", "swing", "sofa_set", "cellar_sofa", "armchair", "barber_chair", "cinema_seats"] as const satisfies readonly SolidProp[])("carry the sitter on a %s, neither above it nor inside it", (asset) => {
    const seats = seatsOf(asset).all;
    expect(seats.length).toBeGreaterThan(0);
    for (const { x, z, floor, height } of seats) {
      const under = WORLD_SOLIDS[asset].filter((solid) => Math.hypot(Math.max(0, Math.abs(x - solid.x) - solid.halfW), Math.max(0, Math.abs(z - solid.z) - solid.halfD)) <= solid.round);
      expect(Math.abs(Math.max(...under.map(({ top }) => top)) - floor - height!), `${asset} at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBeLessThan(0.07);
    }
  });

  it.each([[0, 0], [3, 3], [8, 7]])("can all be reached on foot, outdoors and in the shops, around an office of %i rooms", (rooms, subagents) => {
    const layout = createMap(rooms, subagents);
    const place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
    const seats = place.town.seats.all.filter(({ x, z }) => inQuad(place.plan.walkable, x, z));
    expect(seats.length).toBeGreaterThan(60);
    expect(seats.every(({ id }) => isTownSeat(id))).toBe(true);
    const outOfReach = seats.filter(({ id, x, z, floor }) => {
      const near = place.town.colliders.filter((collider) => distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE < SURROUNDINGS);
      return !STEPS_BACK.some((away) => DIRECTIONS.some((angle) => {
        const [fromX, fromZ] = [x - Math.sin(angle) * away, z - Math.cos(angle) * away];
        return near.every((collider) => distanceToCollider(collider, fromX / WORLD_SCALE, fromZ / WORLD_SCALE) >= PLAYER_COLLISION_RADIUS) && place.seatNear(fromX, fromZ, angle, (other) => other !== id, floor)?.id === id;
      }));
    });
    expect(outOfReach.map(({ id }) => id)).toEqual([]);
  });

  it("cannot be taken through a wall or a window", () => {
    const layout = createMap(3, 3);
    const place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
    const inShops = place.town.seats.all.filter(({ x, z }) => place.shops.roomAt(x, z));
    expect(inShops.length).toBeGreaterThan(10);
    for (const { x, z } of inShops) for (const angle of DIRECTIONS) {
      const [fromX, fromZ] = [x - Math.sin(angle) * 1.3, z - Math.cos(angle) * 1.3];
      const seat = place.seatNear(fromX, fromZ, angle, () => false);
      if (seat) expect(place.shops.roomAt(seat.x, seat.z)).toBe(place.shops.roomAt(fromX, fromZ));
    }
  });

  it("offer the next seat when the nearest is taken, and none out of reach", () => {
    const bench = seatsOf("bench");
    const taken = new Set<string>();
    const sitDown = () => {
      const seat = bench.nearest(-0.4, 0.7, Math.PI, ({ id }) => !taken.has(id));
      if (seat) taken.add(seat.id);
      return seat;
    };
    expect(sitDown()!.x).toBeLessThan(0);
    expect(sitDown()!.x).toBeGreaterThan(0);
    expect(sitDown()).toBeNull();
    expect(bench.nearest(0, 3, Math.PI, () => true)).toBeNull();
  });
});
