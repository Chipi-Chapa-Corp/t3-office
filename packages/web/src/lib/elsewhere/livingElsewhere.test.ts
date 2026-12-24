import * as THREE from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { bakeVenue } from "../../../bake/bakeVenue.ts";
import { BenchStore } from "../benchStore.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { MODELS } from "../venues/library/wing/models.ts";
import WING from "../venues/library/wing/place.ts";
import { openVenue } from "../venues/venuePack.ts";
import { Kit } from "../world/kitMesh.ts";
import { ElsewhereStore } from "./chronicle.ts";
import type { Elsewhere } from "./elsewhere.ts";
import { LivingElsewhere, STANCE } from "./livingElsewhere.ts";

const ignore = () => undefined;
const PASSAGE = { shift: ignore, become: ignore, go: ignore, leave: ignore, wake: ignore, rest: ignore };

beforeAll(() => {
  stubBrowser();
  vi.stubGlobal("Worker", class { postMessage = ignore; });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

it("hangs a page or a sign in the place itself, not where the world begins", () => {
  const { kit, solids } = openVenue(bakeVenue(MODELS));
  const opened = { plan: WING as Elsewhere, kit: new Kit(kit), solids, walls: null };
  const store = new ElsewhereStore(ignore);
  store.hear({ type: "chronicle_opened", chronicle: { place: "wing", copy: "start", visit: 1, brief: "", deeds: [] } });
  const living = new LivingElsewhere(opened, opened, store, new BenchStore(ignore, () => 0), PASSAGE);
  const signs: THREE.Object3D[] = [];
  living.root.traverse((object) => {
    if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshBasicMaterial && object.material.map) signs.push(object);
  });
  expect(signs).not.toEqual([]);
  for (const sign of signs) expect(sign.matrixWorld.elements[12]).toBeCloseTo(STANCE.x);
});
