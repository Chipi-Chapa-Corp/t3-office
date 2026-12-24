import { type PlacedFurniture, type Release, WORLD_SCALE, defaultLook, encodeLook } from "@t3-office/protocol";
import * as THREE from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { relaxFingers } from "../people/armPose.ts";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "../people/skeleton.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { BEATER, buildGong, GONG, PARTS } from "./gongModel.ts";
import { Gongs } from "./gongs.ts";
import { GongStore } from "./gongStore.ts";
import { HIT_AFTER, STROKE_SECONDS, SWING_SECONDS } from "./swing.ts";

const ITEM: PlacedFurniture = { id: "g", kind: "gong", x: 400, y: 700, rotation: 0.7, lit: true };
const NEWS: Release = { id: "r", title: "The Mile", line: "Go and see", by: "Ann", at: 0 };
const STEP = 1 / 60;

beforeAll(stubBrowser);

function hang() {
  const [ring, struck, pop] = [vi.fn(), vi.fn(), vi.fn()];
  const store = new GongStore(ring);
  const gongs = new Gongs(store, () => ({ at: () => ({ play: struck }) }) as unknown as OfficeSoundEngine, pop);
  const mesh = buildGong();
  mesh.position.set(ITEM.x * WORLD_SCALE, 0, ITEM.y * WORLD_SCALE);
  mesh.rotation.y = ITEM.rotation;
  mesh.updateMatrixWorld(true);
  gongs.hang([ITEM], new Map([["g", mesh]]));
  const run = (seconds: number, each = () => {}) => {
    for (let frame = 0; frame < seconds / STEP; frame += 1) {
      gongs.live(STEP);
      each();
    }
  };
  const disc = mesh.getObjectByName(PARTS.disc)!;
  const beater = mesh.getObjectByName(PARTS.beater)!;
  return { gongs, store, mesh, disc, beater, ring, struck, pop, run };
}

function standAt(mesh: THREE.Object3D, across: number, before: number, height: "petite" | "average" | "towering") {
  const skeleton = createSkeleton(encodeLook({ ...defaultLook("ann"), height }));
  const root = new THREE.Group().add(skeleton.root);
  const body = bearerBodyOf(gaitBodyOf(root, skeleton), skeleton);
  mesh.localToWorld(root.position.set(across, 0, before));
  const pose = (gongs: Gongs) => {
    for (const joint of [skeleton.body, skeleton.leftArm, skeleton.leftElbow]) joint.rotation.set(0, 0, 0);
    skeleton.body.rotation.y = ITEM.rotation + (before > 0 ? Math.PI : 0);
    relaxFingers(body);
    root.updateMatrixWorld(true);
    gongs.pose("ann", body);
  };
  return { pose, body };
}

describe.each(["petite", "average", "towering"] as const)("a %s person at the gong", (height) => {
  it.each([[0, 0.8], [0.3, 0.95], [-0.3, 0.7], [0, -0.85]])("hits the disc with the beater in the hand from %f m aside and %f m before it", (across, before) => {
    const { gongs, mesh, beater, run } = hang();
    const { pose, body } = standAt(mesh, across, before, height);
    gongs.strike("g", "ann");
    run(HIT_AFTER, () => pose(gongs));
    const [held] = gongs.root.children;
    const head = mesh.worldToLocal(new THREE.Vector3(0, BEATER.head, 0).applyMatrix4(held!.matrixWorld));
    expect(Math.hypot(head.x, head.y - GONG.middle)).toBeLessThan(GONG.radius * 0.5);
    expect(Math.abs(head.z - Math.sign(before) * GONG.face)).toBeLessThan(0.05);
    const grip = new THREE.Vector3(0, BEATER.grip, 0).applyMatrix4(held!.matrixWorld);
    expect(grip.distanceTo(body.arms[0].hand.getWorldPosition(new THREE.Vector3()))).toBeLessThan(0.04);
    expect(beater.visible).toBe(false);
    run(STROKE_SECONDS, () => pose(gongs));
    expect(gongs.root.children).toHaveLength(0);
    expect(beater.visible).toBe(true);
  });
});

it("rings once for a stroke, swings away from who struck it and comes to rest", () => {
  const { gongs, mesh, disc, struck, run } = hang();
  const { pose } = standAt(mesh, 0, -0.85, "average");
  gongs.strike("g", "ann");
  run(HIT_AFTER - STEP * 2, () => pose(gongs));
  expect([struck.mock.calls.length, disc.rotation.x]).toEqual([0, 0]);
  run(0.3, () => pose(gongs));
  expect(disc.rotation.x).toBeLessThan(-0.03);
  run(SWING_SECONDS + 1);
  expect(struck).toHaveBeenCalledTimes(1);
  expect(disc.rotation.x).toBe(0);
  expect(gongs.live(STEP)).toBe(false);
});

it("celebrates a release that was just announced, not one that somebody finds on arrival", () => {
  const { store, disc, ring, pop, run } = hang();
  store.hear({ type: "latest_release", release: NEWS });
  run(0.3);
  expect([ring.mock.calls.length, pop.mock.calls.length, disc.rotation.x, store.banner]).toEqual([0, 0, 0, null]);
  store.hear({ type: "release_announced", release: { ...NEWS, id: "s" } });
  run(0.3);
  expect(ring).toHaveBeenCalledTimes(1);
  expect(pop).toHaveBeenCalledTimes(2);
  expect(disc.rotation.x).not.toBe(0);
  expect(store.banner?.id).toBe("s");
  store.close();
});

it("can be struck from both sides, and not from beside it or across the room", () => {
  const { gongs, mesh } = hang();
  const at = (across: number, before: number) => {
    const { x, z } = mesh.localToWorld(new THREE.Vector3(across, 0, before));
    return gongs.near(x, z)?.id ?? null;
  };
  expect([at(0, 0.9), at(0, -0.9), at(1.1, 0.6), at(0, 2.5)]).toEqual(["g", "g", null, null]);
});
