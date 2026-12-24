import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { decodeLook, encodeLook, lookOfIdentity } from "@t3-office/protocol";
import { Crowd } from "./crowd.ts";
import { ROW_TEXELS } from "./figureMaterial.ts";
import { unpackFigure } from "./figures.ts";
import { BONES } from "./form.ts";
import { sewFigure } from "./sew.ts";

const lookOf = (name: string) => encodeLook(lookOfIdentity(name));
const GUESTS = Array.from({ length: 20 }, (_, i) => lookOf(`guest ${i}`));
const sewn = new Map(GUESTS.map((code) => [code, unpackFigure(sewFigure(decodeLook(code)))]));
const order = async (code: string) => sewn.get(code)!;
const settled = () => new Promise((resolve) => setTimeout(resolve));

function shown({ mesh }: Crowd): number[] {
  return Array.from({ length: mesh.maxInstanceCount }, (_, id) => id).filter((id) => {
    try {
      return mesh.getVisibleAt(id);
    } catch {
      return false;
    }
  });
}

describe("a crowd", () => {
  it("draws twenty differently dressed people with one mesh and no more triangles than the old model had", async () => {
    const crowd = new Crowd(order);
    for (const code of GUESTS) crowd.enter(code, () => undefined);
    await settled();
    crowd.update(0);
    expect(shown(crowd)).toHaveLength(GUESTS.length);
    const triangles = GUESTS.map((code) => sewn.get(code)!.index!.count / 3);
    expect(triangles.reduce((sum, count) => sum + count) / triangles.length).toBeLessThan(19_412);
  });

  it("is compiled once: nothing its shaders depend on changes when the first person comes", async () => {
    const crowd = new Crowd(order);
    const traits = () => [Object.keys(crowd.mesh.geometry.attributes), crowd.mesh.customDepthMaterial!.side, (crowd.mesh.material as THREE.Material).shadowSide];
    const before = traits();
    expect(before[1]).toBe(before[2]);
    crowd.enter(GUESTS[0]!, () => undefined);
    await settled();
    expect(traits()).toEqual(before);
    expect(crowd.mesh.geometry.getAttribute("normal")).toBeDefined();
  });

  it("puts every person where their own skeleton stands", async () => {
    const crowd = new Crowd(order);
    const people = GUESTS.map((code) => crowd.enter(code, () => undefined));
    await settled();
    people.forEach(({ skeleton }, i) => {
      skeleton.root.position.x = i;
      skeleton.leftArm.rotation.x = -1;
      skeleton.root.updateMatrixWorld(true);
    });
    crowd.update(0);
    const { uBones } = compiledUniforms(crowd.mesh.material as THREE.Material);
    const rows = uBones.value.image.data as Float32Array;
    const elbows = shown(crowd).map((id) => rows[(id * ROW_TEXELS + BONES.indexOf("body") * 3) * 4 + 3]!);
    expect(elbows.sort((a, b) => a - b).map(Math.round)).toEqual(people.map((_, i) => i));
  });

  it("changes clothes in place, forgets who left and does not grow with the number of visits", async () => {
    const crowd = new Crowd(order);
    const host = crowd.enter(GUESTS[0]!, () => undefined);
    await settled();
    const hidden = crowd.enter(GUESTS[1]!, () => undefined);
    hidden.skeleton.root.visible = false;
    let room = 0;
    for (let visit = 0; visit < 60; visit += 1) {
      const guest = crowd.enter(GUESTS[visit % 20]!, () => undefined);
      host.wear(GUESTS[(visit + 7) % 20]!);
      await settled();
      crowd.update(0);
      expect(shown(crowd)).toHaveLength(2);
      guest.leave();
      if (visit === 20) room = crowd.mesh.geometry.getAttribute("position").count;
    }
    expect(crowd.mesh.geometry.getAttribute("position").count).toBe(room);
    expect(host.skeleton.root.scale.y).toBeGreaterThan(1);
  });

  it("wears the last choice and nobody appears after they left, however late the clothes arrive", async () => {
    const deliveries = new Map<string, () => void>();
    const crowd = new Crowd((code) => new Promise((resolve) => deliveries.set(code, () => resolve(sewn.get(code)!))));
    let fittings = 0;
    const person = crowd.enter(GUESTS[0]!, () => (fittings += 1));
    person.wear(GUESTS[1]!);
    deliveries.get(GUESTS[1]!)!();
    await settled();
    deliveries.get(GUESTS[0]!)!();
    await settled();
    expect(fittings).toBe(1);
    const late = crowd.enter(GUESTS[2]!, () => (fittings += 1));
    late.leave();
    deliveries.get(GUESTS[2]!)!();
    await settled();
    expect(fittings).toBe(1);
    expect(shown(crowd)).toHaveLength(1);
  });
});

function compiledUniforms(material: THREE.Material): { readonly uBones: { readonly value: THREE.DataTexture } } {
  const uniforms = {};
  material.onBeforeCompile({ uniforms, vertexShader: "", fragmentShader: "" } as never, undefined as never);
  return uniforms as never;
}
