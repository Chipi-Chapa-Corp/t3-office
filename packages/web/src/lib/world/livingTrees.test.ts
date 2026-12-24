import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { BIRDS_PER_FLOCK, Songbirds } from "./songbirds.ts";
import { KitBatch } from "./kitBatch.ts";
import { Kit } from "./kitMesh.ts";
import { ROAD_Y, WALK_Y } from "./levels.ts";
import { sweepPetals } from "./petals.ts";
import type { Placement } from "./plan.ts";
import { openWorkshop } from "./workshop.ts";

const plant = (asset: string, x: number, z = 0): Placement => ({ asset, x, y: 0, z, rotY: 0, scale: 1 });

describe("birds in the trees", () => {
  const trees = Array.from({ length: 20 }, (_, i) => plant("linden", i * 7));
  let kit: Kit;
  let batch: KitBatch;
  let songbirds: Songbirds;
  let camera: THREE.PerspectiveCamera;

  const birdsAt = () => {
    const drawn = batch.root.children[0] as THREE.BatchedMesh;
    return Array.from({ length: drawn.instanceCount / 3 }, (_, i) => new THREE.Vector3().setFromMatrixPosition(drawn.getMatrixAt(i * 3, new THREE.Matrix4())));
  };
  const live = (seconds: number, walkers: readonly THREE.Vector3[]) => {
    for (let t = 0; t < seconds; t += 0.05) songbirds.update(walkers, camera, 0.05);
  };

  beforeAll(() => {
    kit = new Kit(openWorkshop("town"));
    songbirds = new Songbirds(kit, trees, { centerX: 77, centerZ: 0 });
    batch = new KitBatch(kit, songbirds.placements, "street");
    songbirds.attach(batch, 0);
    camera = new THREE.PerspectiveCamera();
    camera.position.set(80, 10, 60);
    camera.lookAt(80, 4, 0);
  });

  it("live in the trees around the office, not at the edge of the world", () => {
    const lonely = new Songbirds(kit, [plant("linden", 0), plant("linden", 400)], { centerX: 400, centerZ: 0 });
    expect(lonely.placements).toHaveLength(BIRDS_PER_FLOCK * 3);
  });

  it("sit still while nobody comes close", () => {
    const before = birdsAt();
    live(3, [new THREE.Vector3(80, 0, 40)]);
    expect(birdsAt()).toEqual(before);
  });

  it("leave for another tree together when somebody walks up, and the others stay", () => {
    const before = birdsAt();
    const home = trees.find(({ x }) => Math.abs(x - before[0]!.x) < 3)!;
    live(20, [new THREE.Vector3(home.x + 1, 0, 0)]);
    const after = birdsAt();
    const moved = after.flatMap((spot, i) => (spot.distanceTo(before[i]!) > 0.01 ? [spot] : []));
    expect(moved).toHaveLength(BIRDS_PER_FLOCK);
    for (const { x, y } of moved) {
      expect(trees.some((tree) => Math.abs(tree.x - x) < 2)).toBe(true);
      expect(Math.abs(x - home.x)).toBeGreaterThan(9);
      expect(y).toBeGreaterThan(2);
    }
  });
});

describe("fallen petals", () => {
  const groundAt = (x: number) => (x < 0 ? ROAD_Y : WALK_Y);

  it("gather on the road along the kerb nearest to a cherry", () => {
    const drifts = sweepPetals([plant("cherry", 1.5), plant("cherry", 30), plant("linden", 1.5, 8)], groundAt);
    expect(drifts).toHaveLength(1);
    expect(groundAt(drifts[0]!.x)).toBe(ROAD_Y);
    expect(drifts[0]!.x).toBeGreaterThan(-0.4);
  });
});
