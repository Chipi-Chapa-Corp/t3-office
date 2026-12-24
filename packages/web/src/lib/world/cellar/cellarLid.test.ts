import * as THREE from "three";
import { getOfficeFootprint } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { createMap } from "../../physics/testing/officeMap.ts";
import { planPlace } from "../place.ts";
import { toLocalSpot, toWorldSpot } from "../plan.ts";
import { SHOP } from "../shopPlan.ts";
import { SurfaceBuilder } from "../surfaceBuilder.ts";
import { laySurface } from "../surfaces.ts";
import { CellarLid, holeOver } from "./cellarLid.ts";
import { LAWN_OVER_FLOOR } from "./cellarPlan.ts";

const layout = createMap(3, 3);
const painter = new SurfaceBuilder(0);
const { cellar } = planPlace(layout, getOfficeFootprint(layout), painter).plan;
const packed = painter.pack();
const EYES = [[0, 9, 6], [9, 7, -4], [-8, 5, -9], [3, 14, -4], [-2, 4.5, 11]] as const;
const MARGIN = 0.06;

const eyeAt = ([across, up, out]: readonly [number, number, number]) => {
  const { x, z } = toWorldSpot(cellar, across, out);
  return new THREE.Vector3(x, cellar.y + up, z);
};

function floorSeenThrough(eye: THREE.Vector3, x: number, z: number, margin: number): boolean {
  const deeper = LAWN_OVER_FLOOR / (eye.y - cellar.y - LAWN_OVER_FLOOR);
  const [top, floor] = [toLocalSpot(cellar, x, z), toLocalSpot(cellar, x + (x - eye.x) * deeper, z + (z - eye.z) * deeper)];
  const walls = [
    [top.across, floor.across, -cellar.halfWidth, cellar.halfWidth],
    [top.out, floor.out, cellar.back, SHOP.front],
  ] as const;
  const spans = walls.map(([from, to, low, high]) => [(low - margin - from) / (to - from), (high + margin - from) / (to - from)].sort((a, b) => a - b));
  return Math.max(0, ...spans.map(([enters]) => enters!)) < Math.min(1, ...spans.map(([, leaves]) => leaves!));
}

function areaOf({ geometry, visible }: THREE.Mesh): number {
  if (!visible) return 0;
  const [position, index] = [geometry.getAttribute("position"), geometry.getIndex()!];
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let area = 0;
  for (let i = 0; i < Math.min(index.count, geometry.drawRange.count); i += 3) {
    [a, b, c].forEach((corner, k) => corner.fromBufferAttribute(position, index.getX(i + k)));
    area += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return area;
}

describe("the ground over the cellar", () => {
  it.each(EYES)("opens where it hides the room, and nowhere else, seen from %f, %f, %f", (...from) => {
    const eye = eyeAt(from);
    const hole = holeOver(cellar, eye, 1);
    for (let across = -14; across <= 14; across += 0.53) {
      for (let out = -18; out <= 10; out += 0.53) {
        const { x, z } = toWorldSpot(cellar, across, out);
        const isOpen = hole.every(([awayX, awayZ, limit]) => x * awayX + z * awayZ < limit);
        if (floorSeenThrough(eye, x, z, -MARGIN)) expect(isOpen, `${across}, ${out}`).toBe(true);
        if (!floorSeenThrough(eye, x, z, MARGIN)) expect(isOpen, `${across}, ${out}`).toBe(false);
      }
    }
  });

  it("lies complete again once nobody is down there", () => {
    const ground = laySurface(packed);
    const lid = new CellarLid(cellar, [ground]);
    const visible = () => areaOf(ground) + lid.root.children.reduce((sum, patch) => sum + areaOf(patch as THREE.Mesh), 0);
    const whole = visible();
    const opened = EYES.map((from) => {
      lid.lift(eyeAt(from), 1);
      return whole - visible();
    });
    expect(Math.min(...opened)).toBeGreaterThan(cellar.halfWidth * 2 * (SHOP.front - cellar.back) * 0.99);
    lid.lift(eyeAt(EYES[0]), 0);
    expect(visible()).toBeCloseTo(whole, 1);
  });
});
