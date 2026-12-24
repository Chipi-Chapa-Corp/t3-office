import * as THREE from "three";
import { expect, it } from "vitest";
import { FountainJets } from "./fountainJets.ts";
import type { Placement } from "./plan.ts";

const scale = 1.05;
const FOUNTAIN: Placement = { asset: "fountain", x: 12, y: 0.1, z: -7, rotY: 0.4, scale };
const TRIANGLES_BEFORE = 360;
const [BASIN, WATER_LINE, RIM] = [2.2, 0.44, 1.6];

function trianglesAt(jets: FountainJets, eye: THREE.Vector3, seconds: number): THREE.Vector3[][] {
  jets.update(eye, seconds);
  const mesh = jets.root.children[0] as THREE.InstancedMesh;
  const position = mesh.geometry.getAttribute("position");
  const place = new THREE.Matrix4();
  mesh.getMatrixAt(0, place);
  return Array.from({ length: position.count / 3 }, (_, i) => [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, i * 3 + k).applyMatrix4(place)));
}

const eyes = [new THREE.Vector3(12, 1.6, -1), new THREE.Vector3(4, 5, -12), new THREE.Vector3(30, 1.6, 9)];

it("the fountain's water rises over the upper bowl and falls into the basin, never beside it or below the water", () => {
  const jets = new FountainJets([FOUNTAIN]);
  const { x, y, z } = FOUNTAIN;
  for (const seconds of [0, 0.13, 7.77, 3601.4]) {
    const corners = trianglesAt(jets, eyes[0]!, seconds).flat();
    for (const corner of corners) {
      expect(Math.hypot(corner.x - x, corner.z - z)).toBeLessThan(BASIN * scale);
      expect(corner.y).toBeGreaterThan(y + (WATER_LINE - 0.02) * scale);
    }
    expect(Math.max(...corners.map((corner) => corner.y))).toBeGreaterThan(y + (RIM + 0.1) * scale);
    expect(Math.min(...corners.map((corner) => corner.y))).toBeLessThan(y + (WATER_LINE + 0.1) * scale);
  }
});

it("faces whoever looks at it, from every side, and costs no more than the old jets", () => {
  const jets = new FountainJets([FOUNTAIN]);
  for (const eye of eyes) {
    const triangles = trianglesAt(jets, eye, 2.3);
    expect(triangles.length).toBeLessThanOrEqual(TRIANGLES_BEFORE);
    const areas = triangles.map(([a, b, c]) => b!.clone().sub(a!).cross(c!.clone().sub(a!)).dot(eye.clone().sub(a!).normalize()));
    const facing = areas.reduce((sum, area) => sum + Math.max(0, area), 0);
    const turnedAway = areas.reduce((sum, area) => sum + Math.max(0, -area), 0);
    expect(turnedAway).toBeLessThan(facing * 0.01);
  }
});

it("keeps flowing", () => {
  const jets = new FountainJets([FOUNTAIN]);
  const before = trianglesAt(jets, eyes[0]!, 5).flat();
  const after = trianglesAt(jets, eyes[0]!, 5.05).flat();
  expect(before.filter((corner, i) => corner.distanceTo(after[i]!) > 0.003).length).toBeGreaterThan(before.length / 4);
});
