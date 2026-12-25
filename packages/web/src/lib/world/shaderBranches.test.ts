import * as THREE from "three";
import { expect, it } from "vitest";
import { PAINTED_FRAGMENT, SHADOW_CHUNKS } from "../render/gl/paintedLight.ts";
import { BEAM_GLSL } from "./beam.ts";
import { createGlazingMaterial } from "./glazing.ts";
import { SKY_GLSL } from "./sky.ts";
import { createWorldSwatches } from "./swatches.ts";

const UNIFORM = /uniform\s+(?:(?:highp|mediump|lowp)\s+)?\w+\s+(\w+)\s*(?:\[[^\]]*\])?\s*;/g;
const BRANCH = /\bif\s*\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g;
const NAME = /(?<![\w.])[A-Za-z_]\w*(?!\w*\s*\()/g;

function branchesOfUniforms(source: string): string[] {
  const uniforms = new Set([...source.matchAll(UNIFORM)].map(([, name]) => name!));
  return [...source.matchAll(BRANCH)].flatMap(([branch, condition]) => {
    const names = condition!.match(NAME) ?? [];
    return names.length > 0 && names.every((name) => uniforms.has(name)) ? [branch] : [];
  });
}

const VARYING = /varying\s+(\w+\s+\w+)\s*;/g;
const varyingsOf = (source: string): string[] => [...source.matchAll(VARYING)].map(([, varying]) => varying!);

const materialOf = (drawable: THREE.Object3D) => (drawable as THREE.Mesh).material as THREE.Material;

function sourceOf(material: THREE.Material): { readonly vertexShader: string; readonly fragmentShader: string } {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: PAINTED_FRAGMENT };
  material.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, null!);
  return shader;
}

it("recognises a branch that graphics drivers compile once more for every value", () => {
  expect(branchesOfUniforms("uniform float uOpen;\nif (uOpen > 0.0) open();")).toHaveLength(1);
  expect(branchesOfUniforms("uniform vec4 uRoom;\nif (uRoom.w > 0.0) open();")).toHaveLength(1);
  expect(branchesOfUniforms("uniform float uOpen;\nif (distance(spot, eye) < uOpen) open();")).toHaveLength(0);
});

it("lets no uniform decide a branch of the world on its own", () => {
  const sources = [...createWorldSwatches().map((drawable) => sourceOf(materialOf(drawable)).fragmentShader), ...PAINTED_FRAGMENT, ...Object.values(SHADOW_CHUNKS), SKY_GLSL, BEAM_GLSL];
  expect(sources.flatMap(branchesOfUniforms)).toEqual([]);
});

it("hands every fragment of the world only what its corners pass on, by the same name and type", () => {
  for (const material of [...createWorldSwatches().map(materialOf), createGlazingMaterial()]) {
    const { vertexShader, fragmentShader } = sourceOf(material);
    const passed = varyingsOf(vertexShader);
    expect(varyingsOf(fragmentShader).filter((varying) => !passed.includes(varying))).toEqual([]);
  }
});
