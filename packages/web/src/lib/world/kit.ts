import * as THREE from "three";
import type { RaisedBlock } from "./architecture.ts";
import carverUrl from "./carve.worker.ts?worker&url";
import type { PackedKit } from "./kitFormat.ts";
import { BUILDER, type CarveJob, type RaisedTown, type TownOrder } from "./kitOrder.ts";
import { openParcel, type Parcel } from "./parcel.ts";
import { takeFromShelf } from "./shelf.ts";
import type { Workshop } from "./workshop.ts";

export type Kit = ReadonlyMap<string, THREE.BufferGeometry>;

export function unpackKit(packed: PackedKit): Kit {
  return new Map(
    packed.map(([name, { position, normal, tone, index, center, radius }]) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(position, 4, true));
      geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
      geometry.setAttribute("tone", new THREE.BufferAttribute(tone, 4, true));
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(...center), radius);
      return [name, geometry.setIndex(new THREE.BufferAttribute(index, 1))];
    }),
  );
}

const WORKSHOP_NAMES: readonly Workshop[] = ["town", "shops", "fleet"];

let kit: Promise<Kit> | null = null;
let keptTown: Promise<Parcel<RaisedTown> | null> = Promise.resolve(null);
let builder: Worker | null = null;

function labelOf(slot: Workshop | "raised"): string | null {
  return import.meta.env.PROD ? `${carverUrl}?${slot}` : null;
}

function hire(name: string): Worker {
  return new Worker(carverUrl, { type: "module", name });
}

function callBuilder(): Worker {
  builder ??= hire(BUILDER);
  return builder;
}

function ask<T>(worker: Worker, job: CarveJob): Promise<Parcel<T>> {
  const { port1, port2 } = new MessageChannel();
  return new Promise((resolve, reject) => {
    port1.onmessage = ({ data }: MessageEvent<Parcel<T>>) => resolve(data);
    worker.addEventListener("error", ({ message }) => reject(new Error(`The world was not built: ${message}`)), { once: true });
    worker.postMessage(job, [port2]);
  });
}

async function deliver(workshop: Workshop): Promise<PackedKit> {
  const label = labelOf(workshop);
  const kept = label && (await takeFromShelf<PackedKit>(label));
  return openParcel(kept || (await ask<PackedKit>(workshop === "town" ? callBuilder() : hire(workshop), { label, work: { workshop } })));
}

async function assemble(): Promise<Kit> {
  const label = labelOf("raised");
  if (label) keptTown = takeFromShelf(label);
  return unpackKit((await Promise.all(WORKSHOP_NAMES.map(deliver))).flat());
}

export function orderKit(): Promise<Kit> {
  kit ??= assemble().catch((failure: unknown) => {
    kit = null;
    builder?.terminate();
    builder = null;
    throw failure;
  });
  return kit;
}

export async function orderTown({ buildings, groundY }: TownOrder): Promise<readonly RaisedBlock[]> {
  const order = JSON.stringify({ buildings, groundY });
  const kept = await keptTown;
  keptTown = Promise.resolve(null);
  const town = kept && openParcel(kept);
  if (town?.order === order) return town.blocks;
  const parcel = await ask<RaisedTown>(callBuilder(), { label: labelOf("raised"), work: { order } });
  return openParcel(parcel).blocks;
}
