import * as THREE from "three";
import type { PackedKit } from "./kitFormat.ts";
import type { Workshop } from "./workshop.ts";

export type Kit = ReadonlyMap<string, THREE.BufferGeometry>;

let delivery: Promise<Kit> | null = null;

export function unpackKit(packed: PackedKit): Kit {
  return new Map(
    [...packed].map(([name, { position, normal, tone, index }]) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(position, 4, true));
      geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
      geometry.setAttribute("tone", new THREE.BufferAttribute(tone, 4, true));
      return [name, geometry.setIndex(new THREE.BufferAttribute(index, 1))];
    }),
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
