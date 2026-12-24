import * as THREE from "three";
import { expect, it } from "vitest";
import { defaultLook, encodeLook } from "@t3-office/protocol";
import type { Gestured } from "../avatarStore.ts";
import { SIDES, type Side } from "./anatomy.ts";
import { Gesturing, type Partner } from "./gesturing.ts";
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
  const act = (gestured: Gestured, now: number, partner: Partner | null = null, view: THREE.Matrix4 | null = null) => {
    for (const joint of [skeleton.leftArm, skeleton.rightArm, skeleton.leftElbow, skeleton.rightElbow]) joint.rotation.set(0, 0, 0);
    gesturing.step(gestured, now);
    const impact = gesturing.reach(body, SIDES, partner, view);
    root.updateMatrixWorld(true);
    return impact;
  };
  const partner = (freeSides: readonly Side[] = SIDES): Partner => ({ bearer: body, freeSides });
  return { root, skeleton, body, gesturing, handAt, palmOf, act, partner };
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
  for (let now = 0; now < 800; now += 16) {
    const impact = ann.act(hers, now, bob.partner());
    bob.act(his, now, ann.partner());
    if (impact) apart.push(ann.handAt("leftHand").distanceTo(bob.handAt("leftHand")));
  }
  expect(apart).toHaveLength(1);
  expect(apart[0]).toBeLessThan(0.045);
  expect(apart[0]).toBeGreaterThan(0.025);
});

it("two people step in for a high five until their hands can meet, and back again", () => {
  const { gesturing } = stand("ann", 0, 0);
  const stepped = (now: number, away: number, isFree = true, isPartnerFree = true) => {
    gesturing.step(gestured("ann", "highFive", "bob"), now);
    const spot = new THREE.Vector3();
    gesturing.stepInto(spot, 0, away, isFree, isPartnerFree);
    return spot.z;
  };
  expect(1.28 - 2 * stepped(450, 1.28)).toBeCloseTo(0.88);
  expect(stepped(0, 1.28)).toBeCloseTo(0);
  expect(stepped(799, 1.28)).toBeCloseTo(0, 3);
  expect([stepped(450, 0.5), stepped(450, 0)]).toEqual([0, 0]);
  expect(stepped(450, 1.28, false)).toBe(0);
  expect(1.28 - stepped(450, 1.28, true, false)).toBeCloseTo(0.62);
});

it("a partner with full hands gets a pat on the shoulder, and no palms meet", () => {
  const [ann, bob] = [stand("ann", 0, 0), stand("bob", 0.62, Math.PI)];
  const pat = gestured("ann", "highFive", "bob");
  const kinds: string[] = [];
  for (let now = 0; now < 800; now += 16) {
    ann.body.gait.spine.rotation.x = 0.15;
    const impact = ann.act(pat, now, bob.partner([]));
    if (!impact) continue;
    kinds.push(impact.kind);
    expect(ann.handAt("leftHand").distanceTo(bob.skeleton.rightArm.getWorldPosition(new THREE.Vector3()))).toBeLessThan(0.12);
  }
  expect(kinds).toEqual(["pat"]);
});

it("a thumbs up closes the fist and leaves the thumb up", () => {
  const ann = stand("ann", 0, 0);
  ann.act(gestured("ann", "thumbsUp"), 1_200);
  const towards = (joint: THREE.Object3D, ahead = 0) => new THREE.Vector3(0, -1, ahead).transformDirection(joint.matrixWorld);
  expect(towards(ann.skeleton.leftThumb, 0.55).y).toBeGreaterThan(0.75);
  expect(towards(ann.skeleton.leftFingers).z).toBeLessThan(0.3);
});

it("people see their own hands when they look out of their own eyes", () => {
  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.08, 10);
  for (const [gesture, hands] of [["wave", ["leftHand"]], ["clap", ["leftHand", "rightHand"]], ["thumbsUp", ["leftHand"]], ["highFive", ["leftHand"]]] as const) {
    for (const pitch of [-0.3, 0, 0.3]) {
      const ann = stand("ann", 0, 0);
      const eyes = ann.skeleton.head.localToWorld(new THREE.Vector3(0, 0.2, 0.06));
      const view = new THREE.Matrix4().makeRotationX(pitch).setPosition(eyes);
      camera.matrixWorldInverse.copy(view).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).invert();
      for (let now = 400; now < 2_000; now += 100) {
        ann.act(gestured("ann", gesture), now, null, view);
        for (const hand of hands) {
          const seen = ann.handAt(hand).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
          expect(Math.max(Math.abs(seen.x), Math.abs(seen.y)), `${gesture} looking ${pitch}`).toBeLessThan(1);
          expect(seen.z).toBeLessThan(1);
        }
      }
    }
  }
});
