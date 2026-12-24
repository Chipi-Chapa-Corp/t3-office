import * as THREE from "three";
import { expect, it } from "vitest";
import { defaultLook, encodeLook } from "@t3-office/protocol";
import type { Gestured } from "../avatarStore.ts";
import { SIDES } from "./anatomy.ts";
import { Gesturing } from "./gesturing.ts";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "./skeleton.ts";

function stand(name: string, z: number, yaw: number) {
  const skeleton = createSkeleton(encodeLook(defaultLook(name)));
  const root = new THREE.Group();
  root.position.z = z;
  root.add(skeleton.root);
  skeleton.body.rotation.y = yaw;
  root.updateMatrixWorld(true);
  const body = bearerBodyOf(gaitBodyOf(root, skeleton), skeleton);
  const gesturing = new Gesturing();
  const handAt = (hand: "leftHand" | "rightHand") => skeleton[hand].getWorldPosition(new THREE.Vector3());
  const palmOf = (elbow: "leftElbow" | "rightElbow") => new THREE.Vector3(elbow === "leftElbow" ? 1 : -1, 0, 0).transformDirection(skeleton[elbow].matrixWorld);
  const act = (gestured: Gestured, now: number, partner: typeof body | null = null) => {
    for (const joint of [skeleton.leftArm, skeleton.rightArm, skeleton.leftElbow, skeleton.rightElbow]) joint.rotation.set(0, 0, 0);
    gesturing.step(gestured, now);
    const impact = gesturing.reach(body, SIDES, partner);
    root.updateMatrixWorld(true);
    return impact;
  };
  return { body, gesturing, handAt, palmOf, act };
}

const gestured = (avatarId: string, gesture: Gestured["gesture"], partnerId: string | null = null): Gestured => ({ type: "gestured", avatarId, gesture, partnerId, at: 0 });

it("a wave shows the palm of one raised hand to those in front and swings it", () => {
  const ann = stand("ann", 0, 0);
  const wave = gestured("ann", "wave");
  const across: number[] = [];
  for (let now = 500; now < 2_000; now += 50) {
    ann.act(wave, now);
    expect(ann.handAt("leftHand").y).toBeGreaterThan(1.5);
    expect(ann.palmOf("leftElbow").z).toBeGreaterThan(0.7);
    expect(ann.handAt("rightHand").y).toBeLessThan(1);
    across.push(ann.handAt("leftHand").x);
  }
  expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(0.12);
  ann.act(wave, 5_000);
  expect(ann.gesturing.isActive).toBe(false);
  expect(ann.handAt("leftHand").y).toBeLessThan(1);
});

it("clapping hands meet several times, palm to palm, and are heard each time", () => {
  const ann = stand("ann", 0, 0);
  const clap = gestured("ann", "clap");
  let [heard, closest] = [0, Infinity];
  for (let now = 0; now < 2_600; now += 16) {
    if (ann.act(clap, now)) heard += 1;
    closest = Math.min(closest, ann.handAt("leftHand").distanceTo(ann.handAt("rightHand")));
  }
  expect(heard).toBeGreaterThan(7);
  expect(heard).toBeLessThan(13);
  expect(closest).toBeLessThan(0.045);
  expect(closest).toBeGreaterThan(0.015);
});

it("the hands of a high five meet between the two, once", () => {
  const [ann, bob] = [stand("ann", 0, 0), stand("bob", 0.88, Math.PI)];
  const [hers, his] = [gestured("ann", "highFive", "bob"), gestured("bob", "highFive", "ann")];
  for (const { body } of [ann, bob]) body.gait.spine.rotation.x = 0.15;
  const apart: number[] = [];
  for (let now = 0; now < 1_300; now += 16) {
    const impact = ann.act(hers, now, bob.body);
    bob.act(his, now, ann.body);
    if (impact) apart.push(ann.handAt("leftHand").distanceTo(bob.handAt("leftHand")));
  }
  expect(apart).toHaveLength(1);
  expect(apart[0]).toBeLessThan(0.045);
  expect(apart[0]).toBeGreaterThan(0.025);
});

it("two people step in for a high five until their hands can meet, and back again", () => {
  const { gesturing } = stand("ann", 0, 0);
  const stepped = (now: number, away: number) => {
    gesturing.step(gestured("ann", "highFive", "bob"), now);
    const spot = new THREE.Vector3();
    gesturing.stepInto(spot, 0, away);
    return spot.z;
  };
  expect(1.28 - 2 * stepped(450, 1.28)).toBeCloseTo(0.88);
  expect(stepped(0, 1.28)).toBeCloseTo(0);
  expect(stepped(1_299, 1.28)).toBeCloseTo(0, 3);
  expect([stepped(450, 0.5), stepped(450, 0)]).toEqual([0, 0]);
});
