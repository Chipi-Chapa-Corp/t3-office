import * as THREE from "three";
import { beforeAll, expect, it, vi } from "vitest";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { KitBatch, UNCUT } from "./kitBatch.ts";
import { joinKits } from "./kitFormat.ts";
import { Kit } from "./kitMesh.ts";
import type { Placement } from "./plan.ts";
import { Bystander, Bystanders } from "./stepAside.ts";
import { openWorkshop } from "./workshop.ts";

const FRAME = 1 / 60;
const eye = new THREE.Vector3(0, 4, 10);
const post = () => new Bystander({ x: 0, y: 0, z: 2, rotY: 0 }, [0.2, 0.2], 3.4);
const parasol = () => new Bystander({ x: 0, y: 0, z: 2, rotY: 0 }, [1.4, 1.4], 2.7, 0.72);
const barrier = (rotY: number) => new Bystander({ x: 0, y: 0, z: 2, rotY }, [1, 0.1], 1.2);
const at = (x: number, z = 0) => new THREE.Vector3(x, 0, z);
const put = (asset: string, x: number, z: number, y = 0): Placement => ({ asset, x, y, z, rotY: 0, scale: 1 });
let kit: Kit;

beforeAll(() => {
  stubBrowser();
  kit = new Kit(joinKits([openWorkshop("town"), openWorkshop("greenery"), openWorkshop("shops")]));
}, 60_000);

it("draws nothing for a batch that holds nothing", () => {
  expect(new KitBatch(kit, [], "street").root.children).toEqual([]);
});

function watch(bystander: Bystander, focus: THREE.Vector3, seconds: number, from = eye): number {
  for (let t = 0; t < seconds; t += FRAME) bystander.react(from, focus, FRAME);
  return bystander.size;
}

it("goes away as a whole while it stands in front of the person", () => {
  expect(watch(post(), at(0), 0.3)).toBe(0);
});

it("stays when it stands behind or beside the person", () => {
  expect(watch(post(), at(0, 4), 0.3)).toBe(1);
  expect(watch(post(), at(2.5), 0.3)).toBe(1);
});

it("hides somebody with its wide top only where the top is in the way", () => {
  expect(watch(parasol(), at(1), 0.3, new THREE.Vector3(0, 1.6, 10))).toBe(1);
  expect(watch(parasol(), at(1), 0.3)).toBe(0);
  expect(watch(parasol(), at(0, 2.6), 0.3)).toBe(0);
});

it("leaves a round top standing that only reaches past the person's shoulder", () => {
  expect(watch(parasol(), at(1.5, 2.55), 0.3)).toBe(1);
  expect(watch(parasol(), at(1.5), 0.3)).toBe(0);
});

it("counts a long object by the side it shows", () => {
  expect(watch(barrier(0), at(1), 0.3)).toBe(0);
  expect(watch(barrier(Math.PI / 2), at(1), 0.3)).toBe(1);
});

it("comes back a moment after it hides nothing more, without blinking on the way", () => {
  const bystander = post();
  const sizes = Array.from({ length: 180 }, (_, i) => {
    bystander.react(eye, at(-3 + (i / 180) * 6), FRAME);
    return bystander.size;
  });
  const turns = sizes.filter((size, i) => i > 1 && Math.sign(size - sizes[i - 1]!) * Math.sign(sizes[i - 1]! - sizes[i - 2]!) < 0);
  expect(Math.min(...sizes)).toBe(0);
  expect(sizes.at(-1)).toBe(1);
  expect(turns).toEqual([]);
  watch(bystander, at(0), 0.3);
  expect(watch(bystander, at(1.2), 0.3)).toBe(0);
  expect(watch(bystander, at(1.2), 0.4)).toBe(1);
});

it("does not flicker while the person shifts from foot to foot at its edge", () => {
  const bystander = post();
  watch(bystander, at(0.5), 0.3);
  const sizes = Array.from({ length: 60 }, (_, i) => watch(bystander, at(i % 2 ? 0.55 : 0.75), FRAME * 4));
  expect(new Set(sizes).size).toBe(1);
});

it("stands still while the camera looks through the person's eyes", () => {
  expect(watch(post(), at(0, 1), 0.3, new THREE.Vector3(0, 1.6, 3))).toBe(1);
});

it("never slices what one can walk around in two steps, and keeps the clean cut for everything bigger", () => {
  const small = ["bench", "cafe_set", "barrier", "platform_934", "change_my_mind_desk", "tardis", "parasol", "lamp", "bollard"];
  const others = ["food_truck", "stall_fruit", "bus_stop", "oak_a", "hoop"];
  const props = [...small, ...others].map((asset, i) => put(asset, i * 10, 0));
  const street = new KitBatch(kit, props, "street");
  const signal = vi.spyOn(street, "signal");
  new Bystanders(kit, street, props, []);
  expect(signal.mock.calls.map(([index, , state]) => [props[index]!.asset, state])).toEqual(small.map((asset) => [asset, UNCUT]));
});

it("takes along what lies on an object and leaves what lies beside it", () => {
  const props = [put("book_box", 0, 2)];
  const things = [put("litter_bin", 0.1, 2, 1.3), put("litter_bin", 0.1, 2.1), put("litter_bin", 1.5, 2, 1.3)];
  const street = new KitBatch(kit, [...props, ...things], "street");
  const move = vi.spyOn(street, "move");
  const bystanders = new Bystanders(kit, street, props, things);
  for (let t = 0; t < 0.3; t += FRAME) bystanders.react(eye, at(0), FRAME);
  expect(new Set(move.mock.calls.map(([index]) => index))).toEqual(new Set([0, 1]));
  expect(move.mock.lastCall![2]).toBe(0);
});
