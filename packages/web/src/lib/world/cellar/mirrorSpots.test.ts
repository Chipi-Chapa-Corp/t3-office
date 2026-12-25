import { getOfficeFootprint } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createMap } from "../../physics/testing/officeMap.ts";
import { planPlace } from "../place.ts";
import { SHOP } from "../shopPlan.ts";
import { CEILING, middleOf } from "./leverPlan.ts";
import { castRay, type Landing } from "./mirrorSpots.ts";

const layout = createMap(3, 3);
const { cellar } = planPlace(layout, getOfficeFootprint(layout)).plan;
const ball = new THREE.Vector3(0, 2.1, middleOf(cellar));

function castAll(people: readonly THREE.Vector3[]): Landing[] {
  return Array.from({ length: 600 }, (_, i) => {
    const lift = 1 - (2 * (i + 0.5)) / 600;
    const flat = Math.sqrt(1 - lift * lift);
    const landing: Landing = { at: new THREE.Vector3(), facing: new THREE.Vector3(), far: 0, longest: 0 };
    castRay(cellar, ball, new THREE.Vector3(Math.cos(i * 2.4) * flat, lift, Math.sin(i * 2.4) * flat), people, landing);
    return landing;
  });
}

const offSurface = ({ x, y, z }: THREE.Vector3) => Math.min(cellar.halfWidth - Math.abs(x), y, CEILING - y, SHOP.front - z, z - cellar.back);

describe("the spots of the mirror ball", () => {
  it("lie on the walls, the floor and the ceiling of an empty room, facing the ball", () => {
    for (const { at, facing } of castAll([])) {
      expect(offSurface(at)).toBeGreaterThan(0);
      expect(offSurface(at)).toBeLessThan(0.02);
      expect(ball.clone().sub(at).dot(facing)).toBeGreaterThan(0);
    }
  });

  it("stop at a person, on the side turned to the ball, and leave the wall behind dark", () => {
    const person = new THREE.Vector3(1.2, 0, middleOf(cellar) + 0.5);
    const onPerson = castAll([person]).filter(({ at }) => offSurface(at) > 0.02);
    expect(onPerson.length).toBeGreaterThan(3);
    for (const { at, facing } of onPerson) {
      expect(Math.hypot(at.x - person.x, at.z - person.z)).toBeCloseTo(0.2, 3);
      expect(at.y).toBeLessThan(1.7);
      expect(ball.clone().sub(at).dot(facing)).toBeGreaterThan(0);
    }
  });
});
