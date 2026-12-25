import * as THREE from "three";
import { expect, it } from "vitest";
import { Cutaway, cutawayUniforms } from "./cutaway.ts";
import { type Building, toWorldSpot } from "./plan.ts";
import { planShop } from "./shopPlan.ts";

const BUILDING: Building = { kind: "shop", x: 12.3, z: -4.7, rotY: 1.1, w: 9, d: 8, floors: 3, seed: 5, color: 0xb0654a, wall: "brick", style: "canal", roof: "step", sign: 2, address: null };

it("cuts away everything between the camera and an open room, also a building far in front of it", () => {
  const shop = planShop(BUILDING);
  const camera = new THREE.Vector3(shop.x + 20, 25, shop.z + 30);
  new Cutaway().update(camera, new THREE.Vector3(shop.x, shop.y, shop.z), false, shop, [BUILDING], "onFoot", 1);
  const { uRoomAt, uRoomReach } = cutawayUniforms;
  expect(uRoomReach.value).toBeGreaterThan(Math.hypot(camera.x - uRoomAt.value.x, camera.z - uRoomAt.value.z));
});

it("takes the ledges of a free wall away with it, and leaves the house next door alone", () => {
  const shop = planShop(BUILDING);
  const nextDoor: Building = { ...BUILDING, ...toWorldSpot(BUILDING, BUILDING.w, 0) };
  new Cutaway().update(new THREE.Vector3(shop.x + 20, 25, shop.z + 30), new THREE.Vector3(shop.x, shop.y, shop.z), false, shop, [BUILDING, nextDoor], "onFoot", 1);
  const { x: left, y: right } = cutawayUniforms.uRoomSides.value;
  expect(left).toBeGreaterThan(BUILDING.w / 2 + 0.25);
  expect(right).toBeLessThan(BUILDING.w / 2 + 0.1);
});

it("takes the whole roof off a high round room in a wide house, just above the person in it", () => {
  const house: Building = { ...BUILDING, w: 16 };
  const rotunda = { ...planShop(house), halfWidth: 5.5, height: 8.7 };
  const upstairs = 3;
  for (const up of [0, upstairs]) {
    new Cutaway().update(new THREE.Vector3(rotunda.x + 20, 25, rotunda.z + 30), new THREE.Vector3(rotunda.x, rotunda.y + up, rotunda.z), false, rotunda, [house], "onFoot", 1);
    const { uCut, uRoomSides } = cutawayUniforms;
    expect(uCut.value.x).toBeGreaterThan(up + 2.5);
    expect(uCut.value.x).toBeLessThan(up + 4.5);
    expect(uRoomSides.value.x).toBeGreaterThanOrEqual(house.w / 2);
    expect(uRoomSides.value.y).toBeGreaterThanOrEqual(house.w / 2);
  }
});
