import { distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import { Neighbourhood } from "../world/neighbourhood.ts";
import { POND } from "../world/parkLayout.ts";
import { inQuad } from "../world/plan.ts";
import { type SolidProp, WORLD_SOLIDS } from "../world/solids.generated.ts";
import { DuckFlock } from "./ducks.ts";
import { ParkSeats } from "./seats.ts";

const POND_AT = { x: 10, z: 20 };
const ANGLES = Array.from({ length: 16 }, (_, i) => (i / 8) * Math.PI);
const NOBODY = new Set<string | null>();

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

describe("seats of the park", () => {
  const sitOn = (asset: string) => [...new ParkSeats([{ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1 }]).values()];

  it.each(["bench", "picnic_table", "cafe_set", "log_seat", "sitting_steps", "bleacher", "swing_set"] as const)("carries the sitter on a %s, neither above it nor inside it", (asset) => {
    const seats = sitOn(asset);
    expect(seats.length).toBeGreaterThan(0);
    for (const { x, z, height } of seats) {
      const under = WORLD_SOLIDS[asset as SolidProp].filter((solid) => Math.hypot(Math.max(0, Math.abs(x - solid.x) - solid.halfW), Math.max(0, Math.abs(z - solid.z) - solid.halfD)) <= solid.round);
      const top = Math.max(...under.map((solid) => solid.top));
      expect(Math.abs(top - height), `${asset} at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBeLessThan(0.07);
    }
  });

  it.each([[0, 0], [3, 3], [8, 7]])("can all be taken, one after another, in an office of %i rooms", (rooms, subagents) => {
    const layout = createMap(rooms, subagents);
    const place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
    const inPark = [...place.seats.values()].filter(({ x, z }) => inQuad(place.plan.garden, x, z));
    expect(inPark.length).toBeGreaterThan(20);
    const isClear = (x: number, z: number) => place.colliders.every((collider) => distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) >= PLAYER_COLLISION_RADIUS);
    const everyoneBut = (id: string) => new Set(inPark.flatMap((seat) => (seat.id === id ? [] : [seat.id])));
    const isReachable = ({ x, z, id }: (typeof inPark)[number]) =>
      [0.7, 1, 1.25].some((away) => ANGLES.some((angle) => {
        const [fromX, fromZ] = [x - Math.sin(angle) * away, z - Math.cos(angle) * away];
        return isClear(fromX, fromZ) && place.seats.nearest(fromX, fromZ, angle, everyoneBut(id))?.id === id;
      }));
    expect(inPark.filter((seat) => !isReachable(seat)).map(({ id }) => id)).toEqual([]);
  });

  it("offers the next seat when the nearest is taken", () => {
    const bench = new ParkSeats([{ asset: "bench", x: 0, y: 0, z: 0, rotY: 0, scale: 1 }]);
    const first = bench.nearest(-0.4, 0.7, Math.PI, NOBODY)!;
    const second = bench.nearest(-0.4, 0.7, Math.PI, new Set([first.id]))!;
    expect(second.id).not.toBe(first.id);
    expect(bench.nearest(-0.4, 0.7, Math.PI, new Set([first.id, second.id]))).toBeNull();
  });
});

describe("ducks", () => {
  const swim = (seconds: number, food: { x: number; z: number } | null, watch: (flock: DuckFlock) => void = () => undefined) => {
    const flock = new DuckFlock(POND_AT, 4, 1_000);
    for (let i = 0; i < seconds * 30; i += 1) {
      flock.step(1 / 30, 1_000 + i / 30, food);
      watch(flock);
    }
    return flock;
  };

  it("stay on the water and never swim through each other", () => {
    swim(120, null, ({ ducks }) => {
      for (const [i, { x, z }] of ducks.entries()) {
        expect(Math.hypot((x - POND_AT.x) / POND.halfLength, (z - POND_AT.z) / POND.halfWidth)).toBeLessThan(0.9);
        for (const other of ducks.slice(0, i)) expect(Math.hypot(other.x - x, other.z - z)).toBeGreaterThan(0.35);
      }
    });
  });

  it("come for the crumbs, also when they land past the bank", () => {
    for (const angle of ANGLES) {
      const food = { x: POND_AT.x + Math.cos(angle) * 4, z: POND_AT.z + Math.sin(angle) * 4 };
      const { ducks } = swim(5, food);
      const before = new DuckFlock(POND_AT, 4, 1_000).ducks;
      const nearest = (flock: typeof ducks) => Math.min(...flock.map(({ x, z }) => Math.hypot(x - food.x, z - food.z)));
      expect(nearest(ducks)).toBeLessThan(2.6);
      expect(nearest(ducks)).toBeLessThanOrEqual(nearest(before) + 0.05);
    }
  });
});
