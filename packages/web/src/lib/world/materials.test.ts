import { expect, it } from "vitest";
import { Carver, type Finish } from "./carver.ts";
import { MATTE_CODE } from "./kitFormat.ts";
import { type Material, materialCode, MATERIALS } from "./materials.ts";

const GLASS_FROM = 100;
const UPRIGHT = [Math.PI / 2, 0, 0] as const;

function codesOf(draw: (a: Carver) => void): number[] {
  const carver = new Carver(1, 0);
  draw(carver);
  const { tone } = carver.build();
  return [...new Set(tone.filter((_, i) => i % 4 === 3))];
}

const board = (finish: Finish) => (a: Carver) => a.box([1.2, 0.1, 0.03], [0, 0, 0], 0x9a6d47, 0.002, finish);

it("gives every material codes of its own, below everything the shaders already read", () => {
  const codes = (Object.keys(MATERIALS) as Material[]).flatMap((material) => (["x", "y", "z"] as const).map((axis) => materialCode(material, axis)));
  expect(new Set(codes).size).toBe(codes.length);
  expect(Math.min(...codes)).toBeGreaterThan(0);
  expect(Math.max(...codes)).toBeLessThan(GLASS_FROM);
});

it("runs the grain along the board, wherever the board is turned", () => {
  expect(codesOf(board({ of: "oak" }))).toEqual([materialCode("oak", "x")]);
  expect(codesOf(board({ of: "oak", turn: [0, 0, Math.PI / 2] }))).toEqual([materialCode("oak", "y")]);
  expect(codesOf((a) => a.at([0, 0, 0], [0, Math.PI / 2, 0], () => board({ of: "oak" })(a)))).toEqual([materialCode("oak", "z")]);
  expect(codesOf(board({ of: "oak", grain: "y" }))).toEqual([materialCode("oak", "y")]);
});

it("runs the grain of a turned form along its axis, however flat it is", () => {
  expect(codesOf((a) => a.cylinder(0.4, 0.03, [0, 0, 0], 0x9a6d47, 0, 16, { of: "oak" }))).toEqual([materialCode("oak", "z")]);
  expect(codesOf((a) => a.cylinder(0.4, 0.03, [0, 0, 0], 0x9a6d47, 0, 16, { of: "oak", turn: UPRIGHT }))).toEqual([materialCode("oak", "y")]);
});

it("keeps the grain of a board that is cut in half to be mirrored", () => {
  expect(codesOf((a) => a.mirrored(() => a.box([0.3, 0.2, 0.03], [0, 0, 0], 0x9a6d47, 0, { of: "oak" })))).toEqual([materialCode("oak", "x")]);
});

it("leaves a form without a material as it was", () => {
  expect(codesOf(board({}))).toEqual([MATTE_CODE]);
});
