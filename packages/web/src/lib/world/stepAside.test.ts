import * as THREE from "three";
import { expect, it } from "vitest";
import { Bystander } from "./stepAside.ts";

const FRAME = 1 / 60;
const eye = new THREE.Vector3(0, 4, 10);
const post = () => new Bystander(new THREE.Vector3(0, 0, 2), 0.2, 3.4, 0);
const parasol = () => new Bystander(new THREE.Vector3(0, 0, 2), 1.4, 2.7, 0.72);
const at = (x: number, z = 0) => new THREE.Vector3(x, 0, z);

function watch(bystander: Bystander, focus: THREE.Vector3, seconds: number): number {
  for (let t = 0; t < seconds; t += FRAME) bystander.react(eye, focus, true, FRAME);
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
  const low = new THREE.Vector3(0, 1.6, 10);
  const seen = parasol();
  for (let t = 0; t < 0.3; t += FRAME) seen.react(low, at(1), true, FRAME);
  expect(seen.size).toBe(1);
  expect(watch(parasol(), at(1), 0.3)).toBe(0);
  expect(watch(parasol(), at(0, 2.6), 0.3)).toBe(0);
});

it("leaves a round top standing that only reaches past the person's shoulder", () => {
  expect(watch(parasol(), at(1.5, 2.55), 0.3)).toBe(1);
  expect(watch(parasol(), at(1.5), 0.3)).toBe(0);
});

it("comes back only when the person is clearly past, without blinking on the way", () => {
  const bystander = post();
  const sizes = Array.from({ length: 180 }, (_, i) => {
    bystander.react(eye, at(-3 + (i / 180) * 6), true, FRAME);
    return bystander.size;
  });
  const turns = sizes.filter((size, i) => i > 1 && Math.sign(size - sizes[i - 1]!) * Math.sign(sizes[i - 1]! - sizes[i - 2]!) < 0);
  expect(Math.min(...sizes)).toBe(0);
  expect(sizes.at(-1)).toBe(1);
  expect(turns).toEqual([]);
});

it("does not flicker while the person shifts from foot to foot at its edge", () => {
  const bystander = post();
  watch(bystander, at(0.5), 0.3);
  const sizes = Array.from({ length: 60 }, (_, i) => watch(bystander, at(i % 2 ? 0.55 : 0.75), FRAME * 4));
  expect(new Set(sizes).size).toBe(1);
});

it("stands still while the camera looks through the person's eyes", () => {
  const bystander = post();
  expect(bystander.react(eye, at(0), false, FRAME)).toBe(false);
  expect(bystander.size).toBe(1);
});
