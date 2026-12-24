import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { LOOK_OPTIONS, type Look, decodeLook, encodeLook, lookOfIdentity } from "@t3-office/protocol";
import { cloneModel, loadModel } from "../modelLoader.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { wearThing } from "../things/holding.ts";
import { carveStrawHat, strawHat } from "../things/kinds/strawHat.ts";
import { carveTrafficCone, trafficCone } from "../things/kinds/trafficCone.ts";
import { KIT_UNIT } from "../world/kitFormat.ts";
import { wrapGeometry } from "../world/testing/kitModels.ts";
import { NECK_BASE, shapeBody } from "./anatomy.ts";
import { BONES, FIGURE_UNIT, Form } from "./form.ts";
import { type Hat, makeHat } from "./hats.ts";
import { unpackFigure } from "./figures.ts";
import { sewFigure } from "./sew.ts";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "./skeleton.ts";
import { JANITOR_LOOK, VAKHTER_LOOK } from "./uniforms.ts";

const HEAD = BONES.indexOf("head");
const HATS = [
  { spec: strawHat, carve: carveStrawHat().straw_hat },
  { spec: trafficCone, carve: carveTrafficCone().traffic_cone },
];

beforeAll(async () => {
  stubBrowser();
  await loadModel("janitor/janitor_cap");
});
afterAll(() => {
  vi.unstubAllGlobals();
});

function findOutside(hat: THREE.Object3D, toHat: THREE.Matrix4, look: Look, hasHat: boolean, brim: number): { readonly checked: number; readonly outside: readonly string[] } {
  hat.updateMatrixWorld(true);
  const neck = shapeBody(look).joint("head");
  const { position, skin } = sewFigure(look, hasHat);
  const middle = new THREE.Vector3(0, brim - 0.02, 0);
  const caster = new THREE.Raycaster();
  const outside: string[] = [];
  let checked = 0;
  for (let at = 0; at < position.length; at += 4) {
    if (skin[at] !== HEAD || skin[at + 1] !== HEAD) continue;
    const [x, y, z] = [0, 1, 2].map((axis) => (position[at + axis]! / 32767) * FIGURE_UNIT - neck[axis]!) as [number, number, number];
    const spot = new THREE.Vector3(x, y, z).applyMatrix4(toHat);
    if (spot.y < brim) continue;
    checked += 1;
    const reach = spot.distanceTo(middle);
    caster.set(middle, spot.clone().sub(middle).normalize());
    const cover = caster.intersectObject(hat, true).at(-1);
    if (!cover || cover.distance < reach) outside.push(`${spot.toArray().map((value) => value.toFixed(3))}: ${((cover?.distance ?? 0) - reach).toFixed(4)}`);
  }
  return { checked, outside };
}

const HAT_COLOR: Look["hatColor"] = 0x5c8468;
const BARE_LOOK: Look = { ...lookOfIdentity("somebody"), glasses: "none", facialHair: "none" };

const WORN: readonly { readonly hat: Hat; readonly hair: Look["hair"]; readonly look: Look; readonly isOnDuty: boolean }[] = [
  ...LOOK_OPTIONS.hat.flatMap((hat) => (hat === "none" ? [] : LOOK_OPTIONS.hair.map((hair) => ({ hat, hair, look: { ...BARE_LOOK, hair, hat, hatColor: HAT_COLOR }, isOnDuty: false })))),
  { hat: "service", hair: decodeLook(VAKHTER_LOOK).hair, look: decodeLook(VAKHTER_LOOK), isOnDuty: true },
];

function sewHat(hat: Hat): THREE.Mesh {
  const form = new Form(BONES);
  makeHat(form, hat, HAT_COLOR);
  const mesh = new THREE.Mesh(unpackFigure(form.build()), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld(true);
  return mesh;
}

describe("a hat covers the head and the hair", () => {
  it.each(WORN)("$hat that is part of the clothes: $hair", ({ hat, look, isOnDuty }) => {
    const mesh = sewHat(hat);
    const { position, skin, index } = sewFigure(look, false, false, isOnDuty);
    const sewn = mesh.geometry.getAttribute("position").array;
    const placeOf = (from: ArrayLike<number>, at: number) => `${from[at]},${from[at + 1]},${from[at + 2]}`;
    const ofHat = new Set(Array.from({ length: sewn.length / 4 }, (_, vertex) => placeOf(sewn, vertex * 4)));
    const middle = new THREE.Vector3(0, (NECK_BASE + 0.17) / FIGURE_UNIT, 0);
    const caster = new THREE.Raycaster();
    const spots = Array.from(new Set(index)).flatMap((vertex) => {
      const at = vertex * 4;
      const spot = new THREE.Vector3(position[at], position[at + 1], position[at + 2]).divideScalar(32767);
      return skin[at] === HEAD && skin[at + 1] === HEAD && !ofHat.has(placeOf(position, at)) && spot.y > (NECK_BASE + 0.21) / FIGURE_UNIT ? [spot] : [];
    });
    const outside = spots.filter((spot) => {
      const reach = spot.distanceTo(middle);
      caster.set(middle, spot.clone().sub(middle).normalize());
      const cover = caster.intersectObject(mesh, true).at(-1);
      return !cover || cover.distance < reach - 0.001;
    });
    expect(outside.map((spot) => spot.multiplyScalar(FIGURE_UNIT).toArray().map((value) => value.toFixed(3)).join())).toEqual([]);
  });

  it("the janitor's cap", () => {
    const { checked, outside } = findOutside(cloneModel("janitor/janitor_cap")!, new THREE.Matrix4(), decodeLook(JANITOR_LOOK), false, 0.205);
    expect(checked).toBeGreaterThan(100);
    expect(outside).toEqual([]);
  });

  const WEARERS = [...LOOK_OPTIONS.hair.map((hair) => ({ hair, height: "average" as const })), ...(["petite", "towering"] as const).map((height) => ({ hair: "afro" as const, height }))];
  it.each(HATS.flatMap((hat) => WEARERS.map((wearer) => ({ ...hat, ...wearer }))))("$spec.name somebody put on: $height, $hair", ({ spec, carve, hair, height }) => {
    const hat = new THREE.Mesh(wrapGeometry(carve().build()), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    hat.scale.setScalar(KIT_UNIT);
    const look: Look = { ...lookOfIdentity("somebody"), hair, height };
    const skeleton = createSkeleton(encodeLook(look));
    const root = new THREE.Group().add(skeleton.root);
    root.updateMatrixWorld(true);
    const worn = new THREE.Matrix4();
    if (spec.use.type !== "wear") throw new Error("a hat is for wearing");
    wearThing(bearerBodyOf(gaitBodyOf(root, skeleton), skeleton), spec.use.on, worn);
    const { checked, outside } = findOutside(hat, worn.invert().multiply(skeleton.head.matrixWorld), look, true, 0.015);
    expect(checked).toBeGreaterThan(30);
    expect(outside).toEqual([]);
  });
});
