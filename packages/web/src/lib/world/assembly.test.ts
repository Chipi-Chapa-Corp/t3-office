import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { assemble } from "./assembly.ts";
import { Carver } from "./carver.ts";
import { TO_UNIT } from "./kitFormat.ts";

const brick = () => {
  const a = new Carver(1, 0);
  a.box([0.2, 0.4, 0.6], [0.5, 0, 0.3], 0xff0000);
  return a.build();
};
const reachOf = ({ position }: { readonly position: Int16Array }, axis: number) => {
  const values = [...position].filter((_, i) => i % 4 === axis).map((value) => value / TO_UNIT);
  return [Math.min(...values), Math.max(...values)];
};

describe("a model put together from finished parts", () => {
  it("has every part where its matrix says, faces and all, and leaves the parts as they were", () => {
    const part = brick();
    const untouched = [...part.position];
    const both = assemble([{ geometry: part, matrix: null }, { geometry: part, matrix: new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, 2, 0) }]);
    expect([...part.position]).toEqual(untouched);
    expect(both.position.length).toBe(part.position.length * 2);
    expect(both.index.length).toBe(part.index.length * 2);
    expect(Math.max(...both.index)).toBe(both.position.length / 4 - 1);
    const [low, high] = reachOf(both, 1);
    expect(low).toBeCloseTo(0, 2);
    expect(high).toBeCloseTo(2.6, 2);
    const turned = { position: both.position.subarray(part.position.length) };
    expect(reachOf(turned, 2)[0]).toBeCloseTo(-0.6, 2);
    expect(reachOf(turned, 0)[1]).toBeCloseTo(0.2, 2);
    for (let i = 0; i < both.normal.length; i += 4) expect(Math.hypot(both.normal[i]!, both.normal[i + 1]!, both.normal[i + 2]!)).toBeCloseTo(127, -1);
  });

  it("keeps fine trim bright next to a shaded body, in the same place", () => {
    const draw = (isTrim: boolean) => {
      const a = new Carver(1, 0.5);
      a.box([1, 1, 0.1], [0, 0, 0.05], 0xffffff);
      a.at([0, 0, 0.1], [0, 0, 0], () => (isTrim ? a.trim : a).box([0.02, 0.8, 0.002], [0, 0, 0.001], 0xffffff));
      return a.build();
    };
    const [plain, trimmed] = [draw(false), draw(true)];
    expect(reachOf(trimmed, 1)).toEqual(reachOf(plain, 1));
    expect(trimmed.index.length).toBe(plain.index.length);
    const deepestOf = ({ position }: ReturnType<typeof draw>, from: number) => Math.max(...position.filter((_, i) => i >= from && i % 4 === 3));
    const trimFrom = trimmed.position.length - plain.position.length / 2;
    expect(deepestOf(trimmed, trimFrom)).toBe(0);
    expect(deepestOf(plain, trimFrom)).toBeGreaterThan(0);
  });

  it("knows how deep every corner of a shelf lies, and leaves its paint clean", () => {
    const a = new Carver(1, 0.5);
    a.box([1, 0.02, 1.6], [0, 0.2, 0.8], 0x9a6d47);
    a.box([1, 0.4, 0.02], [0, 0, 0.6], 0x9a6d47);
    a.box([1, 0.4, 0.02], [0, 0, 0.9], 0x9a6d47);
    const { position, normal, tone } = a.build();
    const depthsOf = (isWanted: (y: number, z: number, up: number) => boolean) =>
      Array.from({ length: position.length / 4 }, (_, i) => i * 4).filter((i) => isWanted(position[i + 1]! / TO_UNIT, position[i + 2]! / TO_UNIT, normal[i + 1]!)).map((i) => position[i + 3]!);
    const onLowerBoard = (y: number, up: number) => Math.abs(y - 0.61) < 0.002 && up > 100;
    const [atTheBack, atTheFront] = [depthsOf((y, z, up) => onLowerBoard(y, up) && z < -0.19), depthsOf((y, z, up) => onLowerBoard(y, up) && z > 0.19)];
    expect(atTheBack.length).toBeGreaterThan(0);
    expect(Math.min(...atTheBack)).toBeGreaterThan(Math.max(...atTheFront) + 10);
    expect(new Set(Array.from({ length: tone.length / 4 }, (_, i) => tone.subarray(i * 4, i * 4 + 3).join()))).toEqual(new Set(["154,109,71"]));
  });
});
