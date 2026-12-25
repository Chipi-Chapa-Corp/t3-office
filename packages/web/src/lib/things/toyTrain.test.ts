import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { TOY_TRAIN } from "./toyTrain.ts";

const TABLE = { x: 0.735, z: 0.49 };
const FRAME = 1 / 60;
const DERAILED = 3;
const { lasts, parts } = TOY_TRAIN.moves!;

function placed(part: number, state: number, seconds: number): THREE.Matrix4 {
  const { shift, turn } = parts[part]!.pose({ state, seconds, clock: 0, hour: 12 });
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn!)).setPosition(...shift!);
}
const uprightness = (at: THREE.Matrix4) => at.elements[5]!;
const spotOf = (at: THREE.Matrix4) => new THREE.Vector3().setFromMatrixPosition(at);

describe("the toy train", () => {
  it.each([0, 1, 2, 3])("never jumps and never falls off the table: run %i", (state) => {
    for (const [part] of parts.entries()) {
      let last = spotOf(placed(part, state, 0));
      for (let seconds = FRAME; seconds <= lasts; seconds += FRAME) {
        const now = spotOf(placed(part, state, seconds));
        expect(now.distanceTo(last)).toBeLessThan(0.12);
        expect(Math.abs(now.x)).toBeLessThan(TABLE.x);
        expect(Math.abs(now.z)).toBeLessThan(TABLE.z);
        last = now;
      }
    }
  });

  it("starts every run where the one before left it", () => {
    for (const [part] of parts.entries()) {
      for (const state of [0, 1, 2, 3]) {
        const [end, start] = [placed(part, state, lasts), placed(part, (state + 1) % 4, 0)];
        end.elements.forEach((value, i) => expect(value).toBeCloseTo(start.elements[i]!, 4));
      }
    }
  });

  it("leaves the rails only at full steam: the engine lies on its side, the last wagon keeps the track", () => {
    const [engine, , logs] = [0, 1, 2].map((part) => placed(part, DERAILED, lasts));
    expect(Math.abs(uprightness(engine!))).toBeLessThan(0.1);
    expect(uprightness(logs!)).toBeCloseTo(1, 4);
    expect(spotOf(logs!).length()).toBeCloseTo(0.38, 3);
    for (const state of [1, 2]) for (const [part] of parts.entries()) expect(uprightness(placed(part, state, lasts / 2))).toBeCloseTo(1, 4);
  });
});
