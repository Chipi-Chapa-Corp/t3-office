import * as THREE from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { JanitorPhase } from "@t3-office/protocol";
import { cloneModel, loadModel } from "../modelLoader.ts";
import type { Bone } from "../people/form.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { BLANKET, SHAPES, coverAt } from "./blanket.ts";
import { turnedAt } from "./bedtime.ts";
import { FRAME, type Spot, janitor, middle, realBed } from "./testing/night.ts";
import { IN_BED } from "./timeline.ts";

const SITS_DOWN = 1.5;
const LYING_DOWN = SITS_DOWN + IN_BED;
const PILLOW = { from: -1.6, to: -0.85 } as const;
const BRIM = new THREE.Vector3(0, 0.185, 0.2);
const [INSTEP, RIM] = [0.095, 0.185];
const down = new THREE.Vector3(0, -1, 0);
let bedAt: (at: THREE.Vector3) => number;

beforeAll(async () => {
  stubBrowser();
  await Promise.all([loadModel("janitor/bed"), loadModel("janitor/janitor_cap")]);
  bedAt = realBed();
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const handAt = (hand: THREE.Object3D) => hand.getWorldPosition(new THREE.Vector3()).sub(middle);

it("sits down on the edge, swings the legs up and lies on the back with the head on the pillow", () => {
  const { live, at, bedtime, person, skeleton, fastest } = janitor();
  live("returning_bed", 1);
  live("lying_down", LYING_DOWN);
  expect(person.isAsleep).toBe(true);
  const head = at("head");
  expect(head.x).toBeGreaterThan(PILLOW.from);
  expect(head.x).toBeLessThan(PILLOW.to);
  expect(new THREE.Vector3(0, 0, 1).transformDirection(skeleton.body.matrixWorld).y).toBeGreaterThan(0.95);
  expect(bedtime.isInBed).toBe(true);
  expect(fastest()).toBeLessThan(3.6);
});

it("gets up the way he lay down and stands beside the bed", () => {
  const { live, root, target, bedtime, cap, person, skeleton, fastest } = janitor();
  live("lying_down", LYING_DOWN);
  live("waking", 7.2);
  expect(bedtime.isInBed).toBe(false);
  expect(person.isAsleep).toBe(false);
  expect(root.position.distanceTo(target)).toBeLessThan(0.05);
  expect(cap.parent).toBe(skeleton.head);
  expect(fastest()).toBeLessThan(3.6);
});

it.each([0.4, 2, 3.2, 4.5, 6.5, 8.6, 10])("can be knocked out of bed %d s after he starts to lie down", (seconds) => {
  const { live, root, target, bedtime, cap, skeleton, isShoeless, boots } = janitor();
  live("returning_bed", 0.5);
  live("lying_down", seconds);
  bedtime.leaveAtOnce();
  expect(bedtime.isInBed).toBe(false);
  expect(isShoeless()).toBe(false);
  expect(boots()).toBeNull();
  expect(cap.parent).toBe(skeleton.head);
  live("grabbing_mop", 2);
  expect(root.position.distanceTo(target)).toBeLessThan(0.05);
  live("lying_down", 6);
  expect(bedtime.isInBed).toBe(true);
});

it("leaves his boots standing where his feet were, toes to the room, sleeps in socks and steps back into them", () => {
  const { live, at, isShoeless, boots } = janitor();
  live("returning_bed", 1);
  live("lying_down", SITS_DOWN);
  expect(isShoeless()).toBe(false);
  const feet = at("leftAnkle").add(at("rightAnkle")).divideScalar(2);
  live("lying_down", IN_BED);
  expect(isShoeless()).toBe(true);
  const pair = new THREE.Box3().setFromObject(boots()!);
  expect(pair.min.y).toBeCloseTo(0, 2);
  const inside = boots()!.position.clone().sub(middle);
  expect(Math.hypot(inside.x - feet.x, inside.z - feet.z)).toBeLessThan(0.03);
  expect(pair.max.z - boots()!.position.z).toBeGreaterThan(boots()!.position.z - pair.min.z);
  live("waking", 7.2);
  expect(isShoeless()).toBe(false);
  expect(boots()).toBeNull();
});

it("lifts his feet up out of the boots and lowers them back in, no sock ever shows through the leather", () => {
  const { live, spots, boots } = janitor();
  const caster = new THREE.Raycaster();
  const bothSides = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const through: string[] = [];
  let inside = 0;
  const watch = (phase: JanitorPhase, seconds: number) => {
    for (let left = seconds; left > 0; left -= FRAME * 3) {
      live(phase, FRAME * 3);
      const pair = boots();
      if (!pair) continue;
      pair.traverse((part) => part instanceof THREE.Mesh && (part.material = bothSides));
      const inBoots = [...spots()].filter(({ bone, at }) => /Ankle/.test(bone) && at.y < RIM);
      for (const { bone, at } of inBoots.filter((_, i) => i % 9 === 0)) {
        const spot = at.add(middle);
        const from = pair.children[bone === "leftAnkle" ? 0 : 1]!.getWorldPosition(new THREE.Vector3());
        if (spot.y > INSTEP) from.y = spot.y;
        else from.set(from.x, INSTEP / 2, spot.z);
        const reach = from.distanceTo(spot);
        caster.set(from, spot.clone().sub(from).normalize());
        inside += 1;
        const leather = caster.intersectObject(pair).at(-1);
        const out = reach - (leather?.distance ?? 0);
        if (out > 0.004) through.push(`${phase} ${left.toFixed(2)} s left, ${bone} at ${spot.y.toFixed(3)} by ${out.toFixed(3)}`);
      }
    }
  };
  live("returning_bed", 1);
  live("lying_down", SITS_DOWN);
  watch("lying_down", 2.8);
  live("lying_down", 6);
  live("waking", 3);
  watch("waking", 2.6);
  expect(inside).toBeGreaterThan(500);
  expect(through, through.filter((_, i) => i % Math.ceil(through.length / 40) === 0).join(" | ")).toEqual([]);
});

function lowestOf(spots: Iterable<Spot>): ReadonlyMap<string, number> {
  const lowest = new Map<string, number>();
  for (const { bone, height, at } of spots) {
    if (at.y > 1.1) continue;
    const side = bone.startsWith("left") ? "left" : "right";
    const part =
      bone === "head" ? "head" : /Ankle/.test(bone) ? `${side} heel` : /Knee/.test(bone) ? (height > 0.2 && height < 0.46 ? `${side} calf` : null) : /Arm/.test(bone) ? (height > 1.12 ? `${side} shoulder` : null) : /Fingers|Elbow|Thumb/.test(bone) ? `${side} hand` : /Leg|skirt/.test(bone) || height < 0.86 ? (height > 0.7 ? "seat" : null) : height > 1.02 && height < 1.3 ? "back" : null;
    if (part) lowest.set(part, Math.min(lowest.get(part) ?? Infinity, at.y - bedAt(at)));
  }
  return lowest;
}

const TOUCHES = { above: 0.02, below: -0.04 } as const;

it.each([
  ["on his back", 10, "onTheBack", ["head", "back", "seat", "left calf", "right calf", "left heel", "right heel"]],
  ["on one side", 36, "onTheSide", ["head", "right shoulder", "seat", "right heel"]],
  ["on the other side", 88, "onTheSide", ["head", "left shoulder", "seat", "left heel"]],
] as const)("lies %s: touches the bed all along, sinks into nothing, legs under the blanket", (_, seconds, shape, resting) => {
  const { live, spots, wait } = janitor();
  wait(seconds);
  live("sleeping", 1);
  const lowest = lowestOf(spots());
  for (const part of resting) expect(lowest.get(part), part).toBeLessThan(TOUCHES.above);
  for (const [part, gap] of lowest) expect(gap, part).toBeGreaterThan(TOUCHES.below);
  let [bare, furthest] = [0, 0];
  for (const { bone, at } of spots()) {
    furthest = Math.max(furthest, at.x);
    if (/Leg|Knee|Ankle|body/.test(bone) && at.x > BLANKET.hem + 0.02) bare = Math.max(bare, at.y - BLANKET.on - coverAt(SHAPES[shape], at.x, at.z));
  }
  expect(bare).toBeLessThan(0.01);
  expect(furthest).toBeLessThan(BLANKET.foot - 0.5);
});

it("pulls the blanket up with both hands, over his feet and knees, and throws it off the same way", () => {
  const { live, bedtime, blanket, skeleton, spots } = janitor();
  const [from, eye] = [new THREE.Raycaster(), new THREE.Vector3()];
  let [covered, bare, carried, loosest] = [0, 0, 0, 0];
  let hem = Infinity;
  const watch = (phase: JanitorPhase, seconds: number) => {
    for (let left = seconds; left > 0; left -= FRAME * 3) {
      live(phase, FRAME * 3);
      const box = new THREE.Box3().setFromObject(blanket());
      const x = box.min.x - middle.x;
      if (Math.abs(x - hem) > 0.004) {
        carried += 1;
        for (const hand of [skeleton.leftHand, skeleton.rightHand]) loosest = Math.max(loosest, Math.abs(handAt(hand).x - x), handAt(hand).y - box.max.y);
      }
      hem = x;
      const tops = new Map<Bone, THREE.Vector3>();
      for (const { bone, at } of spots()) if (/Knee|Ankle/.test(bone) && at.y > (tops.get(bone)?.y ?? 0)) tops.set(bone, at);
      for (const top of tops.values()) {
        from.set(eye.copy(top).add(middle).setY(3), down);
        const [cloth] = from.intersectObject(blanket());
        if (!cloth) continue;
        covered += 1;
        bare = Math.max(bare, top.y - cloth.point.y);
      }
    }
  };
  live("lying_down", SITS_DOWN + 4.3);
  hem = new THREE.Box3().setFromObject(blanket()).min.x - middle.x;
  watch("lying_down", 2.4);
  live("lying_down", 2);
  live("waking", 1);
  hem = new THREE.Box3().setFromObject(blanket()).min.x - middle.x;
  watch("waking", 1.8);
  expect(bedtime.isInBed).toBe(true);
  expect(covered).toBeGreaterThan(80);
  expect(bare).toBeLessThan(0.01);
  expect(carried).toBeGreaterThan(10);
  expect(loosest).toBeLessThan(0.05);
});

it("carries the cap in his hand between his head and the headboard, both ways", () => {
  const { live, cap, skeleton } = janitor(cloneModel("janitor/janitor_cap")!);
  const brim = () => handAt(skeleton.leftHand).distanceTo(cap.localToWorld(BRIM.clone()).sub(middle));
  const last = new THREE.Vector3();
  let [moved, loosest] = [0, 0];
  const watch = (phase: JanitorPhase, seconds: number) => {
    for (let left = seconds; left > 0; left -= FRAME) {
      last.copy(cap.getWorldPosition(new THREE.Vector3()));
      live(phase, FRAME);
      if (cap.parent === skeleton.head || cap.getWorldPosition(new THREE.Vector3()).distanceTo(last) < 1e-4) continue;
      moved += 1;
      loosest = Math.max(loosest, brim());
    }
  };
  live("returning_bed", 1);
  watch("lying_down", LYING_DOWN + 1);
  const hung = cap.getWorldPosition(new THREE.Vector3()).sub(middle);
  expect(hung.x).toBeLessThan(-1.7);
  expect(moved).toBeGreaterThan(30);
  watch("waking", 7.2);
  expect(cap.parent).toBe(skeleton.head);
  expect(loosest).toBeLessThan(0.02);
});

it("whoever comes in while he sleeps finds him under the blanket at once, boots beside the bed", () => {
  const { live, person, boots } = janitor();
  live("sleeping", FRAME);
  expect(person.isAsleep).toBe(true);
  expect(boots()).not.toBeNull();
});

it("turns over now and then, slowly, and mostly lies still", () => {
  let [moving, fastest] = [0, 0];
  for (let time = 0; time < 300; time += FRAME) {
    const pace = Math.abs(turnedAt(time + FRAME) - turnedAt(time)) / FRAME;
    fastest = Math.max(fastest, pace);
    if (pace > 0.001) moving += FRAME;
  }
  expect(moving).toBeGreaterThan(5);
  expect(moving).toBeLessThan(60);
  expect(fastest).toBeLessThan(1.6);
});
