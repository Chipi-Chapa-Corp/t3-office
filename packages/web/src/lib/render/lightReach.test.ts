import * as THREE from "three";
import { expect, it } from "vitest";
import { shadeReachedLightsInLoop } from "./lightReach.ts";

it("lights a pixel only by the point lights that reach it, without repeating the lighting code for every light", () => {
  const original = THREE.ShaderChunk.lights_fragment_begin;
  shadeReachedLightsInLoop();
  const patched = THREE.ShaderChunk.lights_fragment_begin;
  const pointLights = patched.slice(patched.indexOf("PointLight pointLight;"), patched.indexOf("SpotLight spotLight;"));
  expect(pointLights).not.toContain("unroll_loop");
  expect(pointLights).not.toContain("UNROLLED_LOOP_INDEX");
  expect(pointLights.indexOf("getPointLightInfo(")).toBeGreaterThan(pointLights.lastIndexOf("continue;"));
  expect(pointLights.match(/RE_Direct\( directLight/g)).toHaveLength(1);
  expect(patched.slice(patched.indexOf("SpotLight spotLight;"))).toBe(original.slice(original.indexOf("SpotLight spotLight;")));
  shadeReachedLightsInLoop();
  expect(THREE.ShaderChunk.lights_fragment_begin).toBe(patched);
});
