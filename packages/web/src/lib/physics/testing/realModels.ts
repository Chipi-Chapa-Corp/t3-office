import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { vi } from "vitest";
import type { ModelKey } from "../../modelLoader.ts";

const MODELS_DIR = path.resolve(import.meta.dirname, "../../../../public/models");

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

export function listModelFiles(folder = ""): ModelKey[] {
  return readdirSync(path.join(MODELS_DIR, folder), { withFileTypes: true }).flatMap((entry) => {
    const name = path.posix.join(folder, entry.name);
    if (entry.isDirectory()) return listModelFiles(name);
    return name.endsWith(".glb") ? [name.slice(0, -".glb".length) as ModelKey] : [];
  });
}

export function stubBrowser(): void {
  vi.stubGlobal("self", globalThis);
  vi.stubGlobal("document", { createElement: createCanvasStub, createElementNS: createCanvasStub });
  vi.stubGlobal(
    "Request",
    class {
      constructor(readonly url: string) {}
    },
  );
  vi.stubGlobal("fetch", async ({ url }: { readonly url: string }) => {
    const file = readFileSync(path.join(MODELS_DIR, url.split("/models/")[1]!.split("?")[0]!));
    const arrayBuffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    return { status: 200, url, arrayBuffer: async () => arrayBuffer };
  });
}

export function visibleTriangles(root: THREE.Object3D): Float32Array {
  root.updateMatrixWorld(true);
  const positions: number[] = [];
  const vertex = new THREE.Vector3();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.isInkOutline === true) return;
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
