import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { animateFireplace, applyFurnitureLightState, createFurnitureMesh } from "./furniture3d.ts";
import { cloneModel } from "./modelLoader.ts";

vi.mock("./modelLoader.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("./modelLoader.ts")>(),
  cloneModel: vi.fn(),
}));

describe("fireplace", () => {
  it("keeps all three plumes rooted while moving independently", () => {
    const flames = [-0.19, 0, 0.19].map((x) => {
      const flame = new THREE.Group();
      flame.position.set(x, 0.34, 0.06);
      return flame;
    });
    const roots = flames.map((flame) => flame.position.clone());
    const heights = flames.map(() => new Set<number>());
    for (let frame = 0; frame < 180; frame++) {
      const heat = animateFireplace(flames, true, frame / 60);
      expect(heat).toBeGreaterThanOrEqual(0);
      expect(heat).toBeLessThanOrEqual(1);
      expect(new Set(flames.map((flame) => flame.rotation.z)).size).toBeGreaterThan(1);
      flames.forEach((flame, i) => {
        expect(new THREE.Vector3().setFromMatrixPosition(flame.matrixWorld)).toEqual(roots[i]);
        expect(flame.scale.y).toBeGreaterThan(0);
        heights[i]!.add(flame.scale.y);
      });
    }
    for (const samples of heights) expect(samples.size).toBeGreaterThan(1);
  });

  it("extinguishes and relights the embers, plumes and light without changing masonry", () => {
    const model = new THREE.Group();
    const ember = new THREE.MeshStandardMaterial({ name: "EmberMat", emissive: 0xff7218 });
    const stone = new THREE.MeshStandardMaterial({ name: "Basalt" });
    model.add(new THREE.Mesh(undefined, ember), new THREE.Mesh(undefined, stone));
    const flames = [0, 1, 2].map((i) => {
      const flame = new THREE.Group();
      flame.name = "Flame_" + i;
      model.add(flame);
      return flame;
    });
    vi.mocked(cloneModel).mockReturnValueOnce(model);
    const mesh = createFurnitureMesh("fireplace");
    for (const lit of [true, false, true]) {
      const heat = animateFireplace(mesh.userData.animNodes.flames, lit, 1);
      const intensity = applyFurnitureLightState(mesh, lit, 1, heat);
      expect(intensity > 0).toBe(lit);
      expect(ember.emissiveIntensity > 0).toBe(lit);
      expect(stone.emissiveIntensity).toBe(1);
      for (const flame of flames) expect(flame.visible).toBe(lit);
    }
  });
});
