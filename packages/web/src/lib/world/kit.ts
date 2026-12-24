import type { RaisedBlock } from "./architecture.ts";
import builderUrl from "./builder.worker.ts?worker&url";
import type { BuildOrder, RaisedTown, TownOrder } from "./buildOrder.ts";
import type { PackedKit } from "./kitFormat.ts";
import { Kit } from "./kitMesh.ts";
import { openParcel, type Parcel } from "./parcel.ts";
import { takeFromShelf } from "./shelf.ts";
import type { ThinKit } from "./thinKit.ts";
import { kit as kitUrl } from "./worldKit.ts?baked";

const LABELS = import.meta.env.PROD ? { kit: `${builderUrl}?kit&${kitUrl}`, town: `${builderUrl}?town` } : { kit: null, town: null };

let kit: Promise<Kit> | null = null;
let keptTown: Promise<Parcel<RaisedTown> | null> = Promise.resolve(null);
let builder: Worker | null = null;

function callBuilder(): Worker {
  builder ??= new Worker(builderUrl, { type: "module" });
  return builder;
}

function build<Goods>(order: BuildOrder, supplies: readonly Transferable[]): Promise<Parcel<Goods>> {
  const { port1, port2 } = new MessageChannel();
  return new Promise((resolve, reject) => {
    port1.onmessage = ({ data }: MessageEvent<Parcel<Goods>>) => resolve(data);
    callBuilder().addEventListener("error", ({ message }) => reject(new Error(`The world was not built: ${message}`)), { once: true });
    callBuilder().postMessage(order, [port2, ...supplies]);
  });
}

async function findKept<T>(label: string | null): Promise<Parcel<T> | null> {
  return label ? takeFromShelf(label) : null;
}

async function deliverKit(): Promise<Parcel<PackedKit>> {
  callBuilder();
  const response = await fetch(kitUrl);
  if (!response.ok) throw new Error(`The world was not delivered: ${response.status}`);
  const delivery: Parcel<ThinKit> = await response.arrayBuffer();
  return build({ kind: "kit", delivery, label: LABELS.kit }, [delivery]);
}

async function assemble(): Promise<Kit> {
  keptTown = findKept(LABELS.town);
  const kept = await findKept<PackedKit>(LABELS.kit);
  return new Kit(openParcel(kept ?? (await deliverKit())));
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
  return openParcel(await build<RaisedTown>({ kind: "town", order, label: LABELS.town }, [])).blocks;
}
