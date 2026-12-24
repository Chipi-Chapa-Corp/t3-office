import * as THREE from "three";
import { expect, it } from "vitest";
import { createSkyEnvironment } from "./skyEnvironment.ts";

const environment = createSkyEnvironment();
const faces = environment.image as unknown as readonly { readonly mipmaps: readonly THREE.CompressedTextureMipmap[] }[];

function brightness(face: number, level: number, u: number, v: number): readonly number[] {
  const { data, width } = faces[face]!.mipmaps[level]!;
  const at = (Math.floor(v * width) * width + Math.floor(u * width)) * 4;
  return [0, 1, 2].map((channel) => THREE.DataUtils.fromHalfFloat(data[at + channel]!));
}

const [EAST, WEST, UP, DOWN, SOUTH, NORTH] = [0, 1, 2, 3, 4, 5];

it("keeps the sky blue above, the ground dull below and the sun over the south-west", () => {
  const [red, , blue] = brightness(UP, 0, 0.9, 0.1);
  expect(blue).toBeGreaterThan(red! * 2);
  const ground = new THREE.Color(0x889984);
  brightness(DOWN, 0, 0.5, 0.5).forEach((value, channel) => expect(value).toBeCloseTo(ground.toArray()[channel]!, 2));
  for (const level of [1, 2]) {
    const facingSun = brightness(SOUTH, level, 0.5, 0.3)[0]!;
    expect(facingSun).toBeGreaterThan(brightness(NORTH, level, 0.5, 0.3)[0]!);
    expect(brightness(WEST, level, 0.5, 0.3)[0]!).toBeGreaterThan(brightness(EAST, level, 0.5, 0.3)[0]!);
  }
});

it("spreads light over rougher levels without making any", () => {
  const brightest = faces[0]!.mipmaps.map((_, level) =>
    Math.max(...faces.flatMap(({ mipmaps }) => Array.from(mipmaps[level]!.data as Uint16Array).filter((_, i) => i % 4 === 0).map(THREE.DataUtils.fromHalfFloat))),
  );
  expect(brightest).toEqual([...brightest].sort((a, b) => b - a));
});
