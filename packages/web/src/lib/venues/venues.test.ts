import { gzipSync } from "node:zlib";
import { BODY_SLAB, type Collider, distanceToCollider, raiseCollider, ThingIdSchema, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { bakeVenue } from "../../../bake/bakeVenue.ts";
import { BenchStore } from "../benchStore.ts";
import { ColliderField } from "../colliderField.ts";
import { STEP_UP_HEIGHT } from "../collisions.ts";
import type { Surroundings } from "../offers/offer.ts";
import { Crowd } from "../people/crowd.ts";
import { createSkeleton } from "../people/skeleton.ts";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import { releaseAll } from "../releases.ts";
import { OfficeSoundEngine } from "../soundEngine.ts";
import { riseOn, STEP } from "../world/floors.ts";
import { Darkroom } from "../things/darkroom.ts";
import { standWith } from "../things/testing/standWith.ts";
import type { ThingStage } from "../things/thingStage.ts";
import { KIT_UNIT } from "../world/kitFormat.ts";
import { collideSpaces, type Hall, planHall } from "../world/halls.ts";
import { SIGNS } from "../world/houseRow.ts";
import { Kit } from "../world/kitMesh.ts";
import { BLOCK_Y } from "../world/levels.ts";
import { Neighbourhood } from "../world/neighbourhood.ts";
import { inQuad, type Stance, toLocalSpot, toWorldSpot } from "../world/plan.ts";
import type { Vec } from "../world/sculptor.ts";
import type { TownSeat } from "../world/seats.ts";
import type { Shop } from "../world/shopPlan.ts";
import { drawTown, walkInto } from "../world/testing/openTown.ts";
import { VoxelShade } from "../world/voxelShade.ts";
import type { Ward } from "../world/ward.ts";
import { HALL_WALLS } from "./hallWalls.ts";
import { venueOf, VENUES, type VenueFront } from "./index.ts";
import { collidePieces, type LivingVenue, raiseVenue, type VenueFrame } from "./livingVenue.ts";
import { hallPremisesOf, premisesOf, roomOf } from "./premises.ts";
import type { Deed, Moment, Piece, Recipes, Room, Venue } from "./venue.ts";
import { openVenue } from "./venuePack.ts";
import type { OpenVenue } from "./venuePackage.ts";
import { NO_WARES, stubRoom } from "./testing/stubRoom.ts";
import { offerDeed, offerVenueKeys, Venues } from "./venues.ts";

const BUDGET = { kilobytes: 400, shadedCorners: 48_000 } as const;
const STRIDE = 0.1;
const ARM = 1.35;
const SLACK = 0.03;
const INTO_ITS_OWN_WALLS: Readonly<Partial<Record<string, number>>> = { mall: 0.32 };
const modelsOf = import.meta.glob<{ readonly MODELS: Recipes }>("./*/models.ts");
const venues = import.meta.glob<{ readonly default: Venue }>("./*/venue.ts");
const packs = new Map<string, { readonly bytes: ArrayBuffer; readonly corners: number }>();
let place: Neighbourhood;
let mile: Ward;

beforeAll(async () => {
  stubBrowser();
  const layout = createMap(3, 3);
  place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
  const longTown = drawTown({ ...createMap(4, 7), quarters: ["the-mile"] });
  await walkInto(longTown, longTown.quarters[0]!);
  mile = longTown.quarters[0]!.standing!.ward;
  for (const { folder } of TESTED) {
    const { MODELS } = await modelsOf[`./${folder}/models.ts`]!();
    const shaded = vi.spyOn(VoxelShade.prototype, "openness");
    packs.set(folder, { bytes: bakeVenue(MODELS), corners: shaded.mock.calls.length });
    shaded.mockRestore();
  }
}, 120_000);
afterAll(() => {
  vi.unstubAllGlobals();
});

const roomIn = (place: Shop | Hall): Room => ("plan" in place ? hallPremisesOf([place])[0]!.room : roomOf(place));
const openPack = (name: string) => openVenue(packs.get(name)!.bytes);

function shopOf(trade: string): Shop {
  return [...place.shops.list, ...mile.shops.list].find((shop) => shop.trade === trade)!;
}

interface Tested extends VenueFront {
  readonly folder: string;
}

const TESTED = VENUES.flatMap((front): Tested[] => [front.name, ...(front.hall?.wings ?? []).map(({ folder }) => folder)].map((folder) => ({ ...front, folder })));

interface Address {
  readonly stance: Stance;
  readonly room: Room;
  readonly walls: readonly Collider[];
  readonly halfWidth: number;
  levelsAt(across: number, out: number): readonly number[];
}

function addressOf({ name, folder, trade, hall }: Tested): Address {
  if (!hall) {
    const shop = shopOf(trade);
    return { stance: shop, room: roomOf(shop), walls: wallsOf(shop), halfWidth: shop.building.w / 2, levelsAt: () => [0] };
  }
  const { building } = shopOf("TEA HOUSE");
  const planned = planHall({ ...building, kind: "hall", x: 0, z: 400, sign: SIGNS.indexOf(trade) }, name, hall);
  const { pits, pieces } = hall.floors(planned, { read: () => null });
  const levelsAt = (across: number, out: number) => {
    const levels = pieces.filter(({ quad }) => inQuad(quad, across, out)).map((piece) => riseOn(piece, across, out, 0));
    return levels.length > 0 || pits.some((pit) => inQuad(pit, across, out)) ? levels : [hall.entrance];
  };
  return { stance: planned, room: hallPremisesOf([planned]).find((premises) => premises.folder === folder)!.room, walls: collideSpaces(planned, hall.walls), halfWidth: planned.halfWidth, levelsAt };
}

function frameAt(shop: Stance, away: number, things: ThingStage): VenueFrame {
  const { x, z } = toWorldSpot(shop, 0, away);
  return { dt: 1 / 60, clock: 100, hour: 12, day: 1, visitors: [], selfId: null, focus: new THREE.Vector3(x, shop.y, z), sounds: new OfficeSoundEngine(), benches: new BenchStore(() => undefined, () => 0), crowd: new Crowd(async () => new THREE.BufferGeometry()), gate: { prepare: () => undefined, enter: () => undefined }, wares: { ...NO_WARES, display: () => undefined }, things };
}

function raise(name: string, shop: Stance, room: Room, opened: OpenVenue): LivingVenue {
  const raising = raiseVenue({ name, folder: name, stance: shop, room }, opened, new BenchStore(() => undefined, () => 0));
  let raised = raising.next();
  while (!raised.done) raised = raising.next();
  return raised.value;
}

function wallsOf(shop: Shop): Collider[] {
  return (mile.shops.list.includes(shop) ? mile : place.town).colliders.filter(({ x, y }) => Math.hypot(x * WORLD_SCALE - shop.x, y * WORLD_SCALE - shop.z) < shop.building.w + shop.building.d);
}

const standsIn = (level: number) => ({ bottom, top }: Collider) => top - STEP_UP_HEIGHT > level && bottom < level + BODY_SLAB.to;

function findReachable({ stance, room, halfWidth, levelsAt }: Address, colliders: readonly Collider[]): Vec[] {
  const body = PLAYER_COLLISION_RADIUS * WORLD_SCALE;
  const field = new ColliderField(colliders);
  const isFree = (across: number, up: number, out: number) => {
    const { x, z } = toWorldSpot(stance, across, out);
    const isInTheWay = standsIn(stance.y - BLOCK_Y + up);
    return field.around(x / WORLD_SCALE, z / WORLD_SCALE).every((collider) => !isInTheWay(collider) || distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE >= body);
  };
  const levels = new Map<string, readonly number[]>();
  const seen = new Set<string>();
  const queue: (readonly [column: number, row: number, from: number])[] = levelsAt(room.doorX, 0.8).map((level) => [0, 0, level]);
  const reached: Vec[] = [];
  for (const [column, row, from] of queue) {
    const [across, out] = [room.doorX + column * STRIDE, 0.8 - row * STRIDE];
    if (out > 0.8 || Math.abs(across) > halfWidth) continue;
    const place = `${column}:${row}`;
    const here = levels.get(place) ?? levelsAt(across, out);
    levels.set(place, here);
    for (const [i, up] of here.entries()) {
      const spot = `${place}:${i}`;
      if (Math.abs(up - from) > STEP || seen.has(spot) || !isFree(across, up, out)) continue;
      seen.add(spot);
      reached.push([across, up, out]);
      queue.push([column + 1, row, up], [column - 1, row, up], [column, row + 1, up], [column, row - 1, up]);
    }
  }
  return reached;
}

it("gives every hall walls that people can see", () => {
  expect(VENUES.filter(({ trade, hall }) => hall && !HALL_WALLS[trade]).map(({ name }) => name)).toEqual([]);
});

describe.each(TESTED.map((front) => [front.folder, front] as const))("the venue %s", (name, front) => {
  it("stays within its budget", () => {
    const { bytes, corners } = packs.get(name)!;
    const kilobytes = gzipSync(new Uint8Array(bytes)).length / 1024;
    console.info(`${name}: ${kilobytes.toFixed(0)} kB, ${corners} shaded corners`);
    expect(kilobytes).toBeLessThan(BUDGET.kilobytes);
    expect(corners).toBeLessThan(BUDGET.shadedCorners);
  });

  it("places only models of its own pack, uses every one of them, and keeps them inside the room", async () => {
    const { kit, solids } = openPack(name);
    const { default: venue } = await venues[`./${name}/venue.ts`]!();
    const { room } = addressOf(front);
    const { pieces, moving, seats } = venue.furnish(room);
    const placed = [...pieces, ...Object.values(moving)];
    expect(new Set(placed.map(({ asset }) => asset))).toEqual(new Set(Object.keys(solids)));
    expect(Object.keys(seats).filter((asset) => !(asset in solids))).toEqual([]);
    const underTheFloor = front.hall ? room.deep : 0;
    const outside = placed.flatMap(({ asset, at, turn = 0, scale = [1, 1, 1], pitch = 0, roll = 0 }) => {
      const { low, high } = kit.models.find((model) => model.name === asset)!;
      const spot = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, turn, roll, "YXZ")), new THREE.Vector3(...scale).multiplyScalar(KIT_UNIT));
      const { min, max } = new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high)).applyMatrix4(spot);
      const beyond = { left: -room.halfWidth - min.x, right: max.x - room.halfWidth, back: room.back - min.z, front: max.z - room.front, floor: -underTheFloor - min.y, ceiling: max.y - room.height };
      return Object.entries(beyond).flatMap(([side, by]) => (by > (INTO_ITS_OWN_WALLS[name] ?? SLACK) ? [`${asset} at ${at.map((part) => part.toFixed(2)).join(", ")}: ${by.toFixed(3)} m beyond the ${side}`] : []));
    });
    expect(outside).toEqual([]);
  });

  it.runIf(name === front.name)("lets a visitor walk from the door to every seat and up to the keeper", async () => {
    const { kit, solids } = openPack(name);
    const { default: venue } = await venues[`./${name}/venue.ts`]!();
    const address = addressOf(front);
    const { stance: shop, room, walls } = address;
    const { pieces, seats, keeper } = venue.furnish(room);
    const own = collidePieces(shop, pieces, solids).map((collider) => raiseCollider(collider, shop.y - BLOCK_Y));
    const reached = findReachable(address, [...walls, ...own]);
    const isNear = ([across, up, out]: Vec, within: number) => reached.some(([x, y, z]) => Math.abs(y - up) < ARM && Math.hypot(x - across, z - out) < within);
    const living = raise(name, shop, room, { venue, kit: new Kit(kit), solids, walls: null });
    const inRoom = ({ x, floor, z }: TownSeat): Vec => {
      const { across, out } = toLocalSpot(shop, x, z);
      return [across, floor - shop.y, out];
    };
    expect(living.seats.all.filter((seat) => !isNear(inRoom(seat), ARM)).map(({ id }) => id)).toEqual([]);
    living.dispose();
    if (!keeper) return;
    expect(isNear(keeper.at, ARM + 0.6), "the keeper").toBe(true);
    const [across, up, out] = keeper.at;
    const isOnASeat = pieces.some(({ asset, at }) => seats[asset]?.some((seat) => Math.hypot(at[0] + seat.at[0] - across, at[2] + seat.at[2] - out) < SLACK));
    if (isOnASeat) return;
    const { x, z } = toWorldSpot(shop, across, out);
    expect(Math.min(...own.filter(standsIn(shop.y - BLOCK_Y + up)).map((collider) => distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE))).toBeGreaterThan(0.16);
  });

  it.runIf(name === front.name)("offers everything it can do to somebody who stands in front of it, with no seat in the way", async () => {
    const { kit, solids } = openPack(name);
    const { default: venue } = await venues[`./${name}/venue.ts`]!();
    const address = addressOf(front);
    const { stance: shop, room, walls } = address;
    const offered: Deed[] = [];
    venue.run({ ...stubRoom(room), offer: (deed) => offered.push(deed) }).step({ dt: 1 / 60, clock: 100, hour: 12, day: 1, guests: [], passers: [], away: [], held: new Set() });
    const living = raise(name, shop, room, { venue, kit: new Kit(kit), solids, walls: null });
    living.step(frameAt(shop, 0, standWith([]).stage));
    const reached = findReachable(address, [...walls, ...living.colliders.all]);
    const isWithinReach = ({ at }: Deed) =>
      reached.some(([across, up, out]) => {
        if (Math.hypot(at[0] - across, at[2] - out) > ARM) return false;
        const { x, z } = toWorldSpot(shop, across, out);
        const found = living.deedNear(new THREE.Vector3(x, shop.y + up, z), shop.rotY + Math.atan2(at[0] - across, at[2] - out), { missOf: () => Infinity });
        const isSeatNearer = living.seats.all.some((seat) => Math.hypot(seat.x - x, seat.z - z) <= (found?.away ?? 0));
        return found !== null && !isSeatNearer && new THREE.Vector3(...found.at).distanceTo(new THREE.Vector3(...at)) < 0.001;
      });
    expect(offered.filter((deed) => !isWithinReach(deed)).map(({ verb }) => verb)).toEqual([]);
    living.dispose();
  });

  it("counts as inside who stands in one of its parts, no storey higher and no deeper than it goes", async () => {
    const { kit, solids } = openPack(name);
    const { default: venue } = await venues[`./${name}/venue.ts`]!();
    const { stance: shop, room } = addressOf(front);
    const { back, front: ahead, halfWidth } = room;
    const middle = (back + ahead) / 2;
    const parts = [{ x0: -halfWidth, x1: 0, z0: back, z1: ahead }, { x0: 0, x1: halfWidth, z0: back, z1: middle }].map((quad) => ({ quad, low: -0.55, high: room.height }));
    const living = raise(name, shop, { ...room, parts }, { venue, kit: new Kit(kit), solids, walls: null });
    const isInside = (across: number, up: number, out: number) => living.holds({ ...toWorldSpot(shop, across, out), y: shop.y + up });
    expect([isInside(-1, 0, ahead - 0.3), isInside(1, 0, middle - 0.3), isInside(-1, -0.7, middle)]).toEqual([true, true, true]);
    expect([isInside(1, 0, ahead - 0.3), isInside(-1, room.height + 0.1, middle), isInside(-1, -0.9, middle)]).toEqual([false, false, false]);
    living.dispose();
  });

  it("runs the same way for everybody who looks at the same moment", async () => {
    const { default: venue } = await venues[`./${name}/venue.ts`]!();
    const { room } = addressOf(front);
    const watch = (from: number) => {
      const seen = new Map<string, Piece>();
      const running = venue.run({ ...stubRoom(room), move: (mover, piece) => seen.set(mover, piece) });
      const moment: Moment = { dt: 1 / 60, clock: from, hour: 12, day: 1, guests: [], passers: [], away: [], held: new Set() };
      for (let clock = from; clock < 1000; clock += 1 / 60) running.step({ ...moment, clock });
      running.step({ ...moment, clock: 1000 });
      return seen;
    };
    expect(watch(999)).toEqual(watch(960));
  });
});

