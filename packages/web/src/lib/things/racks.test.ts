import { type PlacedFurniture, planWorkstations, spareOf, ThingIdSchema, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMap } from "../physics/testing/officeMap.ts";
import { homeSpot } from "./homes.ts";
import { Nets } from "./nets.ts";
import { stockDesks, stockRacks } from "./racks.ts";
import { areas, HERE, standWith, startTheClock, stopTheClock } from "./testing/standWith.ts";

const EYES = 1.62;
const HALF_DEPTH = 0.3;
const RACK_AT = { x: HERE.x, z: HERE.z - 1 };
const rack: PlacedFurniture = { id: "furn-1", kind: "ride_rack", x: RACK_AT.x / WORLD_SCALE, y: RACK_AT.z / WORLD_SCALE, rotation: 0, lit: true };
const homes = stockRacks([rack], () => 0);

beforeEach(stopTheClock);
afterEach(startTheClock);

function standAtRack() {
  const stand = standWith([]);
  stand.stage.furnish(homes);
  stand.stage.refresh(null);
  const { self } = stand.world;
  return {
    ...stand,
    stepTo(x: number, z: number) {
      Object.assign(self, { x: x / WORLD_SCALE, y: z / WORLD_SCALE });
    },
    lookAt([x, y, z]: readonly [number, number, number], astray = 0) {
      const origin = new THREE.Vector3(self.x * WORLD_SCALE, EYES, self.y * WORLD_SCALE);
      const direction = new THREE.Vector3(x, y, z).sub(origin).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), astray);
      self.angle = Math.atan2(direction.x, direction.z);
      Object.assign(stand.world, { sight: new THREE.Ray(origin, direction) });
    },
  };
}

const middleOf = (id: string): readonly [number, number, number] => {
  const { at } = homeSpot(homes.find((home) => home.id === id)!);
  return [at[0], at[1] + (id.startsWith("skateboard") ? 0 : 0.15), at[2]];
};
const spotsInFront = [-0.7, -0.35, 0, 0.35, 0.7].flatMap((side) => [0.4, 0.7, 1].map((out) => [RACK_AT.x + side, RACK_AT.z + HALF_DEPTH + out] as const));

describe("a rack one can take from", () => {
  it("offers whatever is looked at, from every place one can stand at", () => {
    const { stepTo, lookAt, hands, world } = standAtRack();
    for (const [x, z] of spotsInFront) {
      stepTo(x, z);
      for (const { id } of homes) {
        if (Math.hypot(middleOf(id)[0] - x, middleOf(id)[2] - z) > 2.2) continue;
        lookAt(middleOf(id));
        expect(hands.noticed(world, Infinity), `${id} from ${x - RACK_AT.x}, ${z - RACK_AT.z}`).toBe(id);
      }
    }
  });

  it("forgives an aim that is a few degrees off", () => {
    const { lookAt, hands, world } = standAtRack();
    for (const { id } of homes) for (const astray of [-0.06, 0.06]) {
      lookAt(middleOf(id), astray);
      expect(hands.noticed(world, Infinity)).toBe(id);
    }
  });

  it("hands over the thing it names, even when something else to use stands closer", () => {
    const { lookAt, hands, world, store } = standAtRack();
    const { id } = homes[1]!;
    lookAt(middleOf(id));
    expect(hands.noticed(world, 0)).toBe(id);
    expect(hands.pressUse(world, 0)).toBe(true);
    expect(store.heldBy(world.selfId)?.id).toBe(id);
  });

  it("names nothing it would not hand over, when something else stands closer and nothing is looked at", () => {
    const { hands, world } = standAtRack();
    expect(hands.noticed(world, 0)).toBeNull();
    expect(hands.pressUse(world, 0)).toBe(false);
  });

  it("offers the one in front of somebody who has no pointer", () => {
    const { stepTo, hands, world } = standAtRack();
    world.self.angle = Math.PI;
    for (const { id, x } of homes) {
      stepTo(x, RACK_AT.z + HALF_DEPTH + 0.5);
      expect(hands.noticed(world, Infinity)).toBe(id);
    }
  });

  it("leaves an empty place, takes the thing back there and nowhere else", () => {
    const { lookAt, press, store, stage, hands, world } = standAtRack();
    const board = homes[0]!.id;
    lookAt(middleOf(board));
    const { x, y } = world.self;
    press("E");
    expect(world.self).toMatchObject({ x, y });
    expect(store.heldBy("me")?.id).toBe(board);
    expect(stage.vacancies.map(({ id }) => id)).toEqual([board]);
    lookAt(middleOf(board));
    expect(hands.hint(world, Infinity)).toMatchObject({ title: "Skateboard", side: -1, keys: [["E", "Put back"]] });
    press("E");
    expect(store.get(board)).toBeNull();
    expect(stage.vacancies).toEqual([]);
  });

  it("names a thing on the side where nothing else hangs, above it between two others, whatever lies far behind it", () => {
    const { lookAt, hands, world, stage } = standAtRack();
    stage.settle([{ id: "book:far", x: RACK_AT.x - 0.9, y: 0, z: RACK_AT.z - 4, rotY: 0 }], areas, [], new Nets([]));
    const sides = homes.map(({ id }) => {
      lookAt(middleOf(id));
      return hands.hint(world, Infinity)!.side;
    });
    expect(sides).toEqual([-1, undefined, 1]);
  });

  it("has another one for everybody who comes to an empty place", () => {
    const { lookAt, press, store, stage, hands, world } = standAtRack();
    const board = homes[0]!.id;
    store.update({ id: board, step: 0, place: { type: "held", by: "bob", isUsed: true } });
    stage.refresh(null);
    lookAt(middleOf(board));
    expect(hands.hint(world, Infinity)!.keys).toEqual([["E", "Take another"]]);
    press("E");
    expect(store.heldBy("bob")?.id).toBe(board);
    expect(store.heldBy("me")?.id).toBe(spareOf("skateboard", "me"));
    lookAt(middleOf(board));
    press("Q");
    expect(store.heldBy("me")).toBeNull();
    expect(store.heldBy("bob")?.id).toBe(board);
  });

  it("gives a click or a tap only what is under it, and takes it back at its own place", () => {
    const { lookAt, store, hands, world } = standAtRack();
    const blades = homes[1]!.id;
    lookAt([RACK_AT.x, 0, RACK_AT.z + 1.2]);
    expect(hands.pressSight(world)).toBe(false);
    lookAt(middleOf(blades));
    expect(hands.pressSight(world)).toBe(true);
    expect(store.heldBy("me")).toMatchObject({ id: blades, isUsed: true });
    lookAt(middleOf(homes[2]!.id));
    expect(hands.pressSight(world)).toBe(false);
    lookAt(middleOf(blades));
    expect(hands.pressSight(world)).toBe(true);
    expect(store.get(blades)).toBeNull();
  });
});

it("every desk has a cup of its own on its top", () => {
  const layout = createMap(3, 3);
  const desks = planWorkstations(layout).map(({ desk }) => desk);
  const cups = stockDesks(layout);
  expect(desks.length).toBeGreaterThan(0);
  expect(new Set(cups.map(({ id }) => ThingIdSchema.parse(id))).size).toBe(desks.length);
  for (const [i, { x, z }] of cups.entries()) {
    expect(Math.abs(x - desks[i]!.x)).toBeLessThan(1.9 * desks[i]!.sx);
    expect(Math.abs(z - desks[i]!.z)).toBeLessThan(0.65 * desks[i]!.sz);
  }
});
