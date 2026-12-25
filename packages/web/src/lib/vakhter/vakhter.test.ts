import { createDefaultVakhterStatus, decodeLook, type VakhterPhase } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { NECK_BASE, STATURES } from "../people/anatomy.ts";
import { Crowd, type Person } from "../people/crowd.ts";
import { emptyFigure } from "../people/figures.ts";
import { VAKHTER_LOOK } from "../people/uniforms.ts";
import { BOOTH, PHONE } from "../world/vakhterPlan.ts";
import { buildHandset } from "./handset.ts";
import { Vakhter } from "./vakhter.ts";

const FRAME = 1 / 30;
const [AT_THE_COUNTER, FAR_AWAY] = [new THREE.Vector3(0, 0, 1.6), new THREE.Vector3(0, 0, 30)];
const SCALE = STATURES[decodeLook(VAKHTER_LOOK).height];

class WatchedCrowd extends Crowd {
  person: Person | null = null;

  constructor() {
    super(() => Promise.resolve(emptyFigure()));
  }

  override enter(...order: Parameters<Crowd["enter"]>): Person {
    const person = super.enter(...order);
    const leave = person.leave;
    return (this.person = Object.assign(person, { leave: () => {
      leave();
      this.person = null;
    } }));
  }
}

function openBooth() {
  const crowd = new WatchedCrowd();
  const vakhter = new Vakhter(crowd);
  const root = new THREE.Group();
  const handset = buildHandset();
  const cradle = new THREE.Vector3(PHONE.x, BOOTH.desk + PHONE.cradle, -PHONE.y);
  handset.position.copy(cradle);
  root.add(handset);
  let seconds = 0;
  const pass = (phase: VakhterPhase, length: number, people: readonly THREE.Vector3[] = [FAR_AWAY]) => {
    for (const end = seconds + length; seconds < end; seconds += FRAME) vakhter.step({ root, handset, cradle, worldX: 0, worldZ: 0 }, { ...createDefaultVakhterStatus(true), phase }, people, seconds, FRAME);
  };
  const spotOf = (joint: "leftHand" | "rightHand") => crowd.person!.skeleton[joint].getWorldPosition(new THREE.Vector3());
  const onHead = (...at: [number, number, number]) => crowd.person!.skeleton.head.localToWorld(new THREE.Vector3(...at));
  return { crowd, handset, cradle, pass, spotOf, onHead };
}

describe("Vakhter at his booth", () => {
  it("is away while the voice line is off, and comes back with it", () => {
    const { crowd, pass } = openBooth();
    pass("offline", 1);
    expect(crowd.person).toBeNull();
    pass("idle", 1);
    expect(crowd.person).not.toBeNull();
    pass("offline", 1);
    expect(crowd.person).toBeNull();
  });

  it("stands behind the counter with both hands on the desk", () => {
    const { pass, spotOf } = openBooth();
    pass("idle", 3);
    for (const hand of [spotOf("leftHand"), spotOf("rightHand")]) {
      expect(hand.y).toBeGreaterThan(BOOTH.desk);
      expect(hand.y).toBeLessThan(BOOTH.desk + 0.08);
      expect(hand.z).toBeLessThan(BOOTH.depth / 2 - 0.3);
    }
  });

  it("takes the receiver to his ear with his hand while he thinks, and puts it back", () => {
    const { handset, cradle, pass, spotOf, onHead } = openBooth();
    pass("idle", 1);
    pass("thinking", 4);
    expect(handset.position.distanceTo(onHead(0.12, 0.1, 0))).toBeLessThan(0.09 * SCALE);
    expect(handset.position.distanceTo(spotOf("rightHand"))).toBeLessThan(0.05);
    pass("idle", 4);
    expect(handset.position.toArray()).toEqual(cradle.toArray());
  });

  it("salutes whoever comes to the counter, once", () => {
    const { pass, spotOf } = openBooth();
    pass("idle", 3);
    pass("idle", 1, [AT_THE_COUNTER]);
    expect(spotOf("rightHand").y).toBeGreaterThan(BOOTH.floor + (NECK_BASE + 0.05) * SCALE);
    pass("idle", 4, [AT_THE_COUNTER]);
    expect(spotOf("rightHand").y).toBeLessThan(BOOTH.top + 0.1);
  });

  it("moves his mouth only while he speaks", () => {
    const { crowd, pass } = openBooth();
    pass("listening", 1);
    expect(crowd.person!.voice).toBe(0);
    pass("speaking", 1);
    expect(crowd.person!.voice).toBeGreaterThan(0);
  });
});
