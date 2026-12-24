import { createCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { expect, it } from "vitest";
import { BubbleSwarm } from "./bubbleSwarm.ts";

const STEP = 1 / 30;
const STRAIGHT = new THREE.Quaternion();
const breath = { seed: 11, mouth: new THREE.Vector3(0, 1.5, 0), ahead: new THREE.Vector3(0, 0, 1), colliders: [], isGiant: false };

function watch(swarm: BubbleSwarm, seconds: number, people: readonly THREE.Vector3[] = []) {
  const seen: THREE.Vector3[] = [];
  for (let now = 0; now < seconds; now += STEP) {
    swarm.update(now, people, STRAIGHT);
    for (let i = 0; i < swarm.films.mesh.count; i += 1) {
      const matrix = new THREE.Matrix4();
      swarm.films.mesh.getMatrixAt(i, matrix);
      seen.push(new THREE.Vector3().setFromMatrixPosition(matrix));
    }
  }
  return seen;
}

it("shows everybody the same bubbles, and every one of them pops in the end", () => {
  const swarms = [0, 1].map(() => {
    const popped: THREE.Vector3[] = [];
    const swarm = new BubbleSwarm((at) => popped.push(at.clone()));
    swarm.blow(breath, 0);
    return { seen: watch(swarm, 12), popped, swarm };
  });
  expect(swarms[0]!.seen).toEqual(swarms[1]!.seen);
  expect(swarms[0]!.popped.length).toBeGreaterThan(8);
  expect(swarms[0]!.swarm.root.visible).toBe(false);
});

it("pops on whoever walks into them, and never floats through a wall", () => {
  const popped: THREE.Vector3[] = [];
  const swarm = new BubbleSwarm((at) => popped.push(at.clone()));
  swarm.blow(breath, 0);
  const alone = watch(swarm, 2.5).length;
  const crowded = new BubbleSwarm(() => undefined);
  crowded.blow(breath, 0);
  expect(watch(crowded, 2.5, [new THREE.Vector3(0, 0, 0.9)]).length).toBeLessThan(alone * 0.8);

  const walled = new BubbleSwarm(() => undefined);
  walled.blow({ ...breath, colliders: [createCollider(0, 1 / WORLD_SCALE, 5 / WORLD_SCALE, 0.1 / WORLD_SCALE, 3)] }, 0);
  for (const { z } of watch(walled, 12)) expect(z).toBeLessThan(0.93);
});

it("blows giant bubbles few at a time, that live longer and pop on whoever reaches in", () => {
  const giant = { ...breath, isGiant: true };
  const popped: number[] = [];
  const swarm = new BubbleSwarm((_at, radius) => popped.push(radius));
  swarm.blow(giant, 0);
  watch(swarm, 6);
  expect(swarm.films.mesh.count).toBe(2);
  expect(popped).toEqual([]);
  watch(swarm, 20);
  expect(popped).toHaveLength(2);
  for (const radius of popped) expect(radius).toBeGreaterThan(0.25);
});
