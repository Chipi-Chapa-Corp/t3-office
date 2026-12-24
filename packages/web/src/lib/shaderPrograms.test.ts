import { expect, it, vi } from "vitest";
import type { SceneRenderer } from "./render/gl/sceneRenderer.ts";
import { getShaderProgress, whenGpuFinishes, whenProgramsReady } from "./shaderPrograms.ts";

function program(isReady = () => true) {
  return { isReady, link: vi.fn() };
}

function rendererWith(programs: readonly ReturnType<typeof program>[], fence: object | null = {}) {
  const gpu = { isBusy: false };
  const gl = {
    SIGNALED: 1,
    UNSIGNALED: 0,
    fenceSync: () => fence,
    flush: () => {},
    deleteSync: () => {},
    getSyncParameter: (asked: object | null) => {
      if (!asked) throw new TypeError("parameter 1 is not of type 'WebGLSync'");
      return gpu.isBusy ? gl.UNSIGNALED : gl.SIGNALED;
    },
  };
  return { gpu, renderer: { programs, getContext: () => gl } as unknown as SceneRenderer };
}

it("links every program only after the last one compiled", async () => {
  let isCompiled = false;
  const fast = program();
  const slow = program(() => isCompiled);
  const ready = whenProgramsReady(rendererWith([fast, slow]).renderer);
  expect(getShaderProgress()).toBe(0.5);
  await new Promise((resolve) => setTimeout(resolve, 40));
  expect(fast.link).not.toHaveBeenCalled();
  isCompiled = true;
  await ready;
  expect(fast.link).toHaveBeenCalledOnce();
  expect(slow.link).toHaveBeenCalledOnce();
});

it("counts the shaders asked for later before it calls the work done", async () => {
  vi.resetModules();
  const fresh = await import("./shaderPrograms.ts");
  let isFirstCompiled = false;
  const programs = [program(() => isFirstCompiled)];
  const { renderer } = rendererWith(programs);
  const first = fresh.whenProgramsReady(renderer);
  programs.push(program(() => false), program(() => false), program(() => false));
  void fresh.whenProgramsReady(renderer);
  isFirstCompiled = true;
  await first;
  expect(fresh.getShaderProgress()).toBe(0.25);
});

it("answers at once when every program was used before", async () => {
  const { renderer } = rendererWith([program()]);
  await whenProgramsReady(renderer);
  expect(whenProgramsReady(renderer)).toBeNull();
});

it("does not hold back what is drawn with ready programs while others still compile", async () => {
  const ready = program();
  const programs = [ready];
  const { renderer } = rendererWith(programs);
  await whenProgramsReady(renderer);
  programs.push(program(() => false));
  expect(whenProgramsReady(renderer, [ready] as never)).toBeNull();
});

it("does not read a program while the GPU is busy, because that would freeze the page", async () => {
  const compiled = program();
  const { gpu, renderer } = rendererWith([compiled]);
  gpu.isBusy = true;
  const ready = whenProgramsReady(renderer);
  await new Promise((resolve) => setTimeout(resolve, 40));
  expect(compiled.link).not.toHaveBeenCalled();
  gpu.isBusy = false;
  await ready;
  expect(compiled.link).toHaveBeenCalledOnce();
});

it("never moves the shader progress back when more shaders are requested", async () => {
  await whenProgramsReady(rendererWith([program()]).renderer);
  const before = getShaderProgress();
  void whenProgramsReady(rendererWith([program(), program(() => false)]).renderer);
  expect(getShaderProgress()).toBe(before);
});

it("stops waiting for a graphics context that is gone", async () => {
  await expect(whenGpuFinishes(rendererWith([], null).renderer)).resolves.toBeUndefined();
});
