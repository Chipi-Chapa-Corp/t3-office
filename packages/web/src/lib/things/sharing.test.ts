import { type Look, encodeLook } from "@t3-office/protocol";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Doll } from "../people/testing/doll.ts";
import { LOOKS } from "../people/testing/looks.ts";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../people/skeleton.ts";
import { depthAt } from "../physics/testing/solid.ts";
import { ThingBearers } from "./bearers.ts";
import { CANOPY, carveUmbrella } from "./kinds/umbrella.ts";
import { cutsBetween, solidOf, solidOfCarving } from "./testing/clearance.ts";
import { EMPTY_SKY, IN_THE_OPEN } from "./testing/standWith.ts";
import { ThingStore } from "./thingStore.ts";

const DT = 1 / 30;
const GRASPED = 0.08;
const SHOULDERS_APART = 0.7;
const DEEPEST = 0.01;
const FASTEST = 9;
const GRIP = new THREE.Vector3(0, 0, -0.38);
const handOf = (side: number) => (side > 0 ? 1 : 0);
const BESIDE = [[SHOULDERS_APART, 0], [-SHOULDERS_APART, 0], [0.5, 0.45], [-0.5, 0.45]] as const;
const AROUND = [...BESIDE, [0.5, -0.45], [-0.5, -0.45], [0, -0.8]] as const;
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
  const live = (seconds: number) => {
    for (let time = 0; time < seconds; time += DT) {
      vi.advanceTimersByTime(DT * 1000);
      for (const { id, body, yaw: facing } of [holder, ...guests]) bearers.pose(id, { body, distance: 0, yaw: facing, slope: 0, isAloft: false, dt: DT, view: null, isGesturing: false, around: IN_THE_OPEN });
    }
    return bearers.carriageOf("holder", "umbrella:one")!.matrix;
  };
  const matrix = live(3);
  const apex = new THREE.Vector3(0, 0, CANOPY.apex).applyMatrix4(matrix);
  const cover = ({ body }: typeof holder) => {
    const head = body.gait.head.getWorldPosition(new THREE.Vector3());
    return Math.hypot(head.x - apex.x, head.z - apex.z) / CANOPY.radius;
  };
  return { apex, matrix, holder, guests, cover, live, store };
}

describe("an open umbrella", () => {
  it.each(BESIDE)("covers the heads of the holder and of a guest at %f beside and %f ahead", (side, ahead) => {
    const { holder, guests, cover } = under(0.8, [side, ahead]);
    expect(cover(holder)).toBeLessThan(1);
    expect(cover(guests[0]!)).toBeLessThan(1);
  });

  it.each(AROUND)("goes through neither the holder nor a guest at %f beside and %f ahead", (side, ahead) => {
    const carving = carveUmbrella();
    const solids = [carving["umbrella#stick"], carving["umbrella#canopy"]].map(solidOfCarving);
    const cuts = COUPLES.flatMap((couple) => {
      const { holder, guests, matrix } = under(0.8, [side, ahead], false, couple);
      return [holder, ...guests].flatMap(({ id, body, doll }) => solids.flatMap((solid) => cutsBetween(solid, matrix, body, doll).map((cut) => ({ couple: COUPLES.indexOf(couple), id, ...cut }))));
    });
    expect(cuts.filter(({ depth }) => depth > DEEPEST)).toEqual([]);
  });

  it.each(AROUND)("is held by an arm that does not go through the holder, with a guest at %f beside and %f ahead", (side, ahead) => {
    for (const couple of COUPLES) {
      const { holder, matrix } = under(0.8, [side, ahead], false, couple);
      const { grid, isFull } = solidOf(holder.doll.trianglesIn(new THREE.Matrix4()).torso);
      const { elbow, hand } = holder.body.arms[handOf(side)];
      const [from, to] = [elbow, hand].map((joint) => joint.getWorldPosition(new THREE.Vector3())) as [THREE.Vector3, THREE.Vector3];
      expect(to.distanceTo(GRIP.clone().applyMatrix4(matrix))).toBeLessThan(GRASPED);
      for (let share = 0.3; share <= 1; share += 0.1) {
        const [x, y, z] = from.clone().lerp(to, share).sub(new THREE.Vector3(...grid.low)).divideScalar(grid.cell).floor().toArray();
        const isBeside = x < 0 || y < 0 || z < 0 || x >= grid.size[0] || y >= grid.size[1] || z >= grid.size[2];
        expect(isBeside || !isFull[x + grid.size[0] * (y + grid.size[1] * z)] ? 0 : depthAt(grid, isFull, [x, y, z])).toBeLessThan(DEEPEST);
      }
    }
  });

  it("comes back to the first hand before it closes", () => {
    const { holder, live, store } = under(0.8, [SHOULDERS_APART, 0]);
    const palm = holder.body.arms[1].hand;
    store.update({ id: "umbrella:one", step: 1, place: { type: "held", by: "holder", isUsed: false } });
    const last = palm.getWorldPosition(new THREE.Vector3());
    for (let time = 0; time < 2; time += DT) {
      live(DT);
      const now = palm.getWorldPosition(new THREE.Vector3());
      expect(now.distanceTo(last)).toBeLessThan(FASTEST * DT);
      last.copy(now);
    }
    expect(holder.body.arms[0].hand.getWorldPosition(new THREE.Vector3()).distanceTo(GRIP.clone().applyMatrix4(live(DT)))).toBeLessThan(GRASPED);
  });

  it("stands straight for somebody alone, for people further off and for a neighbour under an umbrella of their own", () => {
    const alone = under(0.8, null).apex;
    expect(under(0.8, [2, 0]).apex.distanceTo(alone)).toBeLessThan(0.01);
    expect(under(0.8, [SHOULDERS_APART, 0], true).apex.distanceTo(alone)).toBeLessThan(0.01);
  });
});
