import * as THREE from "three";
import { expect, it } from "vitest";
import { defaultLook, encodeLook } from "@t3-office/protocol";
import { createGait, turnToward } from "../gait3d.ts";
import { bendLegs, lowerOnto } from "../sitting3d.ts";
import { AT_LOW_TABLE, pose, SEAT_POSES, type SeatPose, UPRIGHT } from "../world/seatPoses.ts";
import { STILL } from "../world/sways.ts";
import { type Chair, Seating } from "./seating.ts";
import { type Joint, bearerBodyOf, createSkeleton, gaitBodyOf } from "./skeleton.ts";

const FRAME = 1 / 60;
const ON_THE_FLOOR = 0.012;

const chairAt = ({ at, posture }: SeatPose): Chair => ({ x: 0, z: 0, yaw: 0.6, floor: 0, height: at[1], posture });
const chairOf = (asset: keyof typeof SEAT_POSES) => chairAt(SEAT_POSES[asset][0]!);

function person(x: number, z: number) {
  const skeleton = createSkeleton(encodeLook(defaultLook("ann")));
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  root.add(skeleton.root);
  const parts = gaitBodyOf(root, skeleton);
  const [gait, body, seating] = [createGait(parts), bearerBodyOf(parts, skeleton), new Seating()];
  const target = root.position.clone();
  const ankles = [new THREE.Vector3(), new THREE.Vector3()];
  let [yaw, isFirst, slid, highestStep, fastest] = [0, true, 0, 0, 0];
  const standing = body.legs[0].soleHeight * body.scale;
  const hips = new THREE.Vector3();
  const live = (chair: Chair | null, seconds: number) => {
    for (let left = seconds; left > 0; left -= FRAME) {
      seating.move(root.position, target, chair, false, yaw, body, FRAME);
      yaw = turnToward(yaw, seating.yaw ?? chair?.yaw ?? yaw, FRAME);
      skeleton.body.rotation.set(0, yaw, 0);
      const seated = seating.seatedOn(body);
      if (seated) {
        gait.release();
        lowerOnto(seated, skeleton, yaw, STILL);
        const { leg, knee } = bendLegs(seated, STILL);
        for (const { hip, knee: joint } of body.legs) {
          for (const [axis, wanted] of [["x", leg], ["y", 0], ["z", 0]] as const) hip.rotation[axis] += (wanted - hip.rotation[axis]) * 0.2;
          joint.rotation.x += (knee - joint.rotation.x) * 0.2;
        }
        seating.bend(body, yaw, STILL, FRAME);
      } else {
        [skeleton.body.position.x, skeleton.body.position.z] = [0, 0];
        gait.step(FRAME, true);
      }
      root.updateMatrixWorld(true);
      const hipsNow = skeleton.leftLeg.getWorldPosition(new THREE.Vector3());
      if (!isFirst && seated) fastest = Math.max(fastest, hipsNow.distanceTo(hips) / FRAME);
      hips.copy(hipsNow);
      body.legs.forEach(({ ankle }, i) => {
        const now = ankle.getWorldPosition(new THREE.Vector3());
        if (!isFirst && seated && Math.max(now.y, ankles[i]!.y) < standing + ON_THE_FLOOR) slid += Math.hypot(now.x - ankles[i]!.x, now.z - ankles[i]!.z);
        highestStep = Math.max(highestStep, now.y);
        ankles[i]!.copy(now);
      });
      isFirst = false;
    }
  };
  const at = (joint: Joint) => skeleton[joint].getWorldPosition(new THREE.Vector3());
  return { skeleton, root, seating, live, at, target, standing, measured: () => ({ slid, highestStep, fastest }) };
}

const UPRIGHT_SEATS = ["bench", "picnic_table", "armchair", "sofa_set", "cafe_table", "ramen_bar"] as const;

it.each(UPRIGHT_SEATS)("somebody walks up to a %s, sits down on planted feet and gets up again", (asset) => {
  const { live, at, seating, target, root, standing, measured } = person(0.9, 0.7);
  const chair = chairOf(asset);
  live(null, 0.5);
  live(chair, 2);
  expect(seating.isDown).toBe(true);
  const hips = at("leftLeg").lerp(at("rightLeg"), 0.5);
  expect(Math.hypot(hips.x, hips.z)).toBeLessThan(0.05);
  expect(hips.y - chair.height).toBeGreaterThan(0.1);
  expect(hips.y - chair.height).toBeLessThan(0.18);
  for (const ankle of ["leftAnkle", "rightAnkle"] as const) expect(at(ankle).y).toBeCloseTo(standing, 2);
  target.set(0.9, 0, 0.7);
  live(null, 2);
  expect(seating.isDown).toBe(false);
  expect(root.position.distanceTo(target)).toBeLessThan(0.01);
  expect(measured().slid).toBeLessThan(0.03);
  expect(measured().fastest).toBeLessThan(2);
});

