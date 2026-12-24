import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { ShaderGate } from "./shaderGate.ts";

it("lets a drawable through in the same frame when its shaders already exist", () => {
  const gate = new ShaderGate(() => null);
  const mesh = new THREE.Mesh();
  gate.request([mesh]);
  expect(gate.isOpenFor(mesh)).toBe(true);
});

it("holds a drawable until its shaders are compiled and asks for them once", async () => {
  let finish = () => {};
  const compile = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
  const gate = new ShaderGate(compile);
  const mesh = new THREE.Mesh();
  const compiling = gate.request([mesh]);
  gate.request([mesh]);
  expect(gate.isOpenFor(mesh)).toBe(false);
  finish();
  await compiling;
  expect(gate.isOpenFor(mesh)).toBe(true);
  expect(compile).toHaveBeenCalledOnce();
});
