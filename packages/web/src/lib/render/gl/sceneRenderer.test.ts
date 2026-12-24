import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { SceneRenderer } from "./sceneRenderer.ts";

function watchDraws() {
  const readsInstances = new Map<object, boolean>();
  const drawn: { readonly isInstanced: boolean; readonly readsInstances: boolean }[] = [];
  let current: object = {};
  const draw = (isInstanced: boolean) => () => void drawn.push({ isInstanced, readsInstances: readsInstances.get(current)! });
  const calls = {
    getExtension: () => null,
    getParameter: () => 16,
    getProgramParameter: (_program: object, name: string) => (name === "LINK_STATUS" ? true : 0),
    createProgram: () => ({}),
    createShader: () => ({}),
    createVertexArray: () => ({}),
    createBuffer: () => ({}),
    shaderSource: (shader: object, source: string) => readsInstances.set(shader, source.includes("attribute mat4 instanceMatrix;")),
    attachShader: (program: object, shader: object) => readsInstances.set(program, readsInstances.get(program) || readsInstances.get(shader)!),
    useProgram: (program: object) => (current = program),
    drawElements: draw(false),
    drawElementsInstanced: draw(true),
  };
  const gl = new Proxy(calls, {
    get: (known, name: string) => Reflect.get(known, name) ?? (/^[A-Z]/.test(name) ? name : () => undefined),
  });
  const canvas = { style: {}, addEventListener() {}, getContext: () => gl };
  vi.stubGlobal("document", { createElement: () => canvas });
  return drawn;
}

afterEach(() => vi.unstubAllGlobals());

it.each(["plain", "instanced"])("draws a plain and an instanced mesh of one material correctly when the %s one is seen first", (first) => {
  const drawn = watchDraws();
  const renderer = new SceneRenderer({ powerPreference: "default" });
  const geometry = new THREE.BoxGeometry();
  const material = new THREE.MeshBasicMaterial();
  const meshes = { plain: new THREE.Mesh(geometry, material), instanced: new THREE.InstancedMesh(geometry, material, 3) };
  const scene = new THREE.Scene().add(meshes.plain, meshes.instanced);
  const camera = new THREE.PerspectiveCamera();
  camera.position.z = 5;
  meshes.plain.visible = first === "plain";
  meshes.instanced.visible = first === "instanced";
  renderer.render(scene, camera);
  meshes.plain.visible = true;
  meshes.instanced.visible = true;
  renderer.render(scene, camera);
  expect(drawn).toHaveLength(3);
  for (const draw of drawn) expect(draw.readsInstances).toBe(draw.isInstanced);
});
