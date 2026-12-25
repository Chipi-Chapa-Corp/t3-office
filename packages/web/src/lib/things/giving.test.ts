import * as THREE from "three";
import { afterEach, beforeEach, expect, it } from "vitest";
import { namePot, noteThrown } from "../venues/pottery/making.ts";
import { formOf } from "../venues/pottery/potter.ts";
import { friendBefore } from "./giving.ts";
import { standWith, startTheClock, stopTheClock } from "./testing/standWith.ts";

const FEET = new THREE.Vector3(10, 0, 10);
const POT = namePot(formOf(1), 3);

beforeEach(stopTheClock);
afterEach(startTheClock);

it("finds the nearest person one looks at, on the same floor and within an arm's length", () => {
  const people = Object.entries({ me: [10, 0, 10], near: [10, 0, 11], nearer: [10.2, 0, 10.8], behind: [10, 0, 9.4], upstairs: [10, 3, 10.5], far: [10, 0, 12] } as const).map(([id, at]) => [id, new THREE.Vector3(...at)] as const);
  const without = (...gone: string[]) => people.filter(([id]) => !gone.includes(id));
  expect(friendBefore(FEET, 0, people, "me")?.[0]).toBe("nearer");
  expect(friendBefore(FEET, 0, without("nearer"), "me")?.[0]).toBe("near");
  expect(friendBefore(FEET, 0, without("nearer", "near"), "me")).toBeNull();
});

it("moves a pot from one pair of hands into another that is free, and nothing that is no gift", () => {
  const { store, hands, world, sent } = standWith(["ball"]);
  const hold = (id: string, by: string) => store.update({ id, step: 0, made: [{ what: noteThrown("Ann"), at: 0 }], place: { type: "held", by, isUsed: false } });
  hold("ball:home", world.selfId);
  expect(hands.giftFor("bo", world)).toBeNull();
  store.forget(["ball:home"]);
  hold(POT, world.selfId);
  expect(hands.giftFor("bo", world)).toBe(POT);
  hold("ball:home", "bo");
  expect(hands.giftFor("bo", world)).toBeNull();
  store.forget(["ball:home"]);
  hands.give(POT, "bo", world);
  expect(sent.at(-1)).toEqual({ type: "give_thing", id: POT, to: "bo" });
  expect([store.heldBy(world.selfId), store.heldBy("bo")?.id]).toEqual([null, POT]);
  expect(store.get(POT)!.made).toHaveLength(1);
});
