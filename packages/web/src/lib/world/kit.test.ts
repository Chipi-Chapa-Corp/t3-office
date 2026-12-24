import * as THREE from "three";
import { beforeAll, expect, it } from "vitest";
import { FLORA_RECIPES } from "./flora.ts";
import { KitBatch } from "./kitBatch.ts";
import { joinKits, packModel } from "./kitFormat.ts";
import { Kit, KitMesh } from "./kitMesh.ts";
import { carveGeometries, type KitModels } from "./testing/kitModels.ts";
import { openWorkshop } from "./workshop.ts";

const ASSETS = ["till_counter", "door_timber", "oak_a", "oak_a#mid", "oak_a#far"];
const placements = ASSETS.map((asset, i) => ({ asset, x: i * 3, y: 0, z: 0, rotY: 0, scale: 1 }));
let kit: Kit;
let models: KitModels;

beforeAll(() => {
  models = carveGeometries();
  const [name, geometry] = ["pebble", { position: new Int16Array([0, 0, 0, 0, 9, 0, 0, 0, 0, 9, 0, 0]), normal: new Int8Array(12), tone: new Uint8Array(12), index: new Uint16Array([0, 1, 2]) }] as const;
  kit = new Kit(joinKits([packModel(name, geometry), packModel("oak_a", FLORA_RECIPES.oak_a!()), openWorkshop("shops")]));
}, 60_000);

function meshesOf(batch: KitBatch): KitMesh[] {
  return batch.root.children.filter((part) => part instanceof KitMesh);
}

it("draws every model from the same buffers, exactly as it was carved", () => {
  const [mesh] = meshesOf(new KitBatch(kit, placements, "shop")) as [KitMesh];
  const point = new THREE.Vector3();
  ASSETS.forEach((asset, i) => {
    const id = mesh.getGeometryIdAt(i);
    const model = models.get(asset)!;
    const { start, count } = mesh.getGeometryRangeAt(id)!;
    const corners = (geometry: THREE.BufferGeometry, from: number) =>
      Array.from({ length: count }, (_, k) => point.fromBufferAttribute(geometry.getAttribute("position"), geometry.getIndex()!.getX(from + k)).toArray());
    expect(count).toBe(model.getIndex()!.count);
    expect(corners(mesh.geometry, start)).toEqual(corners(model, 0));
  });
});

it("knows the size of every model without looking at its corners", () => {
  const [mesh] = meshesOf(new KitBatch(kit, placements, "shop")) as [KitMesh];
  ASSETS.forEach((asset, i) => {
    const { center, radius } = mesh.getBoundingSphereAt(mesh.getGeometryIdAt(i), new THREE.Sphere())!;
    const position = models.get(asset)!.getAttribute("position");
    const reach = Math.max(...Array.from({ length: position.count }, (_, k) => new THREE.Vector3().fromBufferAttribute(position, k).distanceTo(center)));
    expect(radius).toBeCloseTo(reach, 6);
  });
});

it("draws a plant lighter from afar and whole again up close", () => {
  const batch = new KitBatch(kit, [{ asset: "oak_a", x: 0, y: 0, z: 0, rotY: 0, scale: 1 }], "shop");
  const [mesh] = meshesOf(batch) as [KitMesh];
  batch.refine(new THREE.Vector3(1000, 0, 0));
  expect(mesh.getGeometryIdAt(0)).toBe(kit.idOf("oak_a#far"));
  batch.refine(new THREE.Vector3(1, 0, 0));
  expect(mesh.getGeometryIdAt(0)).toBe(kit.idOf("oak_a"));
});

it("keeps the shared buffers when one of several batches goes away", () => {
  const [gone, left] = [new KitBatch(kit, placements, "shop"), new KitBatch(kit, placements, "shop")];
  let isFreed = false;
  kit.geometry.addEventListener("dispose", () => {
    isFreed = true;
  });
  gone.dispose();
  expect(isFreed).toBe(false);
  expect(meshesOf(left).every(({ geometry }) => geometry === kit.geometry)).toBe(true);
});

it("puts nothing on stage for a batch without placements, because it has no colours to compile a shader with", () => {
  expect(new KitBatch(kit, [], "street").root.children).toEqual([]);
});
