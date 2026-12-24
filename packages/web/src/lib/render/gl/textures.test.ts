import * as THREE from "three";
import { expect, it } from "vitest";
import { GlState, type WebGL } from "./glState.ts";
import { TextureStore } from "./textures.ts";

function createUnits() {
  const bound = new Map<string, WebGLTexture | null>();
  let active = "TEXTURE00";
  const calls = {
    activeTexture: (unit: string) => (active = unit),
    bindTexture: (target: string, texture: WebGLTexture | null) => bound.set(`${active} ${target}`, texture),
    createTexture: () => ({}),
    getExtension: () => null,
  };
  const gl = new Proxy(calls, {
    get: (known, name: string) => Reflect.get(known, name) ?? (/^[A-Z]/.test(name) ? name : () => undefined),
  }) as unknown as WebGL;
  return { gl, bound };
}

it("leaves the textures bound before it alone when a missing texture needs its first stand-in", () => {
  const { gl, bound } = createUnits();
  const textures = new TextureStore(new GlState(gl));
  const { texture: picture } = new THREE.WebGLRenderTarget(1, 1);
  const handle = textures.adopt(picture, gl.TEXTURE_2D);
  textures.bind(0, gl.TEXTURE_2D, picture);
  textures.bind(1, gl.TEXTURE_2D, null);
  expect(bound.get("TEXTURE00 TEXTURE_2D")).toBe(handle);
});
