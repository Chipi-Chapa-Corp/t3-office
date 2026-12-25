import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GlState, type WebGL } from "./glState.ts";
import { SceneProgram } from "./program.ts";

const sendBeacon = vi.fn<(url: string, body: string) => boolean>(() => true);

function compileOn(refused: readonly string[]) {
  const attached = new Set<string>();
  const calls = {
    getExtension: () => null,
    getParameter: () => 16,
    createProgram: () => ({}),
    createShader: () => ({ source: "" }),
    shaderSource: (shader: { source: string }, source: string) => (shader.source = source),
    attachShader: (_program: object, shader: { source: string }) => attached.add(shader.source),
    detachShader: (_program: object, shader: { source: string }) => attached.delete(shader.source),
    getShaderInfoLog: ({ source }: { source: string }) => (refused.includes(source) ? `ERROR: 0:7: ${source}` : ""),
    getProgramInfoLog: () => "",
    isContextLost: () => false,
    getProgramParameter: (_program: object, name: string) => (name === "LINK_STATUS" ? !refused.some((source) => attached.has(source)) : 0),
  };
  const gl = new Proxy(calls, {
    get: (known, name: string) => Reflect.get(known, name) ?? (/^[A-Z]/.test(name) ? name : () => undefined),
  });
  const source = { vertexShader: "vertex", fragmentShader: "fragment", plainFragmentShader: "plain" };
  const program = new SceneProgram(new GlState(gl as unknown as WebGL), "MeshStandardMaterial floor", source, false);
  program.link();
  return { solid: program.canDraw(new THREE.MeshBasicMaterial()), glass: program.canDraw(new THREE.MeshBasicMaterial({ transparent: true })) };
}

beforeEach(() => {
  vi.stubGlobal("navigator", { sendBeacon });
  vi.stubGlobal("window", { location: new URL("https://office.test/") });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  sendBeacon.mockClear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("draws and reports nothing special when the graphics card accepts the shader", () => {
  expect(compileOn([])).toEqual({ solid: true, glass: true });
  expect(sendBeacon).not.toHaveBeenCalled();
});

it("keeps solid things in the world and reports the shader when the graphics card refuses it", () => {
  expect(compileOn(["fragment"])).toEqual({ solid: true, glass: false });
  expect(sendBeacon).toHaveBeenCalledOnce();
  const [url, body] = sendBeacon.mock.calls[0]!;
  expect(url).toContain("/api/page-fault");
  expect(JSON.parse(body)).toMatchObject({ what: "shader MeshStandardMaterial floor", log: "ERROR: 0:7: fragment" });
});

it("leaves out only the refused thing when even the plain shader is refused", () => {
  expect(compileOn(["vertex"])).toEqual({ solid: false, glass: false });
  expect(sendBeacon).toHaveBeenCalledOnce();
});
