import { type Collider, createCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { extractSolidParts, type SolidParts, standProp } from "../physics/testing/visibleWorld.ts";
import { KIT_UNIT } from "../world/kitFormat.ts";
import { Kit } from "../world/kitMesh.ts";
import { collideProps } from "../world/solids.ts";
import { carveGeometries, type KitModels } from "../world/testing/kitModels.ts";
import { openWorkshop } from "../world/workshop.ts";
import { KINDS } from "./catalog.ts";
import { findLean, type LeaningWorld } from "./leaning.ts";
import { outlineOf } from "./outline.ts";
import { matrixOf, restingAs } from "./spots.ts";
import { Surface } from "./surface.ts";

const EDGE_STEPS = 8;
const GROUNDS: Record<string, LeaningWorld["groundAt"]> = { "level ground": () => 0, "a slope": (x) => 0.1 * x };
const PROPS = [
  ...["bench", "bollard", "barrier", "lamp", "street_tree", "oak_a", "linden", "fence", "hedge", "mailbox", "litter_bin", "bus_stop", "traffic_light"],
  ...["poster_column", "parasol", "picnic_table", "stall_fruit", "food_truck", "car_taxi", "fountain", "shelf_books", "till_counter", "record_bin", "arcade_row"],
];
const bicycle = KINDS.bicycle!;
let kit: Kit;
let models: KitModels;
let parts: SolidParts;

beforeAll(() => {
  stubBrowser();
  kit = new Kit(openWorkshop("town"));
  models = carveGeometries();
  parts = extractSolidParts(models);
}, 120_000);
afterAll(() => {
  vi.unstubAllGlobals();
});

function worldOf(root: THREE.Object3D, supports: readonly Collider[], groundAt: LeaningWorld["groundAt"]): LeaningWorld {
  root.updateMatrixWorld();
  return { colliders: supports, supports, obstacles: [], groundAt, surfaceIn: (around) => new Surface([root], around), outlineOf: (spec, way) => outlineOf(kit, spec, way) };
}

function gapToWorld(spot: Parameters<typeof matrixOf>[0], toward: THREE.Vector3, { surfaceIn }: LeaningWorld): number {
  const relief = surfaceIn(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...spot.at).setY(0.8 + spot.at[1]), new THREE.Vector3(3, 1.3, 3))).facing(toward);
  const place = matrixOf(spot);
  const [from, to] = [new THREE.Vector3(), new THREE.Vector3()];
  const { motion } = restingAs(spot, bicycle);
  let nearest = Infinity;
  for (const { asset, matrix } of bicycle.pieces(motion)) {
    const geometry = models.get(asset)!;
    const position = geometry.getAttribute("position");
    const index = geometry.index!;
    const world = place.clone().multiply(matrix!);
    for (let i = 0; i < index.count * EDGE_STEPS; i += 1) {
      const [corner, step] = [Math.floor(i / EDGE_STEPS), i % EDGE_STEPS];
      const next = corner % 3 === 2 ? corner - 2 : corner + 1;
      from.fromBufferAttribute(position, index.getX(corner)).lerp(to.fromBufferAttribute(position, index.getX(next)), step / EDGE_STEPS).multiplyScalar(KIT_UNIT).applyMatrix4(world);
      if (from.y > spot.at[1] + 0.25) nearest = Math.min(nearest, relief.distanceFrom(from.addScaledVector(toward, -0.5)) - 0.5);
    }
  }
  return nearest;
}

describe("a leaning bicycle", () => {
  it.each(Object.entries(GROUNDS))("really touches what it leans on, with both wheels on %s", (_ground, groundAt) => {
    const gaps: number[] = [];
    for (const asset of PROPS) {
      const placement = { asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1 };
      const supports = collideProps([placement]);
      const world = worldOf(standProp(placement, parts), supports, groundAt);
      const tallest = supports.reduce((best, other) => (other.top > best.top ? other : best));
      const away = Math.hypot(tallest.halfW, tallest.halfH) + tallest.round + 0.5 / WORLD_SCALE;
      for (const angle of [0.3, 3.5]) {
        const wish = { x: (tallest.x + Math.sin(angle) * away) * WORLD_SCALE, z: (tallest.y + Math.cos(angle) * away) * WORLD_SCALE, yaw: angle * 2 };
        const spot = findLean(bicycle, wish, world);
        if (!spot) continue;
        const { roll } = restingAs(spot, bicycle);
        const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(...spot.turn));
        const toward = new THREE.Vector3(facing.z, 0, -facing.x).normalize().multiplyScalar(-Math.sign(roll));
        gaps.push(gapToWorld(spot, toward, world));
        for (const wheel of [0.56, -0.53]) {
          const [x, z] = [spot.at[0] + facing.x * wheel, spot.at[2] + facing.z * wheel];
          expect(Math.abs(spot.at[1] + facing.y * wheel - groundAt(x, z))).toBeLessThan(0.04);
        }
      }
    }
    expect(gaps.length).toBeGreaterThan(PROPS.length);
    const misses = gaps.map(Math.abs).toSorted((a, b) => a - b);
    expect(Math.min(...gaps)).toBeGreaterThan(-0.04);
    expect(misses[Math.floor(misses.length / 2)]).toBeLessThan(0.003);
    expect(misses[Math.floor(misses.length * 0.85)]).toBeLessThan(0.015);
  }, 60_000);

  it.each(Object.entries(KINDS).filter(([, { use }]) => use.type === "play"))("is a rule for any thing: %s stands on its tail, touches the wall with its back and shows its face", (_kind, spec) => {
    for (const angle of [0, 0.7, 2.5, -1.9]) {
      const outwards = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
      const wall = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 0.2).translate(0, 1.5, -0.1));
      wall.rotation.y = angle;
      const support = createCollider((-0.1 * outwards.x) / WORLD_SCALE, (-0.1 * outwards.z) / WORLD_SCALE, 3 / WORLD_SCALE, 0.1 / WORLD_SCALE, 3, angle);
      const world = worldOf(wall, [support], () => 0);
      const spot = findLean(spec, { x: outwards.x * 0.6, z: outwards.z * 0.6, yaw: angle + Math.PI }, world)!;
      const place = matrixOf(spot);
      const corners = spec.pieces(restingAs(spot, spec).motion).flatMap(({ asset, matrix }) => {
        const position = models.get(asset)!.getAttribute("position");
        return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i).multiplyScalar(KIT_UNIT).applyMatrix4(matrix!).applyMatrix4(place));
      });
      expect(Math.abs(Math.min(...corners.map((corner) => corner.dot(outwards))))).toBeLessThan(0.004);
      expect(Math.abs(Math.min(...corners.map(({ y }) => y)))).toBeLessThan(0.015);
      expect(new THREE.Vector3(0, 1, 0).transformDirection(place).dot(outwards)).toBeGreaterThan(0.95);
    }
  });

  it("leaves the open field alone", () => {
    expect(findLean(bicycle, { x: 0, z: 0, yaw: 0 }, worldOf(new THREE.Group(), [], () => 0))).toBeNull();
  });
});
