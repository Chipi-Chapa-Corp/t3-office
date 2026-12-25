import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { ACROSS_RECIPES, FLORA_RECIPES } from "./flora.ts";
import { KitBatch } from "./kitBatch.ts";
import { ACROSS_SUFFIX, joinKits, packModel } from "./kitFormat.ts";
import { Kit, KitMesh } from "./kitMesh.ts";
import { carveGeometries, type KitModels } from "./testing/kitModels.ts";
import { openOnApproach, openWorkshop, packModels } from "./workshop.ts";

const ASSETS = ["till_counter", "door_timber", "oak_a", "oak_a#mid", "oak_a#far"];
const placements = ASSETS.map((asset, i) => ({ asset, x: i * 3, y: 0, z: 0, rotY: 0, scale: 1 }));
let kit: Kit;
let models: KitModels;

beforeAll(() => {
  models = carveGeometries();
  const [name, geometry] = ["pebble", { position: new Int16Array([0, 0, 0, 0, 9, 0, 0, 0, 0, 9, 0, 0]), normal: new Int8Array(12), tone: new Uint8Array(12), index: new Uint16Array([0, 1, 2]) }] as const;
  kit = new Kit(joinKits([packModel(name, geometry), packModel("oak_a", FLORA_RECIPES.oak_a!()), openOnApproach(["till_counter"]), openWorkshop("town")]));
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

it.each(Object.entries(ACROSS_RECIPES))("draws a %s with less than half the corners from across the room", (name, build) => {
  const own = new Kit(joinKits([packModel(name, FLORA_RECIPES[name as keyof typeof ACROSS_RECIPES]()), packModel(name + ACROSS_SUFFIX, build())]));
  const batch = new KitBatch(own, [{ asset: name, x: 0, y: 0, z: 0, rotY: 0, scale: 1 }], "shop");
  const [mesh] = meshesOf(batch) as [KitMesh];
  const cornersFrom = (distance: number) => {
    batch.refine(new THREE.Vector3(distance, 0, 0));
    return mesh.getGeometryRangeAt(mesh.getGeometryIdAt(0))!.count;
  };
  const beside = cornersFrom(1);
  expect(cornersFrom(12)).toBeLessThan(beside / 2);
  expect(cornersFrom(2)).toBe(beside);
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

describe("a kit that grows", () => {
  const EYE = new THREE.Vector3();
  const stand = (asset: string, x: number) => ({ asset, x, y: 0, z: 0, rotY: 0, scale: 1 });
  const cornersOf = (mesh: KitMesh, i: number) => {
    const { start, count } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(i))!;
    const [spots, index] = [mesh.geometry.getAttribute("position"), mesh.geometry.getIndex()!];
    return Array.from({ length: count }, (_, k) => new THREE.Vector3().fromBufferAttribute(spots, index.getX(start + k)).toArray());
  };
  const carvedAs = (asset: string) => {
    const model = models.get(asset)!;
    return Array.from(model.getIndex()!.array, (corner) => new THREE.Vector3().fromBufferAttribute(model.getAttribute("position"), corner).toArray());
  };
  function open(): { readonly small: Kit; readonly orders: (readonly string[])[]; readonly deliver: () => Promise<void> } {
    const orders: (readonly string[])[] = [];
    const small = new Kit(joinKits(packModels([["bench", FLORA_RECIPES.oak_a!()]])), async (names) => {
      orders.push(names);
      return openOnApproach(names);
    });
    const deliver = async () => {
      small.serve(EYE);
      await new Promise((done) => setTimeout(done));
      small.serve(EYE);
    };
    return { small, orders, deliver };
  }

  it("orders what is missing near the visitor, nearest first, and leaves the far away alone", async () => {
    const { small, orders, deliver } = open();
    const batch = new KitBatch(small, [stand("till_counter", 40), stand("sofa_set", 10), stand("drum_kit", 500)], "shop");
    await deliver();
    await deliver();
    expect(orders[0]).toEqual(["sofa_set", "till_counter"]);
    expect(batch.isServed).toBe(false);
  });

  it("draws nothing in an empty place, then the model exactly as carved, and leaves the others as they were", async () => {
    const { small, deliver } = open();
    const [mesh] = meshesOf(new KitBatch(small, [stand("bench", 1), stand("till_counter", 2), stand("popper", 3)], "shop")) as [KitMesh];
    const bench = cornersOf(mesh, 0);
    expect(cornersOf(mesh, 1)).toEqual([]);
    await deliver();
    expect(cornersOf(mesh, 0)).toEqual(bench);
    expect(cornersOf(mesh, 1)).toEqual(carvedAs("till_counter"));
    expect(cornersOf(mesh, 2)).toEqual(carvedAs("popper"));
    expect(small.idOf("popper#spent")).toBeDefined();
  });

  it("knows the shape of what came late and of what had to move for it", async () => {
    const { small, deliver } = open();
    new KitBatch(small, [stand("till_counter", 2)], "shop");
    const bench = small.trianglesOf("bench");
    await deliver();
    expect(small.trianglesOf("bench")).toEqual(bench);
    expect(small.trianglesOf("till_counter")).toEqual(kit.trianglesOf("till_counter"));
  });

  it("uses the room it was given before it moves to a larger place", async () => {
    const carve = async (names: readonly string[]) => openOnApproach(names);
    const roomy = new Kit(joinKits(packModels([["bench", FLORA_RECIPES.oak_a!()]]), 50), carve);
    const { array } = roomy.geometry.getAttribute("position");
    const [mesh] = meshesOf(new KitBatch(roomy, [stand("till_counter", 2)], "shop")) as [KitMesh];
    roomy.serve(EYE);
    await new Promise((done) => setTimeout(done));
    roomy.serve(EYE);
    expect(roomy.geometry.getAttribute("position").array).toBe(array);
    expect(cornersOf(mesh, 0)).toEqual(carvedAs("till_counter"));
  });

  it("keeps the old shape of a model until the new one is there", async () => {
    const { small, deliver } = open();
    const batch = new KitBatch(small, [stand("claw_open", 2)], "shop");
    await deliver();
    const [mesh] = meshesOf(batch) as [KitMesh];
    batch.reshape(0, "claw_shut");
    expect(cornersOf(mesh, 0)).toEqual(carvedAs("claw_open"));
    await deliver();
    expect(cornersOf(mesh, 0)).toEqual(carvedAs("claw_shut"));
  });

  it("knows when something right beside the visitor is still missing", async () => {
    const { small, deliver } = open();
    new KitBatch(small, [stand("till_counter", 2), stand("sofa_set", 60)], "shop");
    small.serve(EYE);
    expect(small.isShort).toBe(true);
    await deliver();
    expect(small.isShort).toBe(false);
  });

  it("brings a single good together with its shelf, and says so when nobody carves a model", () => {
    const [good] = openOnApproach(["bucket_daisies"]).models.filter(({ name }) => name.includes("#"));
    expect(openOnApproach([good!.name]).models.map(({ name }) => name)).toContain("bucket_daisies");
    expect(() => openOnApproach(["flower_steps", "no_such_model"])).toThrow("no_such_model");
  });
});
