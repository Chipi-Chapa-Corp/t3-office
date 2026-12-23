import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { enableStylizedCelShading } from "./stylizedToon.ts";

describe("enableStylizedCelShading", () => {
  it("applies cel banding only to directDiffuse while preserving physical dotNL for directSpecular", () => {
    enableStylizedCelShading();
    const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
    const start = chunk.indexOf("void RE_Direct_Physical");
    const end = chunk.indexOf("void RE_IndirectDiffuse_Physical", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);

    const fnBody = chunk.slice(start, end);
    const irradianceIdx = fnBody.indexOf("vec3 irradiance = dotNL * directLight.color;");
    const specularIdx = fnBody.indexOf("reflectedLight.directSpecular +=");
    const celIdx = fnBody.indexOf("vec3 celIrradiance =");
    const diffuseIdx = fnBody.indexOf("reflectedLight.directDiffuse += celIrradiance");

    expect(irradianceIdx).toBeGreaterThan(0);
    expect(specularIdx).toBeGreaterThan(irradianceIdx);
    expect(celIdx).toBeGreaterThan(specularIdx);
    expect(diffuseIdx).toBeGreaterThan(celIdx);
  });
});
