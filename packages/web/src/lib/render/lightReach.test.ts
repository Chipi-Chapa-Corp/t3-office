import * as THREE from "three";
import { expect, it } from "vitest";
import { skipUnreachedLights } from "./lightReach.ts";

it("shades a pixel by a point light only when the light reaches it", () => {
  const original = THREE.ShaderChunk.lights_fragment_begin;
  skipUnreachedLights();
  const patched = THREE.ShaderChunk.lights_fragment_begin;
  const loop = patched.slice(patched.indexOf("NUM_POINT_LIGHTS; i ++"), patched.indexOf("#pragma unroll_loop_end"));
  const condition = loop.indexOf("if ( pointLight.color != vec3( 0.0 )");
  expect(condition).toBeGreaterThan(loop.indexOf("pointLight = pointLights[ i ];"));
  expect(loop.indexOf("getPointLightInfo(")).toBeGreaterThan(condition);
  expect(loop.indexOf("RE_Direct(")).toBeGreaterThan(condition);
  expect(patched.split("{").length - patched.split("}").length).toBe(original.split("{").length - original.split("}").length);
  skipUnreachedLights();
  expect(THREE.ShaderChunk.lights_fragment_begin).toBe(patched);
});
