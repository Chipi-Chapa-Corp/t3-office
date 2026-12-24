import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { carveCat } from "../../../bake/bakeCat.ts";
import { FABRICS, type PackedFigure } from "../people/form.ts";
import type { Vec } from "../world/sculptor.ts";
import { CAT_BONES, type CatBone } from "./anatomy.ts";
import { type Beast, CAT } from "./beast.ts";
import { type CatForms, packCat, unpackCat } from "./catPack.ts";
import { type Pace, stride } from "./gait.ts";
import { RESTS } from "./poses.ts";
import { sewCat } from "./sewCat.ts";
import { lowestOf, soleOf } from "./testing/contact.ts";

const SUNK = -0.0015;
const TOUCHING = 0.01;
const RESTING: Readonly<Record<keyof typeof RESTS, readonly CatBone[]>> = {
  stand: ["leftPaw", "rightPaw", "leftToes", "rightToes"],
  sit: ["leftPaw", "rightPaw", "leftToes", "rightToes", "pelvis", "tail3"],
  loaf: ["bun", "tail3"],
  curl: ["pelvis", "loin", "chest", "head"],
  sprawl: ["pelvis", "loin", "chest", "head", "rightThigh", "rightArm", "rightPaw", "tail4"],
  leap: [],
};

const LONGER = 1.4;
const onLongLegs = ([x, y, z]: Vec): Vec => [x, y * LONGER, z];
const LANKY: Beast = {
  ...CAT,
  joints: Object.fromEntries(Object.entries(CAT.joints).map(([bone, at]) => [bone, onLongLegs(at)])) as unknown as Beast["joints"],
  poses: { ...CAT.poses, stand: { ...CAT.poses.stand, at: onLongLegs(CAT.joints.pelvis) } },
};
const BEASTS = [["the cat", CAT], ["a lanky one", LANKY]] as const;

let forms: CatForms;
beforeAll(async () => {
  forms = await carveCat();
}, 60_000);

describe("the office cat", () => {
  it("stays within her triangles and survives the pack", () => {
    expect(forms.near.index.length / 3).toBeLessThanOrEqual(10_000);
    expect(forms.far.index.length / 3).toBeLessThanOrEqual(1_500);
    const back = unpackCat(packCat(forms).buffer);
    for (const distance of ["near", "far"] as const) for (const part of Object.keys(forms.near) as (keyof PackedFigure)[]) expect(Buffer.from(back[distance][part].buffer, back[distance][part].byteOffset, back[distance][part].byteLength).equals(Buffer.from(forms[distance][part].buffer)), `${distance} ${part}`).toBe(true);
  });

  it.each([["near", 0.002], ["far", 0.025]] as const)("faces outwards all over but in the folds of her lids, in the colours she was sewn in: %s", (distance, folds) => {
    const { position, normal, tone, index } = unpackCat(packCat(forms).buffer)[distance];
    const vertices = Array.from({ length: position.length / 4 }, (_, v) => v);
    const vector = (from: Int8Array | Int16Array, v: number) => new THREE.Vector3().fromArray(from, v * 4);
    expect(vertices.filter((v) => Math.abs(vector(normal, v).length() / 127 - 1) > 0.02)).toEqual([]);
    let [turned, whole] = [0, 0];
    for (let i = 0; i < index.length; i += 3) {
      const corners = [index[i]!, index[i + 1]!, index[i + 2]!] as const;
      const [a, b, c] = [vector(position, corners[0]), vector(position, corners[1]), vector(position, corners[2])];
      const face = b.sub(a).cross(c.sub(a));
      whole += face.length();
      if (corners.some((v) => vector(normal, v).dot(face) < 0)) turned += face.length();
    }
    expect(turned / whole).toBeLessThan(folds);
    const coloursOf = (tones: Uint8Array) => new Set(Array.from({ length: tones.length / 4 }, (_, v) => tones.subarray(v * 4, v * 4 + 3).join()));
    const sewn = coloursOf(sewCat().tone);
    expect([...coloursOf(tone)].filter((colour) => !sewn.has(colour))).toEqual([]);
  }, 20_000);

  it("takes the light on her face as the uncut one does", () => {
    const whole = sewCat();
    const isFace = ({ skin, tone }: PackedFigure, v: number) => skin[v * 4] === CAT_BONES.indexOf("head") && tone[v * 4 + 3] === FABRICS.indexOf("hair");
    const [spot, corner, light, shine] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const uncut = Array.from(new Set(whole.index)).filter((v) => isFace(whole, v));
    const { position, normal, index } = forms.near;
    let [missed, seen] = [0, 0];
    for (let i = 0; i < index.length; i += 9) {
      const corners = Array.from(index.subarray(i, i + 3));
      if (!corners.every((v) => isFace(forms.near, v))) continue;
      for (const vector of [spot, light]) vector.set(0, 0, 0);
      for (const v of corners) {
        spot.add(corner.fromArray(position, v * 4));
        light.add(corner.fromArray(normal, v * 4));
      }
      spot.divideScalar(3);
      const [a, b, c] = corners.map((v) => new THREE.Vector3().fromArray(position, v * 4)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      const size = new THREE.Triangle(a, b, c).getArea();
      const [nearest] = uncut.reduce<readonly [number, number]>((best, v) => {
        const distance = corner.fromArray(whole.position, v * 4).distanceToSquared(spot);
        return distance < best[1] && shine.fromArray(whole.normal, v * 4).dot(light) > 0 ? [v, distance] : best;
      }, [-1, Infinity]);
      missed += shine.fromArray(whole.normal, nearest * 4).angleTo(light) * size;
      seen += size;
    }
    expect(THREE.MathUtils.radToDeg(missed / seen)).toBeLessThan(6);
  }, 20_000);

  it.each(Object.keys(RESTS) as (keyof typeof RESTS)[])("rests on the floor and never in it: %s", (name) => {
    const lowest = lowestOf(forms.near, RESTS[name]);
    for (const [bone, height] of lowest) expect(height, bone).toBeGreaterThan(SUNK);
    for (const bone of RESTING[name]) expect(lowest.get(bone), bone).toBeLessThan(TOUCHING);
  });

  it.each(BEASTS.flatMap(([name, beast]) => (Object.keys(beast.gaits) as Pace[]).map((pace) => [pace, name, beast] as const)))("keeps every planted paw where it landed: %s of %s", (pace, _, beast) => {
    const curve = 1.2;
    const track = { length: 12, at: (way: number) => ({ x: (1 - Math.cos(way * curve)) / curve, z: Math.sin(way * curve) / curve, heading: way * curve }) };
    const landed = new Map<string, readonly [number, number]>();
    let steps = 0;
    for (let way = 4; way < 6; way += 0.01) {
      const pose = stride(beast, track, way, pace, 1);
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
        expect(soleOf(beast, pose, paw), `${paw} reaches its spot`).toBeLessThan(0.004);
      }
    }
    expect(steps).toBeGreaterThan(8);
  });
});
