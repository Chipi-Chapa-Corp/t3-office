import { expect, it, vi } from "vitest";
import type * as THREE from "three";
import { getShaderProgress, whenProgramsReady } from "./shaderPrograms.ts";

function program(ready: boolean) {
  return { isReady: () => ready, getUniforms: vi.fn(), getAttributes: vi.fn() };
}

function rendererWith(programs: unknown[]) {
  const gpu = { isBusy: false };
  const gl = {
    SIGNALED: 1,
    UNSIGNALED: 0,
    fenceSync: () => ({}),
    flush: () => {},
    deleteSync: () => {},
    getSyncParameter: () => (gpu.isBusy ? gl.UNSIGNALED : gl.SIGNALED),
  };
  return { gpu, renderer: { info: { programs }, getContext: () => gl } as unknown as THREE.WebGLRenderer };
}

it("does not wait for a program that was deleted while it compiled", async () => {
  const compiled = program(true);
  const deleted = program(false);
  const programs = [compiled, deleted];
  const { renderer } = rendererWith(programs);
  const ready = whenProgramsReady(renderer);
  expect(getShaderProgress()).toBe(0.5);
  programs.pop();
  await ready;
  expect(compiled.getUniforms).toHaveBeenCalledOnce();
  expect(deleted.getUniforms).not.toHaveBeenCalled();
});

it("answers at once when every program was used before", async () => {
  const { renderer } = rendererWith([program(true)]);
  await whenProgramsReady(renderer);
  expect(whenProgramsReady(renderer)).toBeNull();
});

it("does not read a program while the GPU is busy, because that would freeze the page", async () => {
  const compiled = program(true);
  const { gpu, renderer } = rendererWith([compiled]);
  gpu.isBusy = true;
  const ready = whenProgramsReady(renderer);
  await new Promise((resolve) => setTimeout(resolve, 40));
  expect(compiled.getUniforms).not.toHaveBeenCalled();
  gpu.isBusy = false;
  await ready;
  expect(compiled.getUniforms).toHaveBeenCalledOnce();
});

it("never moves the shader progress back when more shaders are requested", async () => {
  await whenProgramsReady(rendererWith([program(true)]).renderer);
  const before = getShaderProgress();
  void whenProgramsReady(rendererWith([program(true), program(false)]).renderer);
  expect(getShaderProgress()).toBe(before);
});
