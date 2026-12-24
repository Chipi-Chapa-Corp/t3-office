import type * as THREE from "three";
import { expect, it } from "vitest";
import { kitMaterials, kitUniforms } from "./kitBatch.ts";
import { facadeMaterials } from "./townMesh.ts";

function wetIn(material: THREE.Material): number {
  const shader = { uniforms: {}, vertexShader: "", fragmentShader: "" } as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, null as never);
  return shader.uniforms.uWet!.value;
}

it("rains on the street and on the houses, never on what stands under a roof or lies in a hand", () => {
  kitUniforms.uWet.value = 1;
  const wet = Object.entries({ ...kitMaterials, ...facadeMaterials }).filter(([, material]) => wetIn(material) > 0);
  kitUniforms.uWet.value = 0;
  expect(wet.map(([setting]) => setting)).toEqual(["street", "outdoors"]);
});
