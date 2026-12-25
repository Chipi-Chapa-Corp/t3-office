import { WORLD_SCALE, distanceToCollider, type ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { BenchStore } from "../benchStore.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { carveGeometries, type KitModels } from "../world/testing/kitModels.ts";
import { KitBatch, UNCUT } from "../world/kitBatch.ts";
import { KIT_UNIT } from "../world/kitFormat.ts";
import { Kit } from "../world/kitMesh.ts";
import { openEverything } from "../world/testing/kitModels.ts";
import { planPlace } from "../world/place.ts";
import { moveSpot, ThingAreas } from "./areas.ts";
import { KINDS } from "./catalog.ts";
import { pedal, TIGHTEST_TURN } from "./cycling.ts";
import { Nets } from "./nets.ts";
import { findSpot } from "./placing.ts";
import { collideThing, matrixOf, overlap, restOn } from "./spots.ts";
import { AT_REST, type ThingPiece } from "./thing.ts";
import { ThingStage } from "./thingStage.ts";
import { ThingStore } from "./thingStore.ts";

const kinds = Object.entries(KINDS);
const FLAT = { x: 3, y: 0, z: 5, yaw: 0.7, pitch: 0 };
let models: KitModels;

beforeAll(() => {
  models = carveGeometries();
}, 60_000);

function lowestPoint(spot: ThingSpot, pieces: readonly ThingPiece[]): number {
  const point = new THREE.Vector3();
  let lowest = Infinity;
  for (const { asset, matrix } of pieces) {
    if (!matrix) continue;
    const position = models.get(asset)!.getAttribute("position");
    const world = matrixOf(spot).multiply(matrix);
    for (let i = 0; i < position.count; i += 1) {
      lowest = Math.min(lowest, point.fromBufferAttribute(position, i).multiplyScalar(KIT_UNIT).applyMatrix4(world).y);
    }
  }
  return lowest;
}

describe.each(kinds)("%s", (_kind, spec) => {
  it("touches the ground in every way it can rest, and never sinks into it", () => {
    for (const rest of [spec.rests.put, ...(spec.leaning ?? []).map((way) => way.rest), ...spec.rests.fallen]) {
      const lowest = lowestPoint(restOn(rest, FLAT), spec.pieces(rest.motion));
      expect(lowest, `rolled by ${rest.roll}`).toBeGreaterThan(-0.015);
      expect(lowest, `rolled by ${rest.roll}`).toBeLessThan(0.015);
    }
  });
});

describe.each(kinds.filter(([, { isSolid }]) => isSolid))("a solid %s", (_kind, spec) => {
  it("is put beside whatever stands in the way, never inside it, and nowhere if there is no room", () => {
    const blocks = [collideThing(spec, restOn(spec.rests.put, FLAT)), collideThing(spec, restOn(spec.rests.put, { ...FLAT, x: 3.7 }))].flat();
    const wish = { x: FLAT.x, z: FLAT.z, yaw: 0.2 };
    const spot = findSpot(spec, spec.rests.put, wish, { colliders: blocks, rise: 0, groundAt: () => 0 })!;
    const own = collideThing(spec, spot);
    expect(blocks.filter((block) => own.some((part) => overlap(part, block)))).toEqual([]);
    const wall = { ...blocks[0]!, x: wish.x / WORLD_SCALE, y: wish.z / WORLD_SCALE, halfW: 200, halfH: 200, reachX: 400, reachY: 400, top: 3 };
    expect(findSpot(spec, spec.rests.put, wish, { colliders: [wall], rise: 0, groundAt: () => 0 })).toBeNull();
  });
});

function inWorld(count: number) {
  const layout = createMap(count, 3);
  const extent = 12 * (3 + count);
  return { layout, areas: new ThingAreas(layout, planPlace(layout, { width: extent, depth: 36, centerX: extent / 2, centerZ: 84 })) };
}

describe("where things stand", () => {
  it("keeps its distance to the nearest wall or street when the office grows", () => {
    const [small, large] = [inWorld(2), inWorld(8)];
    const room = small.layout.rooms[1]!;
    const wallX = (room.rect.x + room.rect.w) * WORLD_SCALE;
    const grown = large.layout.rooms.find(({ id }) => id === room.id)!;
    const { frame, origin } = small.areas.frameAt(wallX - 0.4, (room.rect.y + 30) * WORLD_SCALE);
    const spot = moveSpot({ at: [wallX - 0.4, 0, (room.rect.y + 30) * WORLD_SCALE], turn: [0, 0, 0, 1] }, origin, -1);
    const moved = moveSpot(spot, large.areas.originOf(frame)!, 1);
    expect(moved.at[0]).toBeCloseTo((grown.rect.x + grown.rect.w) * WORLD_SCALE - 0.4, 6);
    expect(moved.at[2]).toBeCloseTo((grown.rect.y + 30) * WORLD_SCALE, 6);
    expect(large.areas.originOf({ ...frame, area: "room:gone" })).toBeNull();
  });

  it("resolves to the same place it was described from, everywhere", () => {
    const { areas } = inWorld(3);
    for (let x = -60; x < 90; x += 7.3) {
      for (let z = 40; z < 130; z += 6.1) {
        const { frame, origin } = areas.frameAt(x, z);
        expect(areas.originOf(frame)).toEqual(origin);
      }
    }
  });
});

describe("riding", () => {
  it.each([20, 60, 144])("never turns tighter than a bicycle can and gets where the rider steers, at %i fps", (fps) => {
    const dt = 1 / fps;
    for (const heading of [0.4, 1.6, 3.1, -2.4]) {
      let state = { angle: 0, speed: 0 };
      for (let time = 0; time < 5; time += dt) {
        const next = pedal(state, heading, 16, dt);
        const turned = Math.abs(next.angle - state.angle);
        if (turned > 1e-6) expect((next.speed * dt) / turned).toBeGreaterThan(TIGHTEST_TURN - 1e-6);
        state = next;
      }
      expect(Math.cos(state.angle - heading)).toBeGreaterThan(0.999);
      expect(state.speed).toBeGreaterThan(14);
    }
  });

  it("coasts to a stop when the rider stops pedalling", () => {
    let state = { angle: 1, speed: 10 };
    let distance = 0;
    for (let time = 0; time < 8; time += 0.05) {
      state = pedal(state, null, 16, 0.05);
      distance += state.speed * 0.05;
    }
    expect(state).toEqual({ angle: 1, speed: 0 });
    expect(distance).toBeGreaterThan(8);
  });
});

describe("what a client believes about things", () => {
  const id = "bicycle:entrance-1";

  it("shows a taken thing at once and gives way to the server when somebody else was faster", () => {
    const store = new ThingStore();
    store.expect({ type: "take_thing", id, x: 0, y: 0, isUsed: true }, "me");
    expect(store.heldBy("me")).toEqual({ id, step: 0, isUsed: true });
    store.update({ id, step: 0, place: { type: "held", by: "bob", isUsed: true } });
    expect(store.heldBy("me")).toBeNull();
    expect(store.heldBy("bob")).toEqual({ id, step: 0, isUsed: true });
    store.forget([id]);
    expect(store.get(id)).toBeNull();
  });

  it("adds what is done to a thing at once by the clock of the server, and keeps it until it goes home", () => {
    const store = new ThingStore(() => 5_000);
    const add = (what: string) => store.expect({ type: "make_thing", id, what, isKept: false, x: 0, y: 0, frame: { area: "street", isEast: false, isSouth: false }, spot: { at: [0, 0, 0], turn: [0, 0, 0, 1] }, flight: null }, "me");
    add("b");
    expect(store.get(id)?.place.type).toBe("left");
    store.expect({ type: "take_thing", id, x: 0, y: 0, isUsed: false }, "me");
    add("n");
    expect(store.heldBy("me")?.id).toBe(id);
    expect(store.get(id)?.made).toEqual([{ what: "b", at: 5_000 }, { what: "n", at: 5_000 }]);
    store.expect({ type: "finish_thing", id, departure: null }, "me");
    expect(store.get(id)?.made).toHaveLength(2);
  });

  it("goes back to its shelf as it is when somebody made it their own", () => {
    const store = new ThingStore(() => 5_000);
    const made = [{ what: "9abc", at: 1_000 }];
    const vase = { id, step: 0, made, place: { type: "held", by: "me", isUsed: false } } as const;
    store.update({ ...vase, made: [...made], isKept: true });
    store.expect({ type: "return_thing", id }, "me");
    expect(store.isHome(id)).toBe(true);
    expect(store.get(id)?.made).toEqual(made);
    store.update({ ...vase, made: [...made] });
    store.expect({ type: "return_thing", id }, "me");
    expect(store.get(id)).toBeNull();
  });

  it("puts a shared piece into the hands at once and marks it on the whole, which stays with its holder", () => {
    const store = new ThingStore(() => 5_000);
    store.update({ id, step: 0, made: [{ what: "oven", at: 1_000 }], place: { type: "held", by: "bob", isUsed: false } });
    store.expect({ type: "share_thing", id, kind: "pizza_slice", part: 1, x: 0, y: 0, frame: { area: "street", isEast: false, isSouth: false }, spot: { at: [0, 0, 0], turn: [0, 0, 0, 1] }, flight: null }, "me");
    expect(store.get(store.heldBy("me")!.id)?.made).toEqual([{ what: "oven", at: 1_000 }]);
    expect(store.get(id)?.made).toEqual([{ what: "oven", at: 1_000 }, { what: "shared1", at: 5_000 }]);
    expect(store.heldBy("bob")?.id).toBe(id);
  });

  it("draws a thing in the hands from the first frame somebody holds it, and never slices it open", () => {
    const shine = vi.spyOn(KitBatch.prototype, "shine");
    const store = new ThingStore();
    const carriage = { matrix: new THREE.Matrix4().makeTranslation(30, 0, 40), motion: AT_REST };
    const stage = new ThingStage(store, (avatarId) => (avatarId === "me" ? carriage : null), new BenchStore(() => undefined, () => 0), { heard: () => undefined, splashed: () => undefined, bump: () => undefined, launch: () => undefined, swish: () => undefined, hits: () => false, score: () => undefined });
    const { areas } = inWorld(2);
    stage.settle([], areas, [], new Nets([]));
    store.expect({ type: "take_thing", id, x: 0, y: 0, isUsed: true }, "me");
    stage.refresh(new Kit(openEverything()));
    const shown: THREE.Vector3[] = [];
    stage.root.traverse((mesh) => {
      if (!(mesh instanceof THREE.BatchedMesh)) return;
      for (let i = 0; i < mesh.instanceCount; i += 1) shown.push(new THREE.Vector3().setFromMatrixPosition(mesh.getMatrixAt(i, new THREE.Matrix4())));
    });
    expect(shown.length).toBeGreaterThan(0);
    expect(shine).toHaveBeenCalledWith(0, UNCUT);
    shine.mockRestore();
    for (const at of shown) expect(at.distanceTo(new THREE.Vector3(30, 0, 40))).toBeLessThan(2);
  });
});

describe("the shape of a thing for collisions", () => {
  it.each(KINDS.bicycle!.rests.fallen)("follows it when it stands, turns and falls over", (fallen) => {
    const spec = KINDS.bicycle!;
    const side = -Math.sign(fallen.roll);
    for (const yaw of [0, 1, 2.5, -2]) {
      const standing = collideThing(spec, restOn(spec.rests.put, { ...FLAT, yaw }));
      const lying = collideThing(spec, restOn(fallen, { ...FLAT, yaw }));
      expect(Math.max(...standing.map(({ top }) => top))).toBeGreaterThan(0.9);
      expect(Math.max(...lying.map(({ top }) => top))).toBeLessThan(0.65);
      const aside = { x: (FLAT.x + Math.cos(yaw) * side * 0.6) / WORLD_SCALE, y: (FLAT.z - Math.sin(yaw) * side * 0.6) / WORLD_SCALE };
      const gap = (colliders: typeof standing) => Math.min(...colliders.map((collider) => distanceToCollider(collider, aside.x, aside.y)));
      expect(gap(standing)).toBeGreaterThan(0);
      expect(gap(lying)).toBeLessThan(0);
    }
  });
});