it("sits down on a blanket without a jerk and without throwing the feet up", () => {
  const { live, seating, measured } = person(0.6, 0.9);
  live(null, 0.5);
  live(chairOf("picnic_blanket"), 3);
  live(null, 2);
  expect(seating.isDown).toBe(false);
  expect(measured().highestStep).toBeLessThan(0.4);
  expect(measured().fastest).toBeLessThan(3);
});

it.each([
  ["deck chair", chairOf("deck_chair")],
  ["hammock", chairOf("hammock")],
  ["barber chair", chairOf("barber_chair")],
  ["cushion at a low table", chairAt(pose([0, 0.22, 0], 0, AT_LOW_TABLE))],
])("feet leave the floor for a %s one after the other", (_, chair) => {
  const { live, seating, measured } = person(0.6, 0.9);
  live(null, 0.5);
  live(chair, 3);
  live(null, 2);
  expect(seating.isDown).toBe(false);
  expect(measured().slid).toBeLessThan(0.03);
  expect(measured().fastest).toBeLessThan(3);
});

it.each([1.2, 9])("changes to a seat %d m away", (away) => {
  const { live, seating, root } = person(0.3, 0.8);
  live(null, 0.2);
  live(chairOf("bench"), 2);
  const other = { ...chairOf("armchair"), x: away };
  live(other, 3);
  expect(seating.isDown).toBe(true);
  expect(root.position.distanceTo(new THREE.Vector3(other.x, 0, other.z))).toBeLessThan(0.01);
});

it("whoever enters the office late sees people already seated", () => {
  const { live, seating, at } = person(0, 0);
  live(chairOf("bench"), FRAME);
  expect(seating.isDown).toBe(true);
  expect(at("leftLeg").y).toBeLessThan(0.7);
});

it("comes round to the front of a bench from behind instead of walking through it", () => {
  const { live, root, seating } = person(-0.5, -0.75);
  const chair = chairOf("bench");
  live(null, 0.2);
  let closest = Infinity;
  for (let i = 0; i < 90 && !seating.isDown; i += 1) {
    live(chair, FRAME);
    const ahead = root.position.x * Math.sin(chair.yaw) + root.position.z * Math.cos(chair.yaw);
    if (ahead < 0.1) closest = Math.min(closest, Math.hypot(root.position.x, root.position.z));
  }
  expect(seating.isDown).toBe(true);
  expect(closest).toBeGreaterThan(0.55);
});

it("somebody in a hurry is on the way after a moment", () => {
  const { live, root, seating, target } = person(0.5, 0.8);
  live(null, 0.2);
  live(chairOf("bench"), 2);
  target.set(4, 0, 4);
  live(null, 0.25);
  expect(seating.isDown).toBe(false);
  live(null, 1);
  expect(root.position.distanceTo(target)).toBeLessThan(0.3);
});

it("boarding a tram while getting up from a bench leaves nothing of the bench behind", () => {
  const { live, root, seating, skeleton, target } = person(0.5, 0.8);
  live(null, 0.2);
  live(chairOf("bench"), 2);
  live(null, 0.2);
  const place = { floor: 0.35, height: null, posture: UPRIGHT };
  seating.ride(place);
  expect(seating.seatedOn(bearerBodyOf(gaitBodyOf(root, skeleton), skeleton))).toBe(place);
  expect(seating.floor).toBe(0.35);
  target.set(6, 0, 6);
  live(null, FRAME);
  expect(seating.isDown).toBe(false);
  expect(seating.floor).toBeNull();
});

it("nobody throws the arms up on the way into a hammock", () => {
  const { live, seating, skeleton, root } = person(0.3, 0.9);
  const body = bearerBodyOf(gaitBodyOf(root, skeleton), skeleton);
  live(null, 0.2);
  let highestWhileUpright = 0;
  for (let i = 0; i < 180; i += 1) {
    live(chairOf("hammock"), FRAME);
    const seated = seating.seatedOn(body);
    if (seated && seated.posture.back > -0.65) highestWhileUpright = Math.min(highestWhileUpright, seated.posture.arm);
  }
  expect(seating.seatedOn(body)!.posture.arm).toBeLessThan(-2);
  expect(highestWhileUpright).toBeGreaterThan(-1.2);
});
