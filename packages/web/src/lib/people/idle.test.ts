import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { type Look, defaultLook, encodeLook } from "@t3-office/protocol";
import { createGait } from "../gait3d.ts";
import { Idle, type Moment, momentOf } from "./idle.ts";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "./skeleton.ts";

const HOUR = 3600;
const EVERYTHING: Look = { ...defaultLook("ann"), bag: "backpack", glasses: "round", hat: "cap" };
const PEOPLE = Array.from({ length: 12 }, (_, i) => `person ${i}`);

function momentsOf(identity: string, look: Look): { readonly at: number; readonly moment: Moment }[] {
  const starts: { at: number; moment: Moment }[] = [];
  let last: Moment | null = null;
  for (let at = 0; at < HOUR; at += 0.1) {
    const moment = momentOf(identity, look, at);
    if (moment && (!last || moment.since < last.since)) starts.push({ at, moment });
    last = moment;
  }
  return starts;
}

describe("the small things people do while they stand", () => {
  it("come one at a time, 15 to 40 seconds apart, and not to everybody at once", () => {
    const first = new Set<number>();
    for (const identity of PEOPLE) {
      const starts = momentsOf(identity, EVERYTHING).map(({ at }) => at);
      const gaps = starts.slice(1).map((at, i) => at - starts[i]!);
      expect(Math.min(...gaps)).toBeGreaterThan(15);
      expect(Math.max(...gaps)).toBeLessThan(40);
      first.add(Math.round(starts[0]!));
    }
    expect(first.size).toBeGreaterThan(PEOPLE.length / 2);
  });

  it("fit what the person wears", () => {
    const habits = (look: Look) => new Set(PEOPLE.flatMap((identity) => momentsOf(identity, look)).map(({ moment }) => moment.habit));
    expect(habits(EVERYTHING)).toEqual(new Set(["lookAround", "shiftWeight", "pockets", "straps", "glasses", "hat", "stretch"]));
    expect(habits({ ...EVERYTHING, bag: "none", glasses: "none", hat: "none" })).toEqual(new Set(["lookAround", "shiftWeight", "pockets", "stretch"]));
  });
});

function standing(look: Look) {
  const code = encodeLook(look);
  const skeleton = createSkeleton(code);
  const root = new THREE.Group();
  root.add(skeleton.root);
  root.updateMatrixWorld(true);
  const gaitBody = gaitBodyOf(root, skeleton);
  const [gait, body, idle] = [createGait(gaitBody), bearerBodyOf(gaitBody, skeleton), new Idle("person 3", code)];
  const hand = (side: "leftHand" | "rightHand") => skeleton[side].getWorldPosition(new THREE.Vector3());
  const live = (seconds: number, isAtEase: boolean) => {
    for (const arm of [skeleton.leftArm, skeleton.rightArm, skeleton.leftElbow, skeleton.rightElbow]) arm.rotation.set(0, 0, 0);
    idle.step(code, seconds, isAtEase, 1 / 60);
    gait.step(1 / 60, true, idle.idling);
    idle.reach(body);
    root.updateMatrixWorld(true);
  };
  return { live, hand, skeleton };
}

describe("somebody idle", () => {
  it("puts the hands where they belong, smoothly, with both feet on the ground", () => {
    const { live, hand, skeleton } = standing(EVERYTHING);
    const head = new THREE.Vector3();
    const highest = { hand: 0, step: 0, foot: 0 };
    live(0, true);
    const footAt = skeleton.leftAnkle.getWorldPosition(new THREE.Vector3());
    let before = hand("leftHand");
    for (let seconds = 1 / 60; seconds < 600; seconds += 1 / 60) {
      live(seconds, true);
      const now = hand("leftHand");
      highest.step = Math.max(highest.step, now.distanceTo(before));
      highest.hand = Math.max(highest.hand, now.y);
      highest.foot = Math.max(highest.foot, skeleton.leftAnkle.getWorldPosition(head).distanceTo(footAt));
      before = now;
    }
    expect(highest.hand).toBeGreaterThan(1.6);
    expect(highest.step).toBeLessThan(0.1);
    expect(highest.foot).toBeLessThan(0.02);
  });

  it("does nothing while walking or busy, and lets go at once when called away", () => {
    const { live, hand } = standing(EVERYTHING);
    live(0, false);
    const hanging = hand("leftHand");
    let furthest = 0;
    for (let seconds = 0; seconds < 300; seconds += 1 / 60) {
      live(seconds, false);
      furthest = Math.max(furthest, hand("leftHand").distanceTo(hanging));
    }
    expect(furthest).toBeLessThan(0.01);
    let seconds = 300;
    while (hand("leftHand").distanceTo(hanging) < 0.2) live((seconds += 1 / 60), true);
    for (let frame = 0; frame < 60; frame += 1) live((seconds += 1 / 60), false);
    expect(hand("leftHand").distanceTo(hanging)).toBeLessThan(0.01);
  });
});
