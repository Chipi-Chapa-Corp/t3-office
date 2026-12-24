import { createCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { expect, it } from "vitest";
import { Confetti } from "./confetti.ts";

const DT = 1 / 60;

function popUnder(ground: (x: number, z: number) => number, seconds: number) {
  const table = createCollider(0, 1 / WORLD_SCALE, 3 / WORLD_SCALE, 0.4 / WORLD_SCALE, 0.8);
  const world = { colliders: [table], rise: 0, groundAt: ground };
  const confetti = new Confetti();
  confetti.pop({ seed: 5, mouth: new THREE.Vector3(0, 1.6, 0), ahead: new THREE.Vector3(0, 0.8, 0.6), world }, 0);
  let highest = 0;
  for (let now = DT; now < seconds; now += DT) {
    confetti.update(now, DT, world);
    highest = Math.max(highest, ...confetti.pieces.map(({ at }) => at.y));
  }
  return { confetti, highest };
}

it("confetti flies up, and all of it settles on the ground or on what stands there", () => {
  const { confetti, highest } = popUnder(() => 0.2, 12);
  expect(highest).toBeGreaterThan(2.4);
  expect(confetti.pieces.length).toBeGreaterThan(100);
  const onTable = confetti.pieces.filter(({ at }) => Math.abs(at.y - 0.8) < 0.03).length;
  const onGround = confetti.pieces.filter(({ at }) => Math.abs(at.y - 0.2) < 0.03).length;
  expect(onTable).toBeGreaterThan(5);
  expect(onTable + onGround).toBe(confetti.pieces.length);
});

it("settled confetti is swept away after a while", () => {
  expect(popUnder(() => 0, 70).confetti.pieces).toEqual([]);
});
