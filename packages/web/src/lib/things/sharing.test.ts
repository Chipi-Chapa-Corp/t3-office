import { type Look, encodeLook } from "@t3-office/protocol";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Doll } from "../people/testing/doll.ts";
import { LOOKS } from "../people/testing/looks.ts";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../people/skeleton.ts";
import { ThingBearers } from "./bearers.ts";
import { CANOPY, carveUmbrella } from "./kinds/umbrella.ts";
import { cutsBetween, solidOfCarving } from "./testing/clearance.ts";
import { EMPTY_SKY } from "./testing/standWith.ts";
import { ThingStore } from "./thingStore.ts";

const DT = 1 / 30;
const GRASPED = 0.08;
const SHOULDERS_APART = 0.7;
const DEEPEST = 0.01;
const BESIDE = [[SHOULDERS_APART, 0], [-SHOULDERS_APART, 0], [0.5, 0.45], [-0.5, -0.45], [0, -0.8]] as const;
const { tee, puffer, skirt } = LOOKS as Record<"tee" | "puffer" | "skirt", Look>;
const COUPLES = [[tee, tee], [skirt, puffer], [puffer, skirt]] as const;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["performance"] });
});
afterEach(() => {
  vi.useRealTimers();
});

function person(id: string, look: Look, x: number, z: number, yaw: number) {
  const skeleton = createSkeleton(encodeLook(look));
  const root = new THREE.Group().add(skeleton.root);
  root.position.set(x, 0, z);
  root.rotation.y = yaw;
  root.updateMatrixWorld(true);
  return { id, yaw, body: bearerBodyOf(gaitBodyOf(root, skeleton), skeleton), doll: new Doll(look, skeleton) };
}

function under(yaw: number, guestAt: readonly [side: number, ahead: number] | null, hasGuestOwn = false, [holderLook, guestLook]: readonly [Look, Look] = [tee, tee]) {
  const store = new ThingStore();
  const bearers = new ThingBearers(store, EMPTY_SKY, () => undefined);
  const holder = person("holder", holderLook, 0, 0, yaw);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const guests = guestAt ? [person("guest", guestLook, guestAt[0] * cos + guestAt[1] * sin, -guestAt[0] * sin + guestAt[1] * cos, yaw)] : [];
  store.update({ id: "umbrella:one", step: 1, place: { type: "held", by: "holder", isUsed: true } });
  if (hasGuestOwn) store.update({ id: "umbrella:two", step: 1, place: { type: "held", by: "guest", isUsed: true } });
  for (let time = 0; time < 3; time += DT) {
    vi.advanceTimersByTime(DT * 1000);
    for (const { id, body, yaw: facing } of [holder, ...guests]) bearers.pose(id, { body, distance: 0, yaw: facing, slope: 0, isAloft: false, dt: DT, view: null, isGesturing: false });
  }
  const { matrix } = bearers.carriageOf("holder", "umbrella:one")!;
  const apex = new THREE.Vector3(0, 0, CANOPY.apex).applyMatrix4(matrix);
  const cover = ({ body }: typeof holder) => {
    const head = body.gait.head.getWorldPosition(new THREE.Vector3());
    return Math.hypot(head.x - apex.x, head.z - apex.z) / CANOPY.radius;
  };
  return { apex, matrix, holder, guests, cover };
}

describe("an open umbrella", () => {
  it.each(BESIDE)("covers the heads of the holder and of a guest at %f beside and %f ahead", (side, ahead) => {
    const { holder, guests, cover } = under(0.8, [side, ahead]);
    expect(cover(holder)).toBeLessThan(1);
    expect(cover(guests[0]!)).toBeLessThan(1);
  });

  it.each(BESIDE)("goes through neither the holder nor a guest at %f beside and %f ahead", (side, ahead) => {
    const carving = carveUmbrella();
    const solids = [carving["umbrella#stick"], carving["umbrella#canopy"]].map(solidOfCarving);
    const cuts = COUPLES.flatMap((couple) => {
      const { holder, guests, matrix } = under(0.8, [side, ahead], false, couple);
      return [holder, ...guests].flatMap(({ id, body, doll }) => solids.flatMap((solid) => cutsBetween(solid, matrix, body, doll).map((cut) => ({ couple: COUPLES.indexOf(couple), id, ...cut }))));
    });
    expect(cuts.filter(({ depth }) => depth > DEEPEST)).toEqual([]);
  });

  it("stays in the hand while it leans over", () => {
    const { holder, matrix } = under(0.8, [SHOULDERS_APART, 0]);
    const hand = holder.body.arms[0].hand.getWorldPosition(new THREE.Vector3());
    expect(hand.distanceTo(new THREE.Vector3(0, 0, -0.38).applyMatrix4(matrix))).toBeLessThan(GRASPED);
  });

  it("stands straight for somebody alone, for people further off and for a neighbour under an umbrella of their own", () => {
    const alone = under(0.8, null).apex;
    expect(under(0.8, [2, 0]).apex.distanceTo(alone)).toBeLessThan(0.01);
    expect(under(0.8, [SHOULDERS_APART, 0], true).apex.distanceTo(alone)).toBeLessThan(0.01);
  });
});