const openTown = (shop: Shop) => new Venues(premisesOf([shop]), []);

describe("the venues of the town", () => {
  it("each have a folder, and every folder is in the list", () => {
    const folders = Object.keys(venues).map((file) => file.split("/")[1]);
    expect(folders.toSorted()).toEqual(TESTED.map(({ folder }) => folder).toSorted());
  });

  it("fetch nothing from afar, stay locked until they are ready, outlive a new plan of the town, and are given back when everybody has left", async () => {
    const { name, trade } = VENUES[0]!;
    const shop = shopOf(trade);
    const fetched = vi.fn(async () => new Response(packs.get(name)!.bytes.slice(0)));
    vi.stubGlobal("fetch", fetched);
    const { stage } = standWith([]);
    const town = openTown(shop);
    const frame = (away: number) => frameAt(shop, away, stage);
    town.step(frame(80));
    expect(fetched).not.toHaveBeenCalled();
    town.step(frame(20));
    town.step(frame(20));
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(town.livingIn(shop)).toBeNull();
    expect(town.isLocked(shop)).toBe(true);
    expect(town.collidersNear(shop.x, shop.z)).toHaveLength(1);
    await vi.waitFor(() => {
      town.step(frame(20));
      expect(town.livingIn(shop)).not.toBeNull();
    });
    expect(town.isLocked(shop)).toBe(false);
    expect(town.root.children).toHaveLength(1);
    town.dispose();
    const rebuilt = openTown(shop);
    rebuilt.step(frame(20));
    expect(rebuilt.livingIn(shop)).not.toBeNull();
    expect(fetched).toHaveBeenCalledTimes(1);
    const seat = rebuilt.livingIn(shop)!.seats.all[0]!;
    expect(rebuilt.seatOf(seat.id)).toBe(seat);
    new Venues([], []).step(frame(20));
    expect(rebuilt.isAtHand(shop), "another part of the town throws away what this one uses").toBe(true);
    rebuilt.step(frame(45));
    expect(rebuilt.livingIn(shop)).not.toBeNull();
    rebuilt.step(frame(80));
    expect(rebuilt.livingIn(shop)).toBeNull();
    expect(rebuilt.root.children).toHaveLength(0);
    expect(rebuilt.isLocked(shop)).toBe(true);
    rebuilt.step(frame(20));
    expect(fetched).toHaveBeenCalledTimes(2);
    rebuilt.dispose();
  });

  it("lend their goods to people who carry them out, and bring the models along after a reload", async () => {
    const { name, trade } = VENUES.find((venue) => venue.name === "tea_house")!;
    const shop = shopOf(trade);
    vi.stubGlobal("fetch", async () => new Response(packs.get(name)!.bytes.slice(0)));
    const carry = (stand: ReturnType<typeof standWith>, id: string) => stand.store.update({ id, step: 0, place: { type: "held", by: "me", isUsed: false } });
    const inside = standWith([]);
    const town = openTown(shop);
    await vi.waitFor(() => {
      town.step(frameAt(shop, 20, inside.stage));
      expect(town.livingIn(shop)).not.toBeNull();
    });
    const middle = toWorldSpot(shop, 0, shop.back / 2);
    const goods = inside.stage.goods.near(middle.x, middle.z, 12);
    expect(goods.length).toBeGreaterThan(20);
    expect(goods.filter(({ id }) => !ThingIdSchema.safeParse(id).success)).toEqual([]);
    expect(new Set(goods.map(({ spec }) => spec.paints[0])).size).toBeGreaterThan(3);
    const { id } = goods[0]!;
    carry(inside, id);
    inside.stage.refresh(null);
    town.step(frameAt(shop, 80, inside.stage));
    expect(town.livingIn(shop)).toBeNull();
    expect(inside.stage.goods.kitOf(name)).not.toBeNull();
    inside.store.forget([id]);
    inside.stage.refresh(null);
    town.step(frameAt(shop, 80, inside.stage));
    expect(inside.stage.goods.kitOf(name)).toBeNull();

    const gone = `goods:${name}__sold_yesterday-0-0-0-1`;
    for (const [carried, answer] of [[id, []], [gone, [{ type: "return_thing", id: gone }]]] as const) {
      releaseAll();
      const outside = standWith([]);
      carry(outside, carried);
      outside.stage.refresh(null);
      outside.hands.live(outside.world);
      expect(outside.sent).toEqual([]);
      expect(new Darkroom(outside.store, () => null).look("me", new THREE.PerspectiveCamera())).toBe(false);
      const farTown = openTown(shop);
      await vi.waitFor(() => {
        farTown.step(frameAt(shop, 80, outside.stage));
        expect(outside.stage.goods.kitOf(name)).not.toBeNull();
      });
      outside.hands.live(outside.world);
      expect(outside.sent).toEqual(answer);
    }
  });

  it("have something to do for somebody who walks through them, in the old town and in every open quarter", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      const pack = packs.get(/venues\/(\w+)\/models/.exec(url)?.[1] ?? "");
      return pack ? new Response(pack.bytes.slice(0)) : new Response(null, { status: 404 });
    });
    const town = drawTown({ ...createMap(3, 3), quarters: ["the-mile"] });
    const { stage } = standWith([]);
    const skeleton = createSkeleton("");
    const visited: string[] = [];
    const idle: string[] = [];
    const isIdle = (shop: Shop | Hall): boolean => {
      const { venues } = town.open.shops;
      if (venues.livingIn(shop)!.seats.all.some(({ id }) => offerVenueKeys({ self: { sittingOnId: id }, place: town, body: {} } as unknown as Surroundings))) return false;
      const { halfWidth, back, front, deep } = roomIn(shop);
      for (let across = -halfWidth; across < halfWidth; across += 0.5) {
        for (let out = front; out > back; out -= 0.5) {
          for (const y of [shop.y, shop.y - deep + 0.05]) {
            const { x, z } = toWorldSpot(shop, across, out);
            const spot = new THREE.Vector3(x, y, z);
            venues.step({ ...frameAt(shop, -1, stage), selfId: "you", visitors: [{ id: "you", name: "you", spot, yaw: 0, seat: null, look: "", skeleton, elsewhere: null }] });
            if (offerDeed({ self: { angle: 0, sittingOnId: null }, feet: spot, freeSeat: null, viewpoint: { missOf: () => Infinity }, place: town } as unknown as Surroundings)) return false;
          }
        }
      }
      return true;
    };
    const lookAround = async ({ shops }: Ward, where: string) => {
      for (const shop of [...shops.list, ...shops.halls].filter(({ trade }) => venueOf(trade))) {
        await vi.waitFor(() => {
          town.open.shops.venues.step(frameAt(shop, -1, stage));
          expect(town.open.shops.venues.livingIn(shop), shop.trade).not.toBeNull();
        }, { timeout: 10_000, interval: 1 });
        visited.push(`${shop.trade}, ${where}`);
        if (isIdle(shop)) idle.push(visited.at(-1)!);
      }
    };
    await lookAround(town.town, "old town");
    for (const quarter of town.quarters) {
      await walkInto(town, quarter);
      await lookAround(quarter.open!, quarter.name);
    }
    expect(visited).toEqual(expect.arrayContaining(["PHARMACY, old town", "PHARMACY, the-mile", "BOWLING, old town"]));
    expect(idle).toEqual([]);
  }, 90_000);
});
