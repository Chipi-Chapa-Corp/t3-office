import * as THREE from "three";
import { decodeLook, type JanitorPhase, type JanitorRoom, planJanitorBed, WORLD_SCALE } from "@t3-office/protocol";
import { createGait, turnToward } from "../../gait3d.ts";
import { cloneModel } from "../../modelLoader.ts";
import { shapeBody } from "../../people/anatomy.ts";
import type { Person } from "../../people/crowd.ts";
import { BONES, type Bone, FIGURE_UNIT } from "../../people/form.ts";
import { sewFigure } from "../../people/sew.ts";
import { BONE_FLOATS, bearerBodyOf, createSkeleton, gaitBodyOf, writeBones } from "../../people/skeleton.ts";
import { JANITOR_LOOK } from "../../people/uniforms.ts";
import { Bedtime } from "../bedtime.ts";

export const FRAME = 1 / 60;
const CELL = 0.02;
const room: JanitorRoom = { id: "room:janitor", rect: { x: 0, y: 0, w: 244, h: 210 }, doorRect: { x: 77, y: 198, w: 90, h: 24 }, bedRect: { x: 24, y: 26, w: 94, h: 54 }, mopSpot: { x: 195, y: 176 }, label: "" };
export const middle = new THREE.Vector3((room.bedRect.x + room.bedRect.w / 2) * WORLD_SCALE, 0, (room.bedRect.y + room.bedRect.h / 2) * WORLD_SCALE);
const { beside } = planJanitorBed(room);

const look = decodeLook(JANITOR_LOOK);
const bodyShape = shapeBody(look);
const [inBoots, inSocks] = [sewFigure(look, true), sewFigure(look, true, true)];

export interface Spot {
  readonly bone: Bone;
  readonly height: number;
  readonly at: THREE.Vector3;
}

export function realBed(): (at: THREE.Vector3) => number {
  const bed = cloneModel("janitor/bed")!;
  bed.updateMatrixWorld(true);
  const caster = new THREE.Raycaster();
  const known = new Map<string, number>();
  return ({ x, z }) => {
    const [i, k] = [Math.round(x / CELL), Math.round(z / CELL)];
    const key = `${i} ${k}`;
    if (!known.has(key)) {
      caster.set(new THREE.Vector3(i * CELL, 3, k * CELL), new THREE.Vector3(0, -1, 0));
      known.set(key, caster.intersectObject(bed, true)[0]?.point.y ?? 0);
    }
    return known.get(key)!;
  };
}

export function janitor(cap: THREE.Object3D = new THREE.Group()) {
  const skeleton = createSkeleton(JANITOR_LOOK);
  const root = new THREE.Group();
  root.position.set(beside.x * WORLD_SCALE + 1.5, 0, beside.y * WORLD_SCALE + 1);
  root.add(skeleton.root);
  const parts = gaitBodyOf(root, skeleton);
  const [gait, bearer] = [createGait(parts), bearerBodyOf(parts, skeleton)];
  let isShoeless = false;
  const person = { skeleton, isAsleep: false, wear: (_look: string, _hasHat: boolean, isInSocks: boolean) => (isShoeless = isInSocks) } as unknown as Person;
  const sleeper = { root, person, bearer, currentYaw: 0 };
  skeleton.head.add(cap);
  const bedtime = new Bedtime(sleeper, cap);
  const target = new THREE.Vector3(beside.x * WORLD_SCALE, 0, beside.y * WORLD_SCALE);
  const [hips, last] = [new THREE.Vector3(), new THREE.Vector3()];
  let [time, fastest, wasInBed] = [0, 0, false];
  const live = (phase: JanitorPhase, seconds: number) => {
    for (let left = seconds; left > 0; left -= FRAME) {
      time += FRAME;
      bedtime.move({ phase, room, target, time }, FRAME);
      if (bedtime.isInBed) {
        gait.release();
        bedtime.lie({ time }, FRAME);
      } else {
        bedtime.settle(room, time);
        sleeper.currentYaw = turnToward(sleeper.currentYaw, bedtime.yaw ?? 0, FRAME);
        skeleton.body.rotation.set(0, sleeper.currentYaw, 0);
        skeleton.body.position.set(0, 0, 0);
        gait.step(FRAME, true);
      }
      root.updateMatrixWorld(true);
      bedtime.props.updateMatrixWorld(true);
      skeleton.leftLeg.getWorldPosition(hips);
      if (wasInBed && bedtime.isInBed) fastest = Math.max(fastest, hips.distanceTo(last) / FRAME);
      wasInBed = bedtime.isInBed;
      last.copy(hips);
    }
  };
  function* spots(): Generator<Spot> {
    const { position, skin } = isShoeless ? inSocks : inBoots;
    const bones = new Float32Array(BONE_FLOATS);
    writeBones(bones, 0, skeleton, bodyShape);
    const moved = (bone: number, at: number, row: number) =>
      [0, 1, 2].reduce((sum, axis) => sum + (bones[bone * 12 + row * 4 + axis]! * position[at + axis]! * FIGURE_UNIT) / 32767, bones[bone * 12 + row * 4 + 3]!);
    for (let at = 0; at < position.length; at += 4) {
      const [a, b, share] = [skin[at]!, skin[at + 1]!, skin[at + 2]! / 255];
      const [x, y, z] = [0, 1, 2].map((row) => moved(a, at, row) * (1 - share) + moved(b, at, row) * share);
      yield { bone: BONES[share > 0.5 ? b : a]!, height: (position[at + 1]! / 32767) * FIGURE_UNIT, at: new THREE.Vector3(x, y, z).sub(middle) };
    }
  }
  const wait = (seconds: number) => (time += seconds);
  const at = (joint: "head" | "leftAnkle" | "rightAnkle") => skeleton[joint].getWorldPosition(new THREE.Vector3()).sub(middle);
  const blanket = () => bedtime.props.children[0]!;
  const boots = () => bedtime.props.children.find((prop) => prop !== blanket() && prop !== cap && prop.visible) ?? null;
  return { bedtime, live, wait, at, blanket, boots, spots, root, target, cap, person, skeleton, bearer, fastest: () => fastest, isShoeless: () => isShoeless };
}
