import { expect, it } from "vitest";
import { Carver, type Finish } from "./carver.ts";
import { MATTE_CODE, type PackedModel, packModel } from "./kitFormat.ts";
import { type Material, materialCode, MATERIALS } from "./materials.ts";
import { TEXTURE_NAMES, TEXTURES } from "./patterns/sheet.ts";
import { paintTextures } from "./patterns/textures.ts";

const GLASS_FROM = 100;
const SEEN_FROM_A_METRE = 0.003;
const FAINTEST = 0.035;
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

it("lays the grain along the finished model, as the shader reads it", () => {
  for (const turn of [[0, 0, 0], UPRIGHT, [0, Math.PI / 2, 0]] as const) {
    const carver = new Carver(1, 0);
    carver.cylinder(0.04, 0.9, [0, 0, 0], 0x9a6d47, 0, 12, { of: "oak", turn });
    const { tone, models } = packModel("rod", carver.build());
    const [{ low, high }] = models as [PackedModel];
    const spans = low.map((side, i) => high[i]! - side);
    expect((tone[3]! - 1) % 3).toBe(spans.indexOf(Math.max(...spans)));
  }
});

it("keeps the grain of a board that is cut in half to be mirrored", () => {
  expect(codesOf((a) => a.mirrored(() => a.box([0.3, 0.2, 0.03], [0, 0, 0], 0x9a6d47, 0, { of: "oak" })))).toEqual([materialCode("oak", "x")]);
});

it("leaves a form without a material as it was", () => {
  expect(codesOf(board({}))).toEqual([MATTE_CODE]);
});

function contrastFromAMetre(painted: Uint8ClampedArray, { texture, metres: [along, across], tones: [low, high] }: (typeof MATERIALS)[Material]): number {
  const { size } = TEXTURES;
  const [wide, tall] = [along, across].map((metres) => Math.max(1, Math.round((SEEN_FROM_A_METRE / metres) * size))) as [number, number];
  const start = TEXTURE_NAMES.indexOf(texture) * size * size;
  const spots = Array.from({ length: Math.floor(size / wide) * Math.floor(size / tall) }, (_, i) => {
    const [column, row] = [(i % Math.floor(size / wide)) * wide, Math.floor(i / Math.floor(size / wide)) * tall];
    let sum = 0;
    for (let y = row; y < row + tall; y += 1) for (let x = column; x < column + wide; x += 1) sum += painted[start + y * size + x]!;
    return low + ((high - low) * sum) / (wide * tall * 255);
  });
  const mean = spots.reduce((sum, spot) => sum + spot, 0) / spots.length;
  return Math.sqrt(spots.reduce((sum, spot) => sum + (spot - mean) ** 2, 0) / spots.length) / mean;
}

it("shows what a thing is made of from a metre away", () => {
  const painted = paintTextures();
  const faint = Object.entries(MATERIALS).map(([name, material]) => [name, contrastFromAMetre(painted, material)] as const).filter(([, contrast]) => contrast < FAINTEST);
  expect(faint).toEqual([]);
});
