import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { carveCat } from "../../../bake/bakeCat.ts";
import type { CatBone } from "./anatomy.ts";
import { type CatForms, packCat, unpackCat } from "./catPack.ts";
import { GAITS, type Pace, stride } from "./gait.ts";
import { POSES } from "./poses.ts";
import { sewCat } from "./sewCat.ts";
import { lowestOf, soleOf } from "./testing/contact.ts";

const SUNK = -0.0015;
const TOUCHING = 0.01;
const RESTING: Readonly<Record<keyof typeof POSES, readonly CatBone[]>> = {
  stand: ["leftPaw", "rightPaw", "leftToes", "rightToes"],
  sit: ["leftPaw", "rightPaw", "leftToes", "rightToes", "pelvis", "tail3"],
  loaf: ["bun", "tail3"],
  curl: ["pelvis", "loin", "chest", "head"],
  leap: [],
};

let forms: CatForms;
beforeAll(async () => {
  forms = await carveCat();
}, 60_000);

describe("the office cat", () => {
  it("stays within her triangles and survives the pack", () => {
    expect(forms.near.index.length / 3).toBeLessThanOrEqual(10_000);
    expect(forms.far.index.length / 3).toBeLessThanOrEqual(1_500);
    expect(unpackCat(packCat(forms).buffer)).toEqual(forms);
  });

  it.each(["near", "far"] as const)("faces the light with every triangle and wears only the colours she was sewn in: %s", (distance) => {
    const { position, normal, tone, index } = unpackCat(packCat(forms).buffer)[distance];
    const vertices = Array.from({ length: position.length / 4 }, (_, v) => v);
    const vector = (from: Int8Array | Int16Array, v: number) => new THREE.Vector3().fromArray(from, v * 4);
    expect(vertices.filter((v) => Math.abs(vector(normal, v).length() / 127 - 1) > 0.02)).toEqual([]);
    const turnedAway = Array.from({ length: index.length / 3 }, (_, i) => index.subarray(i * 3, i * 3 + 3)).filter((corners) => {
      const [a, b, c] = Array.from(corners, (v) => vector(position, v)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      const face = b.sub(a).cross(c.sub(a));
      return Array.from(corners).some((v) => vector(normal, v).dot(face) < 0);
    });
    expect(turnedAway).toEqual([]);
    const coloursOf = (tones: Uint8Array) => new Set(Array.from({ length: tones.length / 4 }, (_, v) => tones.subarray(v * 4, v * 4 + 3).join()));
    expect([...coloursOf(tone).difference(coloursOf(sewCat().tone))]).toEqual([]);
  });

  it.each(Object.keys(POSES) as (keyof typeof POSES)[])("rests on the floor and never in it: %s", (name) => {
    const lowest = lowestOf(forms.near, POSES[name]);
    for (const [bone, height] of lowest) expect(height, bone).toBeGreaterThan(SUNK);
    for (const bone of RESTING[name]) expect(lowest.get(bone), bone).toBeLessThan(TOUCHING);
  });

  it.each(Object.keys(GAITS) as Pace[])("keeps every planted paw where it landed: %s", (pace) => {
    const curve = 1.2;
    const track = { length: 12, at: (way: number) => ({ x: (1 - Math.cos(way * curve)) / curve, z: Math.sin(way * curve) / curve, heading: way * curve }) };
    const landed = new Map<string, readonly [number, number]>();
    let steps = 0;
    for (let way = 4; way < 6; way += 0.01) {
      const pose = stride(track, way, pace, 1);
      const { x, z, heading } = track.at(way);
      for (const paw of ["leftFore", "rightFore", "leftHind", "rightHind"] as const) {
        const [px, py, pz] = pose[paw] as [number, number, number];
        const spot = [x + px * Math.cos(heading) + pz * Math.sin(heading), z - px * Math.sin(heading) + pz * Math.cos(heading)] as const;
        if (py > 0.0021) {
          landed.delete(paw);
          continue;
        }
        const was = landed.get(paw);
        if (was) expect(Math.hypot(spot[0] - was[0], spot[1] - was[1])).toBeLessThan(0.001);
        else steps += 1;
        landed.set(paw, was ?? spot);
        expect(soleOf(pose, paw), `${paw} reaches its spot`).toBeLessThan(0.004);
      }
    }
    expect(steps).toBeGreaterThan(8);
  });
});
