import type { RaisedBlock } from "./architecture.ts";
import carverUrl from "./carve.worker.ts?worker&url";
import type { PackedKit } from "./kitFormat.ts";
import { Kit } from "./kitMesh.ts";
import { type CarveJob, HELPERS, type RaisedTown, type TownOrder } from "./kitOrder.ts";
import { openParcel, type Parcel } from "./parcel.ts";
import { takeFromShelf } from "./shelf.ts";

const LABELS = import.meta.env.PROD ? { kit: `${carverUrl}?kit`, town: `${carverUrl}?town` } : { kit: null, town: null };

let kit: Promise<Kit> | null = null;
let keptTown: Promise<Parcel<RaisedTown> | null> = Promise.resolve(null);
let builder: Worker | null = null;

function hire(): Worker {
  return new Worker(carverUrl, { type: "module" });
}

function ask<T>(job: CarveJob, helpers: readonly Worker[] = []): Promise<Parcel<T>> {
  builder ??= hire();
  const worker = builder;
  const { port1, port2 } = new MessageChannel();
  return new Promise((resolve, reject) => {
    port1.onmessage = ({ data }: MessageEvent<Parcel<T>>) => resolve(data);
    for (const hand of [worker, ...helpers]) hand.addEventListener("error", ({ message }) => reject(new Error(`The world was not built: ${message}`)), { once: true });
    const lines = helpers.map((helper, i) => {
      const line = new MessageChannel();
      helper.postMessage({ kind: "workshop", workshop: HELPERS[i]! } satisfies CarveJob, [line.port1]);
      return line.port2;
    });
    worker.postMessage(job, [port2, ...lines]);
  });
}

async function findKept<T>(label: string | null): Promise<Parcel<T> | null> {
  return label ? takeFromShelf(label) : null;
}

async function assemble(): Promise<Kit> {
  keptTown = findKept(LABELS.town);
  const kept = await findKept<PackedKit>(LABELS.kit);
  return new Kit(openParcel(kept ?? (await ask<PackedKit>({ kind: "kit", label: LABELS.kit }, HELPERS.map(hire)))));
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
  return openParcel(await ask<RaisedTown>({ kind: "town", label: LABELS.town, order })).blocks;
}
