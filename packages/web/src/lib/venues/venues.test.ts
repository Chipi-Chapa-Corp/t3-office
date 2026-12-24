import { gzipSync } from "node:zlib";
import { BODY_SLAB, type Collider, distanceToCollider, raiseCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { bakeVenue } from "../../../bake/bakeVenue.ts";
import { BenchStore } from "../benchStore.ts";
import { STEP_UP_HEIGHT } from "../collisions.ts";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import { OfficeSoundEngine } from "../soundEngine.ts";
import { riseOn } from "../world/floors.ts";
import { KIT_UNIT } from "../world/kitFormat.ts";
import { collideSpaces, planHall } from "../world/halls.ts";
import { SIGNS } from "../world/houseRow.ts";
import { Kit } from "../world/kitMesh.ts";
import { BLOCK_Y } from "../world/levels.ts";
import { Neighbourhood } from "../world/neighbourhood.ts";
import { openParcel } from "../world/parcel.ts";
import { inQuad, type Stance, toWorldSpot } from "../world/plan.ts";
import type { Shop } from "../world/shopPlan.ts";
import { VoxelShade } from "../world/voxelShade.ts";
import { HALL_WALLS } from "./hallWalls.ts";
import { VENUES, type VenueFront } from "./index.ts";
import { collidePieces, type LivingVenue, raiseVenue, type VenueFrame } from "./livingVenue.ts";
import { hallPremisesOf, premisesOf, roomOf } from "./premises.ts";
import type { Deed, LiveRoom, Moment, Piece, Recipes, Room, Venue, VenuePack } from "./venue.ts";
import type { OpenVenue } from "./venuePackage.ts";
import { Venues } from "./venues.ts";

const BUDGET = { kilobytes: 250, shadedCorners: 30_000 } as const;
const STRIDE = 0.1;
const ARM = 1.35;
const SLACK = 0.03;
const modelsOf = import.meta.glob<{ readonly MODELS: Recipes }>("./*/models.ts");
const venues = import.meta.glob<{ readonly default: Venue }>("./*/venue.ts");
const packs = new Map<string, { readonly bytes: ArrayBuffer; readonly corners: number }>();
let place: Neighbourhood;

beforeAll(async () => {
  stubBrowser();
  const layout = createMap(3, 3);
  place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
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

const openPack = (name: string) => openParcel<VenuePack>(packs.get(name)!.bytes.slice(0));

function shopOf(trade: string): Shop {
  return place.shops.list.find((shop) => shop.trade === trade)!;
}

function stubRoom(room: Room): LiveRoom {
  const ignore = () => undefined;
  return { room, inWorld: new THREE.Matrix4(), notes: { read: () => null, write: ignore }, move: ignore, pose: ignore, sculpt: () => ignore, signal: ignore, show: ignore, shine: ignore, play: ignore, offer: ignore, bend: ignore, direct: ignore, hang: ignore, inRoom: ({ x, y, z }) => [x, y, z] };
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
  levelAt(across: number, out: number): number | null;
}

function addressOf({ name, folder, trade, hall }: Tested): Address {
  if (!hall) {
    const shop = shopOf(trade);
    return { stance: shop, room: roomOf(shop), walls: wallsOf(shop), halfWidth: shop.building.w / 2, levelAt: () => 0 };
  }
  const { building } = shopOf("TEA HOUSE");
  const planned = planHall({ ...building, kind: "hall", x: 0, z: 400, sign: SIGNS.indexOf(trade) }, name, hall);
  const { pits, pieces } = hall.floors(planned, { read: () => null });
  const levelAt = (across: number, out: number) => {
    const levels = pieces.filter(({ quad }) => inQuad(quad, across, out)).map((piece) => riseOn(piece, across, out, 0));
    if (levels.length > 0) return Math.max(...levels);
    return pits.some((pit) => inQuad(pit, across, out)) ? null : hall.entrance;
  };
  return { stance: planned, room: hallPremisesOf([planned]).find((premises) => premises.folder === folder)!.room, walls: collideSpaces(planned, hall.walls), halfWidth: planned.halfWidth, levelAt };
}

function frameAt(shop: Stance, away: number): VenueFrame {
  const { x, z } = toWorldSpot(shop, 0, away);
  return { dt: 1 / 60, clock: 100, hour: 12, day: 1, visitors: [], selfId: null, focus: new THREE.Vector3(x, shop.y, z), sounds: new OfficeSoundEngine(), benches: new BenchStore(() => undefined, () => 0) };
}

function raise(name: string, shop: Stance, room: Room, opened: OpenVenue): LivingVenue {
  const raising = raiseVenue(name, shop, room, opened, frameAt(shop, 0).benches);
  let raised = raising.next();
  while (!raised.done) raised = raising.next();
  return raised.value;
}

function wallsOf(shop: Shop): Collider[] {
  return place.colliders.filter(({ x, y }) => Math.hypot(x * WORLD_SCALE - shop.x, y * WORLD_SCALE - shop.z) < shop.building.w + shop.building.d);
}

const standsIn = (level: number) => ({ bottom, top }: Collider) => top - STEP_UP_HEIGHT > level && bottom < level + BODY_SLAB.to;

function findReachable({ stance, room, halfWidth, levelAt }: Address, colliders: readonly Collider[]): (readonly [number, number])[] {
  const body = PLAYER_COLLISION_RADIUS * WORLD_SCALE;
  const isFree = (across: number, out: number) => {
    const level = levelAt(across, out);
    if (level === null) return false;
    const { x, z } = toWorldSpot(stance, across, out);
    return colliders.filter(standsIn(stance.y - BLOCK_Y + level)).every((collider) => distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE >= body);
  };
  const seen = new Set<string>();
  const queue: [number, number][] = [[0, 0]];
  const reached: [number, number][] = [];
  for (const [column, row] of queue) {
    const [across, out] = [room.doorX + column * STRIDE, 0.8 - row * STRIDE];
    if (seen.has(`${column}:${row}`) || out > 0.8 || Math.abs(across) > halfWidth || !isFree(across, out)) continue;
    seen.add(`${column}:${row}`);
    reached.push([across, out]);
    queue.push([column + 1, row], [column - 1, row], [column, row + 1], [column, row - 1]);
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
      return Object.entries(beyond).flatMap(([side, by]) => (by > SLACK ? [`${asset} at ${at.map((part) => part.toFixed(2)).join(", ")}: ${by.toFixed(3)} m beyond the ${side}`] : []));
    });
    expect(outside).toEqual([]);
  });

  it.runIf(name === front.name)("lets a visitor walk from the door to every seat and up to the keeper", async () => {
    const { solids } = openPack(name);
    const { default: venue } = await venues[`./${name}/venue.ts`]!();
    const address = addressOf(front);
    const { stance: shop, room, walls } = address;
    const { pieces, seats, keeper } = venue.furnish(room);
    const own = collidePieces(shop, pieces, solids).map((collider) => raiseCollider(collider, shop.y - BLOCK_Y));
    const reached = findReachable(address, [...walls, ...own]);
    const nearest = ([across, , out]: Piece["at"]) => Math.min(...reached.map(([x, z]) => Math.hypot(x - across, z - out)));
    for (const { asset, at } of pieces.filter(({ asset }) => asset in seats)) expect(nearest(at), asset).toBeLessThan(ARM);
    expect(nearest(keeper!.at), "the keeper").toBeLessThan(ARM + 0.6);
    const [across, up, out] = keeper!.at;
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
    venue.run({ ...stubRoom(room), offer: (deed) => offered.push(deed) }).step({ dt: 1 / 60, clock: 100, hour: 12, day: 1, guests: [], passers: [], held: new Set() });
    const living = raise(name, shop, room, { venue, kit: new Kit(kit), solids });
    living.step(frameAt(shop, 0));
    const reached = findReachable(address, [...walls, ...living.colliders.all]);
    const isWithinReach = ({ at }: Deed) =>
      reached.some(([across, out]) => {
        const { x, z } = toWorldSpot(shop, across, out);
        const found = living.deedNear(new THREE.Vector3(x, shop.y, z), shop.rotY + Math.atan2(at[0] - across, at[2] - out));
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
    const living = raise(name, shop, { ...room, parts }, { venue, kit: new Kit(kit), solids });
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
      const moment: Moment = { dt: 1 / 60, clock: from, hour: 12, day: 1, guests: [], passers: [], held: new Set() };
      for (let clock = from; clock < 1000; clock += 1 / 60) running.step({ ...moment, clock });
      running.step({ ...moment, clock: 1000 });
      return seen;
    };
    expect(watch(999)).toEqual(watch(960));
  });
});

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
    const town = new Venues(premisesOf([shop]));
    const frame = (away: number) => frameAt(shop, away);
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
    const rebuilt = new Venues(premisesOf([shop]));
    rebuilt.step(frame(20));
    expect(rebuilt.livingIn(shop)).not.toBeNull();
    expect(fetched).toHaveBeenCalledTimes(1);
    const seat = rebuilt.livingIn(shop)!.seats.all[0]!;
    expect(rebuilt.seatOf(seat.id)).toBe(seat);
    rebuilt.step(frame(45));
    expect(rebuilt.livingIn(shop)).not.toBeNull();
    rebuilt.step(frame(80));
    expect(rebuilt.livingIn(shop)).toBeNull();
    expect(rebuilt.root.children).toHaveLength(0);
    expect(rebuilt.isLocked(shop)).toBe(true);
    rebuilt.step(frame(20));
    expect(fetched).toHaveBeenCalledTimes(2);
  });
});
