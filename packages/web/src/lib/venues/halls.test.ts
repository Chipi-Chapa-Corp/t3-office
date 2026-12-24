import { BODY_SLAB, type Collider, distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { bakeVenue } from "../../../bake/bakeVenue.ts";
import { BenchStore } from "../benchStore.ts";
import { Carver } from "../world/carver.ts";
import { SIGNS } from "../world/houseRow.ts";
import { flat, type Foothold } from "../world/floors.ts";
import type { Hall } from "../world/halls.ts";
import { Kit } from "../world/kitMesh.ts";
import { BLOCK_Y } from "../world/levels.ts";
import { openParcel } from "../world/parcel.ts";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { Place, planPlace } from "../world/place.ts";
import { type Building, toLocalSpot, toWorldSpot } from "../world/plan.ts";
import { DOORSTEP_Y } from "../world/shopPlan.ts";
import { ShopRooms } from "../world/shopRooms.ts";
import { Shops } from "../world/shops.ts";
import { collideOutdoors, openColliders } from "../world/solids.ts";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { AISLE, FOUL_LINE, HALL, STEPS } from "./bowling/hall.ts";
import { DOOR, WINDOW } from "./bowling/shell.ts";
import { encloseSpace, type HallPlan } from "./hall.ts";
import { raiseVenue } from "./livingVenue.ts";
import { hallPremisesOf, type Premises } from "./premises.ts";
import type { Venue, VenuePack } from "./venue.ts";

const INSIDE = { quad: { x0: -HALL.halfWidth, x1: HALL.halfWidth, z0: HALL.back, z1: HALL.front }, low: 0, high: HALL.height };
const STAIRS = { x0: STEPS.from, x1: STEPS.from + STEPS.width, z0: HALL.gallery - STEPS.risers * STEPS.tread, z1: HALL.gallery };
const LANES: HallPlan = {
  spaces: [INSIDE],
  wings: [],
  entrance: HALL.drop,
  ...encloseSpace(INSIDE, 0.16, [{ ...DOOR, isDoor: true }, { ...WINDOW, isDoor: false }]),
  floors: (at) => ({
    ...at,
    pits: [INSIDE.quad],
    pieces: [
      flat({ ...INSIDE.quad, z0: HALL.gallery }, HALL.drop),
      { quad: STAIRS, rise: [0, 0, HALL.drop, HALL.drop], treads: STEPS.risers + 1 },
      flat({ ...INSIDE.quad, x0: STAIRS.x1, z0: FOUL_LINE, z1: HALL.gallery }, 0),
      flat({ ...INSIDE.quad, x1: STAIRS.x1, z0: FOUL_LINE, z1: STAIRS.z0 }, 0),
      flat({ ...INSIDE.quad, x1: AISLE, z1: FOUL_LINE }, 0),
    ],
  }),
};

vi.mock(import("./index.ts"), async (load) => {
  const { venueOf, ...rest } = await load();
  return { ...rest, venueOf: (trade) => (trade === "HOTEL" ? { name: "lanes", trade, hall: LANES } : venueOf(trade)) };
});

let place: Place;
let hall: Hall;
let house: Building;

beforeAll(() => {
  stubBrowser();
  const layout = createMap(3, 3);
  const { exteriorFootprint } = buildOfficeWorld3D(layout);
  const town = planPlace(layout, exteriorFootprint);
  const shop = town.shops.list.find(({ trade }) => trade === "TEA HOUSE")!;
  house = { ...shop.building, kind: "hall", sign: SIGNS.indexOf("HOTEL") };
  const buildings = town.plan.buildings.map((building) => (building === shop.building ? house : building));
  const plan = { ...town.plan, buildings };
  const frame = { centerX: 0, centerZ: 0, halfW: 1, halfD: 1, skatepark: { x0: 0, x1: 0, z0: 0, z1: 0 }, walkable: plan.walkable, hallZ: 0 };
  place = new Place(frame, plan, new ShopRooms(buildings));
  hall = place.shops.halls[0]!;
}, 120_000);
afterAll(() => vi.unstubAllGlobals());

const enter = ([across, out]: readonly [number, number], up: number): Foothold => {
  const { x, z } = toWorldSpot(hall, across, out);
  return { x, z, floor: place.floors.under(x, hall.y + up, z, 0).floor };
};
const local = (at: Foothold) => ({ ...toLocalSpot(hall, at.x, at.z), up: place.floors.levelOf(at, 0) - hall.y });

function go(from: Foothold, [across, out]: readonly [number, number], pace: number, frames: number): Foothold[] {
  const goal = toWorldSpot(hall, across, out);
  const trail = [from];
  for (let i = 0; i < frames; i += 1) {
    const at = trail.at(-1)!;
    const long = Math.hypot(goal.x - at.x, goal.z - at.z);
    if (long < 0.02) break;
    const share = Math.min(1, pace / long);
    trail.push(place.floors.walk(at, { x: at.x + (goal.x - at.x) * share, z: at.z + (goal.z - at.z) * share }, 0));
  }
  return trail;
}

describe("a hall larger than a shop", () => {
  it("lets people in at the door and down its steps to a floor below the street", () => {
    const street = go(enter([DOOR.x, 1], HALL.drop), [DOOR.x, -2], 0.03, 400).at(-1)!;
    expect(local(street).up).toBeCloseTo(HALL.drop, 5);
    const x = (STAIRS.x0 + STAIRS.x1) / 2;
    const below = go(go(street, [x, -3], 0.03, 400).at(-1)!, [x, -7], 0.03, 400);
    expect(local(below.at(-1)!).up).toBeCloseTo(0, 5);
    expect(local(below.at(-1)!).out).toBeCloseTo(-7, 1);
    const climbs = below.slice(1).map((at, i) => Math.abs(local(at).up - local(below[i]!).up));
    expect(Math.max(...climbs)).toBeLessThan(0.25);
  });

  it("stops people at the edge of a floor that is not there, at full speed and from any side", () => {
    for (const pace of [0.02, 0.1, 0.4]) {
      for (const [from, to] of [[[1, -7], [1, -20]], [[4, -9], [0, -20]], [[AISLE - 0.4, -9], [3, -16]], [[AISLE - 0.4, -18], [4, -18]]] as const) {
        const trail = go(enter(from, 0), to, pace, 800).map(local);
        expect(trail.filter(({ across, out }) => across > AISLE + 0.001 && out < FOUL_LINE - 0.001), `${from} to ${to} at ${pace}`).toEqual([]);
      }
    }
    const aisle = go(enter([AISLE - 0.5, -9], 0), [AISLE - 0.5, -25], 0.03, 1200).at(-1)!;
    expect(local(aisle).out).toBeCloseTo(-25, 1);
  });

  it("is one room for everybody who asks where they are, and ends at its walls", () => {
    const ask = ([across, out, up]: readonly [number, number, number]) => {
      const { x, z } = toWorldSpot(hall, across, out);
      const y = hall.y + up;
      return [place.roomAt(x, z, y), place.shops.coverAt(x, z, y) !== null, place.shops.lampsNear(x, z, y).length > 0, place.isTiledAt(x, z, y)];
    };
    for (const spot of [[0, -1, HALL.drop], [3, -22, 0], [-4, -8, 0], [0, -15, 4]] as const) expect(ask(spot)).toEqual([hall, true, true, true]);
    for (const spot of [[0, 0.5, HALL.drop], [HALL.halfWidth + 0.5, -8, 0], [0, HALL.back - 0.5, 0], [0, -8, HALL.height + 1]] as const) expect(ask(spot)[0]).toBeNull();
    expect(hallPremisesOf([hall])).toMatchObject([{ key: hall, name: "lanes", room: { front: HALL.front, back: HALL.back, doorX: DOOR.x } }]);
  });

  it("has walls with an open door, and keeps the door shut until the venue lives", () => {
    const { x, z } = toWorldSpot(hall, DOOR.x, HALL.front + 0.08);
    const near = (colliders: readonly Collider[], at: { readonly x: number; readonly z: number }) => Math.min(...colliders.map((collider) => distanceToCollider(collider, at.x / WORLD_SCALE, at.z / WORLD_SCALE)));
    const walls = collideSolids();
    expect(near(walls, { x, z })).toBeGreaterThan(PLAYER_COLLISION_RADIUS);
    expect(near(walls, toWorldSpot(hall, WINDOW.x, HALL.front + 0.08))).toBeLessThan(0);
    expect(near(new Shops([house], []).venues.collidersNear(x, z), { x, z })).toBeLessThan(0);
  });

  it("stands its furniture and its keeper on the floor they belong to", () => {
    const { kit, solids } = openParcel<VenuePack>(bakeVenue({ stool: carveStool }));
    const pieces = [0, 4, BODY_SLAB.to + 0.1].map((up) => ({ asset: "stool", at: [0, up, -8] }) as const);
    const venue: Venue = { furnish: () => ({ pieces, moving: {}, panes: [], seats: {}, keys: {}, lights: [], keeper: { at: [3, 4, -8], turn: 0 } }), run: () => ({ step: () => undefined }) };
    const [{ name, stance, room }] = hallPremisesOf([hall]) as [Premises];
    const raising = raiseVenue(name, stance, room, { venue, kit: new Kit(kit), solids }, new BenchStore(() => undefined, () => 0));
    let raised = raising.next();
    while (!raised.done) raised = raising.next();
    const standing = raised.value.colliders.all;
    raised.value.dispose();
    for (const [i, top] of [0.8, 4.8, BODY_SLAB.to + 0.9, 5.75].entries()) expect(standing[i]!.top + BLOCK_Y - hall.y).toBeCloseTo(top, 2);
    for (const overhead of standing.slice(1)) expect(overhead.bottom + BLOCK_Y - hall.y).toBeGreaterThan(BODY_SLAB.to);
    expect(standing).toHaveLength(4);
    expect(hall.y + HALL.drop).toBeCloseTo(DOORSTEP_Y, 9);
  });
});

function carveStool(): Carver {
  const a = new Carver(1, 0);
  a.box([0.4, 0.4, 0.8], [0, 0, 0.4], 0xffffff);
  return a;
}

function collideSolids() {
  const garden = { placements: [], pond: null } as unknown as Parameters<typeof collideOutdoors>[1];
  const { blocking } = collideOutdoors(place.plan, garden, { list: [], halls: place.shops.halls, fittings: [], posts: [] });
  return openColliders(blocking).filter(({ x, y }) => Math.hypot(x * WORLD_SCALE - hall.x, y * WORLD_SCALE - hall.z) < 40);
}
