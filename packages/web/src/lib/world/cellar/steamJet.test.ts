import * as THREE from "three";
import { expect, it } from "vitest";
import { SteamJet, STEAMS_MS } from "./steamJet.ts";

const [valve, ahead, eye] = [new THREE.Vector3(3, -2, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(4, -1.5, 4)];

function cloudAfter(sinceMs: number): THREE.Vector3[] {
  const jet = new SteamJet();
  jet.blow(valve, ahead, sinceMs, eye, 0);
  const matrix = new THREE.Matrix4();
  return Array.from({ length: jet.mesh.count }, (_, i) => {
    jet.mesh.getMatrixAt(i, matrix);
    expect(new THREE.Vector3().setFromMatrixColumn(matrix, 1).normalize().dot(eye.clone().sub(new THREE.Vector3().setFromMatrixPosition(matrix)).normalize())).toBeCloseTo(1);
    return new THREE.Vector3().setFromMatrixPosition(matrix);
  });
}

it("blows out of the valve into the room, rises, and is gone in the end", () => {
  const furthest = (cloud: THREE.Vector3[]) => Math.max(...cloud.map(({ x }) => x - valve.x));
  const [early, full] = [cloudAfter(150), cloudAfter(1200)];
  expect(furthest(early)).toBeLessThan(furthest(full));
  expect(furthest(full)).toBeGreaterThan(0.8);
  expect(Math.min(...full.map(({ x }) => x - valve.x))).toBeGreaterThan(-0.2);
  expect(Math.max(...cloudAfter(2400).map(({ y }) => y))).toBeGreaterThan(valve.y + 0.3);
  expect(cloudAfter(STEAMS_MS)).toHaveLength(0);
  expect(cloudAfter(1200)).toEqual(full);
});
