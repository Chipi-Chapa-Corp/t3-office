import { buildOfficeColliders, type Collider, createCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { buildVisibleWorld, extractSolidParts, type VisibleWorld } from "../physics/testing/visibleWorld.ts";
import { KIT_UNIT } from "../world/kitFormat.ts";
import { Kit } from "../world/kitMesh.ts";
import { carveGeometries, type KitModels } from "../world/testing/kitModels.ts";
import { openWorkshop } from "../world/workshop.ts";
import { KINDS } from "./catalog.ts";
import { findLean, type LeaningWorld } from "./leaning.ts";
import { outlineOf } from "./outline.ts";
import { matrixOf, restingAs } from "./spots.ts";
import { Surface } from "./surface.ts";

const layout = createMap(3, 3);
const EDGE_STEPS = 8;
const bicycle = KINDS.bicycle!;
let kit: Kit;
let models: KitModels;
let visible: VisibleWorld;
let supports: readonly Collider[];
const indoors = buildOfficeColliders(layout, []);

beforeAll(() => {
  stubBrowser();
  kit = new Kit(openWorkshop("town"));
  models = carveGeometries();
  visible = buildVisibleWorld(layout, [], extractSolidParts(models));
  supports = visible.colliders;
}, 120_000);
afterAll(() => {
  vi.unstubAllGlobals();
});

const surfaceIn = (around: THREE.Box3) => new Surface([visible.root], around, new Set());

function worldWith(chosen: readonly Collider[]): LeaningWorld {
  return { colliders: visible.colliders, supports: chosen, obstaclesNear: () => indoors, groundAt: visible.floorYAt, surfaceIn, outlineOf: (spec, way) => outlineOf(kit, spec, way) };
}

function castAgainst(root: THREE.Object3D, around: THREE.Box3, toward: THREE.Vector3): (from: THREE.Vector3) => number {
  const cells = new Map<string, THREE.Triangle[]>();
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
        for (let v = cellOf(Math.max(around.min.y, box.min.y)); v <= cellOf(Math.min(around.max.y, box.max.y)); v += 1) cells.set(`${u},${v}`, [...(cells.get(`${u},${v}`) ?? []), triangle]);
      }
    }
  });
  const [ray, met] = [new THREE.Ray(), new THREE.Vector3()];
  return (from) => {
    ray.set(from, toward);
    const hits = (cells.get(`${cellOf(across(from))},${cellOf(from.y)}`) ?? []).filter(({ a, b, c }) => ray.intersectTriangle(a, b, c, false, met)).map(({ a, b, c }) => ray.intersectTriangle(a, b, c, false, met)!.distanceTo(from));
    return Math.min(Infinity, ...hits);
  };
}

function gapToWorld(spot: Parameters<typeof matrixOf>[0], toward: THREE.Vector3): number {
  const cast = castAgainst(visible.root, new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...spot.at).setY(0.8 + spot.at[1]), new THREE.Vector3(3, 1.3, 3)), toward);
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
  it("really touches what it leans on, with both wheels on the ground", () => {
    const heights = [0.75, 1.1, 1.6, 2.4, 9];
    const seen = new Set<Collider>();
    const gaps: number[] = [];
    for (const top of heights) {
      const chosen = supports.filter((support) => support.top >= top - 0.35 && support.top < top + 0.4 && !seen.has(support));
      for (const support of chosen.filter((_, i) => i % Math.ceil(chosen.length / 5) === 0)) {
        seen.add(support);
        const away = Math.hypot(support.halfW, support.halfH) + support.round + 0.5 / WORLD_SCALE;
        for (const angle of [0.3, 3.5]) {
          const wish = { x: (support.x + Math.sin(angle) * away) * WORLD_SCALE, z: (support.y + Math.cos(angle) * away) * WORLD_SCALE, yaw: angle * 2 };
          const spot = findLean(bicycle, wish, worldWith([support]));
          if (!spot) continue;
          const { roll } = restingAs(spot, bicycle);
          const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(...spot.turn));
          const toward = new THREE.Vector3(facing.z, 0, -facing.x).normalize().multiplyScalar(-Math.sign(roll));
          gaps.push(gapToWorld(spot, toward));
          for (const wheel of [0.56, -0.53]) {
            const [x, z] = [spot.at[0] + facing.x * wheel, spot.at[2] + facing.z * wheel];
            expect(Math.abs(spot.at[1] + facing.y * wheel - visible.floorYAt(x, z))).toBeLessThan(0.04);
          }
        }
      }
    }
    expect(gaps.length).toBeGreaterThan(15);
    if (process.env.SHOW_GAPS) console.log('NUM', gaps.length, gaps.map((g) => (g * 1000).toFixed(1)).sort((a, b) => Math.abs(+a) - Math.abs(+b)).join(' '));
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
      wall.updateMatrixWorld();
      const support = createCollider((-0.1 * outwards.x) / WORLD_SCALE, (-0.1 * outwards.z) / WORLD_SCALE, 3 / WORLD_SCALE, 0.1 / WORLD_SCALE, 3, angle);
      const world: LeaningWorld = { ...worldWith([support]), colliders: [support], obstaclesNear: () => [], groundAt: () => 0, surfaceIn: (around) => new Surface([wall], around, new Set()) };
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
    expect(findLean(bicycle, { x: 0, z: 0, yaw: 0 }, { colliders: [], supports: [], obstaclesNear: () => [], groundAt: () => 0, surfaceIn, outlineOf: () => null })).toBeNull();
  });
});
