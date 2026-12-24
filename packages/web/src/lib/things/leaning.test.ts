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
import { findLean, type LeaningWorld, seekLean } from "./leaning.ts";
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
  return { colliders: supports, supports, obstaclesNear: () => [], rise: 0, groundAt, surfaceIn: (around) => new Surface([root], around, new Set()), outlineOf: (spec, way) => outlineOf(kit, spec, way) };
}

function castAgainst(root: THREE.Object3D, around: THREE.Box3, toward: THREE.Vector3): (from: THREE.Vector3) => number {
  const cells = new Map<number, THREE.Triangle[]>();
  const keyOf = (u: number, v: number) => u * 1024 + v;
  const cellOf = (value: number) => Math.floor(value / 0.12);
  const across = ({ x, z }: THREE.Vector3) => x * toward.z - z * toward.x;
  root.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh) || !new THREE.Box3().setFromObject(mesh).intersectsBox(around)) return;
    const { index, attributes: { position } } = mesh.geometry as THREE.BufferGeometry;
    const corner = (i: number) => new THREE.Vector3().fromBufferAttribute(position!, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    for (let i = 0; i < (index ?? position!).count; i += 3) {
      const triangle = new THREE.Triangle(corner(i), corner(i + 1), corner(i + 2));
      const box = new THREE.Box3().setFromPoints([triangle.a, triangle.b, triangle.c]);
      if (!box.intersectsBox(around)) continue;
      const columns = [triangle.a, triangle.b, triangle.c].map(across);
      const middle = across(around.getCenter(new THREE.Vector3()));
      for (let u = cellOf(Math.max(middle - 2.5, Math.min(...columns))); u <= cellOf(Math.min(middle + 2.5, Math.max(...columns))); u += 1) {
        for (let v = cellOf(Math.max(around.min.y, box.min.y)); v <= cellOf(Math.min(around.max.y, box.max.y)); v += 1) {
          const cell = cells.get(keyOf(u, v));
          if (cell) cell.push(triangle);
          else cells.set(keyOf(u, v), [triangle]);
        }
      }
    }
  });
  const [ray, met] = [new THREE.Ray(), new THREE.Vector3()];
  return (from) => {
    ray.set(from, toward);
    let nearest = Infinity;
    for (const { a, b, c } of cells.get(keyOf(cellOf(across(from)), cellOf(from.y))) ?? []) {
      if (ray.intersectTriangle(a, b, c, false, met)) nearest = Math.min(nearest, met.distanceTo(from));
    }
    return nearest;
  };
}

function gapToWorld(spot: Parameters<typeof matrixOf>[0], toward: THREE.Vector3, root: THREE.Object3D): number {
  const cast = castAgainst(root, new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...spot.at).setY(0.8 + spot.at[1]), new THREE.Vector3(3, 1.3, 3)), toward);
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
      if (from.y > spot.at[1] + 0.25) nearest = Math.min(nearest, cast(from.addScaledVector(toward, -0.5)) - 0.5);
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
      const root = standProp(placement, parts);
      const world = worldOf(root, supports, groundAt);
      const tallest = supports.reduce((best, other) => (other.top > best.top ? other : best));
      const away = Math.hypot(tallest.halfW, tallest.halfH) + tallest.round + 0.5 / WORLD_SCALE;
      for (const angle of [0.3, 1.9, 3.5, 5.1]) {
        const wish = { x: (tallest.x + Math.sin(angle) * away) * WORLD_SCALE, z: (tallest.y + Math.cos(angle) * away) * WORLD_SCALE, yaw: angle * 2 };
        const spot = findLean(bicycle, wish, world);
        if (!spot) continue;
        const { roll } = restingAs(spot, bicycle);
        const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(...spot.turn));
        const toward = new THREE.Vector3(facing.z, 0, -facing.x).normalize().multiplyScalar(-Math.sign(roll));
        gaps.push(gapToWorld(spot, toward, root));
        for (const wheel of [0.56, -0.53]) {
          const [x, z] = [spot.at[0] + facing.x * wheel, spot.at[2] + facing.z * wheel];
          expect(Math.abs(spot.at[1] + facing.y * wheel - groundAt(x, z))).toBeLessThan(0.04);
        }
      }
    }
    expect(gaps.length).toBeGreaterThan(PROPS.length);
    const misses = gaps.map(Math.abs).toSorted((a, b) => a - b);
    expect(Math.min(...gaps)).toBeGreaterThan(-0.01);
    expect(misses[Math.floor(misses.length / 2)]).toBeLessThan(0.003);
    expect(misses[Math.floor(misses.length * 0.85)]).toBeLessThan(0.015);
  }, 60_000);

  it("slides in to a wall that stands well behind the body it bumps into", () => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 0.2).translate(0, 1.5, -0.9));
    const support = createCollider(0, -0.1 / WORLD_SCALE, 3 / WORLD_SCALE, 0.1 / WORLD_SCALE, 3);
    const spot = findLean(bicycle, { x: 0, z: 0.6, yaw: Math.PI / 2 }, worldOf(wall, [support], () => 0))!;
    expect(Math.abs(gapToWorld(spot, new THREE.Vector3(0, 0, -1), wall))).toBeLessThan(0.003);
  });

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

  it("finds the same place when another search goes on in between", () => {
    const searches = [["bench", 0.3], ["mailbox", 1.9], ["poster_column", 3.5]].map(([asset, angle]) => {
      const placement = { asset: asset as string, x: 0, y: 0, z: 0, rotY: 0, scale: 1 };
      const supports = collideProps([placement]);
      const wish = { x: Math.sin(angle as number), z: Math.cos(angle as number), yaw: angle as number };
      return { wish, world: worldOf(standProp(placement, parts), supports, () => 0) };
    });
    const alone = searches.map(({ wish, world }) => findLean(bicycle, wish, world));
    const together = searches.map(({ wish, world }) => ({ steps: seekLean(bicycle, wish, world), found: undefined as ReturnType<typeof findLean> | undefined }));
    while (together.some(({ found }) => found === undefined)) {
      for (const search of together) {
        const step = search.found === undefined ? search.steps.next() : null;
        if (step?.done) search.found = step.value;
      }
    }
    expect(alone.filter(Boolean).length).toBeGreaterThan(1);
    expect(together.map(({ found }) => found)).toEqual(alone);
  });

  it("leaves the open field alone", () => {
    expect(findLean(bicycle, { x: 0, z: 0, yaw: 0 }, worldOf(new THREE.Group(), [], () => 0))).toBeNull();
  });
});
