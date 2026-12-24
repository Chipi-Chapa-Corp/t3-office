import path from "node:path";
import * as THREE from "three";
import { vi } from "vitest";
import { bakePack } from "../../../../bake/bakeModels.ts";
import { MODEL_PACKS, type ModelKey, type PackName } from "../../models/modelKeys.ts";

function createCanvasStub(): unknown {
  const context: Record<PropertyKey, unknown> = new Proxy(
    {},
    {
      get: (_target, key) => {
        if (key === "measureText") return () => ({ width: 10 });
        if (key === "createImageData" || key === "getImageData") {
          return (...size: number[]) => ({ data: new Uint8ClampedArray(size.at(-1)! * size.at(-2)! * 4) });
        }
        if (String(key).endsWith("Gradient")) return () => ({ addColorStop: () => undefined });
        return () => undefined;
      },
      set: () => true,
    },
  );
  return {
    width: 1,
    height: 1,
    style: {},
    getContext: () => context,
    addEventListener: (event: string, listener: () => void) => {
      if (event === "load") queueMicrotask(listener);
    },
    removeEventListener: () => undefined,
  };
}

export const MODELS: readonly ModelKey[] = Object.values(MODEL_PACKS).flat();

export function stubBrowser(): void {
  vi.stubGlobal("self", globalThis);
  vi.stubGlobal("document", { createElement: createCanvasStub, createElementNS: createCanvasStub });
  vi.stubGlobal("__PACK_FILES__", Object.fromEntries(Object.keys(MODEL_PACKS).map((name) => [name, `/assets/${name}-baked.bin`])));
  vi.stubGlobal("fetch", async (url: string) => {
    const pack = await bakePack(path.basename(url).split("-")[0] as PackName);
    return new Response(pack as Uint8Array<ArrayBuffer>);
  });
}

export function visibleTriangles(root: THREE.Object3D): Float32Array {
  root.updateMatrixWorld(true);
  const positions: number[] = [];
  const vertex = new THREE.Vector3();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const position = object.geometry.getAttribute("position");
    const index = object.geometry.getIndex();
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 1) {
      vertex.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(object.matrixWorld);
      positions.push(vertex.x, vertex.y, vertex.z);
    }
  });
  return Float32Array.from(positions);
}
