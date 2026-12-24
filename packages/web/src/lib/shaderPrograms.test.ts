import { expect, it, vi } from "vitest";
import type * as THREE from "three";
import { getShaderProgress, whenProgramsReady } from "./shaderPrograms.ts";

function program(ready: boolean) {
  return { isReady: () => ready, getUniforms: vi.fn(), getAttributes: vi.fn() };
}

function rendererWith(programs: unknown[]): THREE.WebGLRenderer {
  return { info: { programs } } as unknown as THREE.WebGLRenderer;
}

it("does not wait for a program that was deleted while it compiled", async () => {
  const compiled = program(true);
  const deleted = program(false);
  const programs = [compiled, deleted];
  const ready = whenProgramsReady(rendererWith(programs));
  expect(getShaderProgress()).toBe(0.5);
  programs.pop();
  await ready;
  expect(compiled.getUniforms).toHaveBeenCalled();
  expect(deleted.getUniforms).not.toHaveBeenCalled();
});

it("never moves the shader progress back when more shaders are requested", async () => {
  await whenProgramsReady(rendererWith([program(true)]));
  const before = getShaderProgress();
  void whenProgramsReady(rendererWith([program(true), program(false)]));
  expect(getShaderProgress()).toBe(before);
});
