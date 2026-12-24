import * as THREE from "three";
import type { RaisedBlock } from "./architecture.ts";
import type { PackedKit } from "./kitFormat.ts";
import type { Building } from "./plan.ts";
import type { Workshop } from "./workshop.ts";

export type Kit = ReadonlyMap<string, THREE.BufferGeometry>;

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

export interface TownOrder {
  readonly buildings: readonly Building[];
  readonly groundY: number;
}

interface Crew {
  readonly kit: Promise<Kit>;
  readonly builder: Worker;
}

let crew: Crew | null = null;
let lastTown: Promise<unknown> = Promise.resolve();

function hire(workshop: Workshop): Worker {
  return new Worker(new URL("./carve.worker.ts", import.meta.url), { type: "module", name: workshop });
}

function reply<T>(worker: Worker): Promise<T> {
  return new Promise((resolve, reject) => {
    worker.addEventListener("message", ({ data }: MessageEvent<T>) => resolve(data), { once: true });
    worker.addEventListener("error", ({ message }) => reject(new Error(`The world was not built: ${message}`)), { once: true });
  });
}

function assemble(): Crew {
  const [builder, ...carvers] = [hire("town"), hire("shops"), hire("fleet")] as const;
  const deliveries = [builder, ...carvers].map((worker) => reply<PackedKit>(worker));
  const kit = Promise.all(deliveries).then(
    (parts) => {
      for (const worker of carvers) worker.terminate();
      return unpackKit(new Map(parts.flatMap((part) => [...part])));
    },
    (failure: unknown) => {
      for (const worker of [builder, ...carvers]) worker.terminate();
      crew = null;
      throw failure;
    },
  );
  lastTown = deliveries[0]!;
  return { kit, builder };
}

export function orderKit(): Promise<Kit> {
  crew ??= assemble();
  return crew.kit;
}

export function orderTown(order: TownOrder): Promise<readonly RaisedBlock[]> {
  crew ??= assemble();
  const { builder } = crew;
  const town = lastTown.then(() => {
    builder.postMessage(order);
    return reply<readonly RaisedBlock[]>(builder);
  });
  lastTown = town;
  return town;
}
