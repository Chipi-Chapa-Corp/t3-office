import * as THREE from "three";
import type { RaisedBlock } from "./architecture.ts";
import { LEVEL_SUFFIXES, type PackedGeometry, type PackedKit } from "./kitFormat.ts";
import type { Building } from "./plan.ts";
import type { Workshop } from "./workshop.ts";

export type Kit = ReadonlyMap<string, THREE.BufferGeometry>;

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

export interface TownOrder {
  readonly buildings: readonly Building[];
  readonly groundY: number;
}

interface Crew {
  readonly kit: Promise<Kit>;
  readonly fleet: Promise<Kit>;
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
  const builder = hire("town");
  const [shopkeeper, coachbuilder] = [hire("shops"), hire("fleet")];
  const [town, shops, cars] = [builder, shopkeeper, coachbuilder].map((worker) => reply<PackedKit>(worker)) as [Promise<PackedKit>, Promise<PackedKit>, Promise<PackedKit>];
  const giveUp = (failure: unknown): never => {
    for (const worker of [builder, shopkeeper, coachbuilder]) worker.terminate();
    crew = null;
    throw failure;
  };
  const kit = Promise.all([town, shops]).then((parts) => {
    shopkeeper.terminate();
    return unpackKit(new Map(parts.flatMap((part) => [...part])));
  }, giveUp);
  const fleet = Promise.all([cars, kit]).then(([carved, rest]) => {
    coachbuilder.terminate();
    return new Map([...rest, ...unpackKit(carved)]);
  }, giveUp);
  lastTown = town;
  return { kit, fleet, builder };
}

export function orderKit(): Promise<Kit> {
  crew ??= assemble();
  return crew.kit;
}

export function orderFleet(): Promise<Kit> {
  crew ??= assemble();
  return crew.fleet;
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
