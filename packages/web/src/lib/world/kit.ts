import * as THREE from "three";
import { LEVEL_SUFFIXES, type PackedGeometry, type PackedKit } from "./kitFormat.ts";
import type { Workshop } from "./workshop.ts";

export type Kit = ReadonlyMap<string, THREE.BufferGeometry>;

let delivery: Promise<Kit> | null = null;

function wrap({ position, normal, tone, index }: PackedGeometry): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 4, true));
  geometry.setAttribute("facing", new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute("tone", new THREE.BufferAttribute(tone, 4, true));
  return geometry.setIndex(new THREE.BufferAttribute(index, 1));
}

export function unpackKit(packed: PackedKit): Kit {
  return new Map(
    [...packed].flatMap(([name, model]) => [
      [name, wrap(model)] as const,
      ...(model.levels ?? []).map(({ vertices, corners }, i) => {
        const [position, normal, tone] = [model.position.subarray(0, vertices * 4), model.normal.subarray(0, vertices * 4), model.tone.subarray(0, vertices * 4)];
        return [name + LEVEL_SUFFIXES[i], wrap({ position, normal, tone, index: model.index.subarray(0, corners) })] as const;
      }),
    ]),
  );
}

function hire(workshop: Workshop): Promise<PackedKit> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./carve.worker.ts", import.meta.url), { type: "module", name: workshop });
    worker.onmessage = ({ data }: MessageEvent<PackedKit>) => {
      worker.terminate();
      resolve(data);
    };
    worker.onerror = ({ message }) => reject(new Error(`The world kit was not carved: ${message}`));
  });
}

export function orderKit(): Promise<Kit> {
  delivery ??= Promise.all([hire("town"), hire("shops"), hire("fleet")]).then(
    (parts) => unpackKit(new Map(parts.flatMap((part) => [...part]))),
    (failure: unknown) => {
      delivery = null;
      throw failure;
    },
  );
  return delivery;
}
