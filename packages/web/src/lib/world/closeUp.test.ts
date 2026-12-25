import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { lookOfPot, namePot } from "../venues/pottery/making.ts";
import { formOf } from "../venues/pottery/potter.ts";
import { KitBatch } from "./kitBatch.ts";
import { joinKits, nearOf, type PackedGeometry } from "./kitFormat.ts";
import { Kit, KitMesh } from "./kitMesh.ts";
import { CARVED_ON_APPROACH, carveNear, carveOnApproach, FOR_AFAR, openOnApproach, packModels, WORKSHOPS } from "./workshop.ts";

const HEAVIEST = 25_000;
const HERE = new THREE.Vector3();
const FAR_OFF = new THREE.Vector3(30, 0, 0);
let sketched: ReadonlyMap<string, PackedGeometry>;
let near: ReadonlyMap<string, PackedGeometry>;

beforeAll(() => {
  sketched = new Map([...WORKSHOPS.town(), ...carveOnApproach([...CARVED_ON_APPROACH])].filter(([name, { isSketch }]) => isSketch && !FOR_AFAR.some((suffix) => name.endsWith(suffix))));
  near = new Map(carveNear([...sketched.keys()]));
}, 60_000);

describe("a model seen from close by", () => {
  it("holds the same goods as its sketch, in the same order and close to the same place", () => {
    for (const [name, { goods = [] }] of sketched) {
      const fine = near.get(nearOf(name))!.goods ?? [];
      expect(fine.map(({ kind }) => kind), name).toEqual(goods.map(({ kind }) => kind));
      goods.forEach(({ foot }, i) => expect(new THREE.Vector3(...foot).distanceTo(new THREE.Vector3(...fine[i]!.foot)), `${name} ${i}`).toBeLessThan(0.06));
    }
  });

  it("stays light enough to stand in a room full of others", () => {
    for (const [name, { position }] of near) expect(position.length / 4, name).toBeLessThan(HEAVIEST);
  });
});

async function standBefore(asset: string) {
  const kit = new Kit(joinKits(packModels(carveOnApproach([asset]))), async (names) => openOnApproach(names));
  const batch = new KitBatch(kit, [{ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1 }], "shop");
  const mesh = batch.root.children.find((part) => part instanceof KitMesh)!;
  const look = async (eye: THREE.Vector3) => {
    kit.serve(eye);
    await new Promise((done) => setTimeout(done));
    kit.serve(eye);
  };
  const cornersDrawn = () => {
    mesh.onBeforeRender({} as THREE.WebGLRenderer, new THREE.Scene(), eyeCamera);
    return Array.from({ length: mesh._multiDrawCount }, (_, i) => mesh._multiDrawCounts[i]!).reduce((sum, count) => sum + count, 0);
  };
  return { kit, batch, mesh, look, cornersDrawn };
}

const eyeCamera = new THREE.PerspectiveCamera(90, 1, 0.1, 100);
eyeCamera.position.set(0, 1, 6);
eyeCamera.updateMatrixWorld();

describe("a model somebody walks up to", () => {
  it("is drawn in detail only while somebody is near", async () => {
    const { kit, mesh, look } = await standBefore("shelf_books");
    await look(FAR_OFF);
    expect(mesh.getGeometryIdAt(0)).toBe(kit.idOf("shelf_books"));
    expect(kit.idOf("shelf_books#near")).toBeUndefined();
    await look(HERE);
    expect(mesh.getGeometryIdAt(0)).toBe(kit.idOf("shelf_books#near"));
    await look(FAR_OFF);
    expect(mesh.getGeometryIdAt(0)).toBe(kit.idOf("shelf_books"));
  });

  it("stays as it is when it was carved in full from the start, like a pot from the wheel", async () => {
    const { asset } = lookOfPot(namePot(formOf(2), 7), [], 0);
    const { kit, batch, mesh, look } = await standBefore(asset);
    await look(HERE);
    expect(batch.isServed).toBe(true);
    expect(mesh.getGeometryIdAt(0)).toBe(kit.idOf(asset));
  });

  it("keeps the place of a taken book empty in both cuts", async () => {
    const { kit, batch, look, cornersDrawn } = await standBefore("shelf_books");
    const [first] = kit.goodsOf("shelf_books");
    batch.leaveOut(0, [first!]);
    const whole = (name: string) => kit.modelOf(name).count;
    expect(cornersDrawn()).toBe(whole("shelf_books") - first!.count);
    await look(HERE);
    expect(cornersDrawn()).toBe(whole("shelf_books#near") - kit.goodsOf("shelf_books#near")[0]!.count);
    batch.leaveOut(0, []);
    expect(cornersDrawn()).toBe(whole("shelf_books#near"));
    batch.leaveOut(0, [first!]);
    await look(FAR_OFF);
    expect(cornersDrawn()).toBe(whole("shelf_books") - first!.count);
  });
});
