import * as THREE from "three";
import { expect, it } from "vitest";
import { partitionGlass, shopGlass } from "../../world/glass.ts";
import { kitMaterials } from "../../world/kitBatch.ts";
import { surfaceMaterial } from "../../world/surfaces.ts";
import { facadeMaterial } from "../../world/townMesh.ts";
import { simplify } from "./simpleLook.ts";

const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;

it.each(Object.entries({ ...kitMaterials, surfaceMaterial, facadeMaterial, partitionGlass, shopGlass }))(
  "draws %s without the lighting that makes its full shader slow to compile",
  (_, material) => {
    const shader = { uniforms: {}, vertexShader, fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    const simple = simplify(shader, material).fragmentShader;
    expect(simple).toContain("simpleDiffuse");
    expect(simple).not.toMatch(/lights_physical|lights_fragment|PhysicalMaterial material/);
  },
);
