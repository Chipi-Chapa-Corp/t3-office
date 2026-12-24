import { FULL_RACK, LANE, PIN, readShot, Roll } from "@t3-office/protocol/bowling";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { AISLE, FOUL_LINE, HALL, LANES, levelAt, STEPS } from "./hall.ts";
import { createLaneScene, CYCLE, poseLane, type Rack } from "./machine.ts";

const LANE_AT = LANES[1]!;

function finish(acrossMm: number): Roll {
  const roll = new Roll(readShot({ acrossMm, slopePer10000: 0, speedCm: 780, hookPer100: 0, ball: 2 }), FULL_RACK);
  while (!roll.isOver) roll.advance();
  return roll;
}

const leaving = [...Array(12).keys()].map((i) => finish(-330 + i * 30)).find(({ standing }) => standing.length > 0 && standing.length < 10)!;

function heightsDuring(roll: Roll, rack: Rack, second: number): THREE.Vector3[] {
  const scene = createLaneScene();
  poseLane(scene, LANE_AT, roll, second, rack);
  return scene.pins.map((matrix) => new THREE.Vector3().setFromMatrixPosition(matrix));
}

describe("the pin machine", () => {
  it("puts the standing pins back exactly where they stood and clears the rest", () => {
    const [before, after] = [heightsDuring(leaving, "keep", 0), heightsDuring(leaving, "keep", CYCLE.keep)];
    const standing = new Set(leaving.standing.map(({ spot }) => spot));
    for (const spot of standing) expect(after[spot]!.distanceTo(before[spot]!)).toBeLessThan(1e-6);
    const left = after.filter((at, spot) => !standing.has(spot) && at.y > LANE.pitFloor && at.z > FOUL_LINE - LANE.deckEnd);
    expect(left).toEqual([]);
  });

  it("sets a fresh rack on the spots", () => {
    const pins = heightsDuring(leaving, "fresh", CYCLE.fresh);
    FULL_RACK.forEach(({ x, z }, spot) => expect(pins[spot]!.distanceTo(new THREE.Vector3(LANE_AT - x, PIN.centre, FOUL_LINE - z))).toBeLessThan(1e-6));
  });

  it("comes down in front of a pin that rolled forward", () => {
    const { body } = leaving.pins.find(({ spot }) => !leaving.standing.some((pin) => pin.spot === spot))!;
    const lay = body.z;
    body.z = LANE.headPin - 0.9;
    const scene = createLaneScene();
    poseLane(scene, LANE_AT, leaving, 1, "keep");
    body.z = lay;
    expect(FOUL_LINE - new THREE.Vector3().setFromMatrixPosition(scene.sweep).z).toBeLessThan(LANE.headPin - 1);
  });

  it("never lets a pin jump", () => {
    for (const rack of ["keep", "fresh"] as const) {
      let last = heightsDuring(leaving, rack, 0);
      const changes = rack === "fresh" ? 1.9 : Infinity;
      for (let second = 1 / 60; second < CYCLE[rack]; second += 1 / 60) {
        const next = heightsDuring(leaving, rack, second);
        if (Math.abs(second - changes) > 1 / 60) expect(Math.max(...next.map((at, spot) => at.distanceTo(last[spot]!)))).toBeLessThan(0.16);
        last = next;
      }
    }
  });
});

describe("the hall", () => {
  it("keeps the lanes between the aisle and the wall", () => {
    expect(LANES.at(-1)! + LANE.halfReach).toBeLessThan(HALL.halfWidth - 0.3);
    expect(AISLE - 0.15 + HALL.halfWidth).toBeGreaterThan(1.4);
  });

  it("goes down from the entrance in steps a person can take", () => {
    const heights = Array.from({ length: 60 }, (_, i) => levelAt(STEPS.from + 0.5, HALL.gallery + 0.3 - i * 0.05));
    expect(heights[0]).toBe(HALL.drop);
    expect(heights.at(-1)).toBe(0);
    expect(Math.max(...heights.slice(1).map((height, i) => heights[i]! - height))).toBeLessThan(0.19);
  });
});
