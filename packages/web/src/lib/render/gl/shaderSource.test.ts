import * as THREE from "three";
import { expect, it } from "vitest";
import { describeShader, type ShaderDescription } from "./shaderSource.ts";

const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;

function describe(material: THREE.Material, lamps = 4): ShaderDescription {
  const geometry = new THREE.BoxGeometry();
  return describeShader(
    {
      type: material.type,
      material,
      geometry,
      object: new THREE.Mesh(geometry, material),
      placement: "object",
      fog: true,
      environment: null,
      shadows: true,
      layers: true,
      lights: { directional: 1, point: lamps, hemisphere: 1, shadowed: 1 },
      toneMapping: THREE.NoToneMapping,
      outputColorSpace: THREE.LinearSRGBColorSpace,
    },
    { vertexShader, fragmentShader },
  );
}

function programKey(material: THREE.Material): string {
  return describe(material).key;
}

it("compiles one program for materials that differ only in the sides and values they are drawn with", () => {
  const [front, both] = [THREE.FrontSide, THREE.DoubleSide].map((side) => new THREE.MeshStandardMaterial({ side, roughness: Math.random() }));
  expect(programKey(front!)).toBe(programKey(both!));
  const depths = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map((side) => programKey(new THREE.MeshDepthMaterial({ side })));
  expect(new Set(depths).size).toBe(1);
});

it("still turns the normals of a material seen from behind", () => {
  expect(programKey(new THREE.MeshStandardMaterial({ side: THREE.BackSide }))).not.toBe(programKey(new THREE.MeshStandardMaterial()));
});

it("shades any number of lamps with the same code", () => {
  const countShadings = (lamps: number) => describe(new THREE.MeshStandardMaterial(), lamps).assemble().fragmentShader.split("addLampLight( lampLight,").length;
  expect(countShadings(16)).toBe(countShadings(1));
});
