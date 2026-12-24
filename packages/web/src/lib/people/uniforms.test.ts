import * as THREE from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { decodeLook } from "@t3-office/protocol";
import { cloneModel, loadModel } from "../modelLoader.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { shapeBody } from "./anatomy.ts";
import { BONES, FIGURE_UNIT } from "./form.ts";
import { sewFigure } from "./sew.ts";
import { JANITOR_LOOK } from "./uniforms.ts";

const BRIM = 0.205;

beforeAll(async () => {
  stubBrowser();
  await loadModel("janitor/janitor_cap");
});
afterAll(() => {
  vi.unstubAllGlobals();
});

it("the janitor's head fits under the cap", () => {
  const cap = cloneModel("janitor/janitor_cap")!;
  cap.updateMatrixWorld(true);
  const look = decodeLook(JANITOR_LOOK);
  const head = shapeBody(look).joint("head");
  const { position, skin } = sewFigure(look);
  const middle = new THREE.Vector3(0, BRIM - 0.03, 0);
  const caster = new THREE.Raycaster();
  let checked = 0;
  const outside: string[] = [];
  for (let at = 0; at < position.length; at += 4) {
    if (skin[at] !== BONES.indexOf("head")) continue;
    const spot = new THREE.Vector3(...[0, 1, 2].map((axis) => (position[at + axis]! / 32767) * FIGURE_UNIT - head[axis]!));
    if (spot.y < BRIM) continue;
    const reach = spot.distanceTo(middle);
    caster.set(middle, spot.clone().sub(middle).normalize());
    const cover = caster.intersectObject(cap, true).at(-1);
    if (!cover || cover.distance < reach) outside.push(`${spot.toArray().map((value) => value.toFixed(3))} ${((cover?.distance ?? 0) - reach).toFixed(4)}`);
    checked += 1;
  }
  expect(checked).toBeGreaterThan(100);
  expect(outside).toEqual([]);
});
