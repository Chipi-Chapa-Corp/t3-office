import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { BIRDS_PER_FLOCK, Songbirds } from "./songbirds.ts";
import { KitBatch } from "./kitBatch.ts";
import { joinKits } from "./kitFormat.ts";
import { Kit } from "./kitMesh.ts";
import { isUnder } from "../weather/rainfall.ts";
import { ROAD_Y, WALK_Y } from "./levels.ts";
import { sweepPetals } from "./petals.ts";
import type { Placement } from "./plan.ts";
import { openWorkshop } from "./workshop.ts";

const plant = (asset: string, x: number, z = 0): Placement => ({ asset, x, y: 0, z, rotY: 0, scale: 1 });

describe("birds in the trees", () => {
  const trees = Array.from({ length: 20 }, (_, i) => plant("linden", i * 7));
  const roofs = Array.from({ length: 12 }, (_, i) => ({ x: i * 12, z: 14, radius: 1.5, rim: 2.2, floor: 0 }));
  let kit: Kit;
  let batch: KitBatch;
  let songbirds: Songbirds;
  let camera: THREE.PerspectiveCamera;
  const focus = new THREE.Vector3(80, 1, 45);

  const birdsAt = () => {
    const drawn = batch.root.children[0] as THREE.BatchedMesh;
    return Array.from({ length: drawn.instanceCount / 3 }, (_, i) => new THREE.Vector3().setFromMatrixPosition(drawn.getMatrixAt(i * 3, new THREE.Matrix4())));
  };
  const live = (seconds: number, walkers: readonly THREE.Vector3[], rain = 0) => {
    for (let t = 0; t < seconds; t += 0.05) songbirds.update(walkers, camera, focus, rain, 0.05);
  };

  beforeAll(() => {
    kit = new Kit(joinKits([openWorkshop("town"), openWorkshop("greenery")]));
    songbirds = new Songbirds(kit, trees, { centerX: 77, centerZ: 0 }, roofs, () => false);
    batch = new KitBatch(kit, songbirds.placements, "street");
    songbirds.attach(batch, 0);
    camera = new THREE.PerspectiveCamera();
    camera.position.set(80, 10, 60);
    camera.lookAt(80, 4, 0);
  });

  it("live in the trees around the office, not at the edge of the world", () => {
    const lonely = new Songbirds(kit, [plant("linden", 0), plant("linden", 400)], { centerX: 400, centerZ: 0 }, [], () => false);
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

  it("let one of them at a time dash on foot from roof to roof while it rains", () => {
    const parasols = [0, 5, 60, 65].map((x) => ({ x, z: 14, radius: 1.5, rim: 2.2, floor: 0 }));
    const flock = new Songbirds(kit, trees.slice(0, 1), { centerX: 0, centerZ: 0 }, parasols, () => false);
    const drawn = new KitBatch(kit, flock.placements, "street");
    flock.attach(drawn, 0);
    const close = new THREE.PerspectiveCamera();
    close.position.set(2, 6, 30);
    close.lookAt(2, 0, 14);
    const mesh = drawn.root.children[0] as THREE.BatchedMesh;
    const spots = () => Array.from({ length: BIRDS_PER_FLOCK }, (_, i) => new THREE.Vector3().setFromMatrixPosition(mesh.getMatrixAt(i * 3, new THREE.Matrix4())));
    const roofOf = ({ x, y, z }: THREE.Vector3) => parasols.findIndex((roof) => isUnder(roof, x, y, z));
    const pass = (seconds: number, seen: (at: readonly THREE.Vector3[]) => void) => {
      for (let t = 0; t < seconds; t += 0.05) {
        flock.update([], close, new THREE.Vector3(80, 0, 14), 1, 0.05);
        seen(spots());
      }
    };
    pass(20, () => undefined);
    const homes = new Set<number>();
    let last: readonly THREE.Vector3[] = spots();
    pass(60, (now) => {
      expect(now.filter((at, i) => at.distanceTo(last[i]!) > 1e-6).length).toBeLessThanOrEqual(1);
      for (const { y } of now) expect(y).toBeLessThan(0.1);
      homes.add(roofOf(now[0]!));
      last = now;
    });
    expect(homes).toEqual(new Set([-1, 0, 1]));
    for (const at of last.slice(1)) expect(roofOf(at)).toBe(roofOf(last[1]!));
  });

  it.each(["bird_bath", "bird_house"])("come to a %s that offers something once people have stepped back, and leave when it is empty", (asset) => {
    const table = plant(asset, 8, 6);
    let isInviting = false;
    const flock = new Songbirds(kit, [trees[0]!, table], { centerX: 0, centerZ: 0 }, [], () => isInviting);
    const drawn = new KitBatch(kit, flock.placements, "street");
    flock.attach(drawn, 0);
    const mesh = drawn.root.children[0] as THREE.BatchedMesh;
    const guests = () => Array.from({ length: BIRDS_PER_FLOCK }, (_, i) => new THREE.Vector3().setFromMatrixPosition(mesh.getMatrixAt(i * 3, new THREE.Matrix4()))).filter(({ x, y, z }) => Math.hypot(x - table.x, z - table.z) < 1 && y < 2.7).length;
    const pass = (walkers: readonly THREE.Vector3[], rain = 0) => {
      for (let t = 0; t < 12; t += 0.05) flock.update(walkers, camera, new THREE.Vector3(8, 1, 14), rain, 0.05);
      return guests();
    };
    const beside = new THREE.Vector3(8, 0, 7);
    expect(pass([])).toBe(0);
    isInviting = true;
    expect(pass([beside])).toBe(0);
    expect(pass([new THREE.Vector3(8, 0, 12)])).toBe(BIRDS_PER_FLOCK);
    isInviting = false;
    expect(pass([])).toBe(0);
  });

  it("sit out the rain on the ground under roofs and go back to the trees after it", () => {
    live(20, [], 1);
    for (const bird of birdsAt()) expect(roofs.some((roof) => isUnder(roof, bird.x, bird.y, bird.z))).toBe(true);
    live(20, []);
    for (const { x, y, z } of birdsAt()) {
      expect(y).toBeGreaterThan(2);
      expect(trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 4)).toBe(true);
    }
  });

  it("are not left hanging in the air when a tree opens up in front of a person", () => {
    const drawn = batch.root.children[0] as THREE.BatchedMesh;
    const shown = () => Array.from({ length: drawn.instanceCount / 3 }, (_, i) => drawn.getVisibleAt(i * 3));
    const home = trees.find(({ x }) => Math.abs(x - birdsAt()[0]!.x) < 3)!;
    const flock = birdsAt().map(({ x }) => Math.abs(x - home.x) < 3);
    camera.position.set(home.x, 4, 12);
    focus.set(home.x, 1, -4);
    live(0.1, []);
    expect(shown()).toEqual(flock.map((isHere) => !isHere));
    focus.set(home.x + 40, 1, 20);
    live(0.1, []);
    expect(shown()).not.toContain(false);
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
