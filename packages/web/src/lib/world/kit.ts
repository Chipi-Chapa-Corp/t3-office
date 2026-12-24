import type { RaisedBlock } from "./architecture.ts";
import builderUrl from "./builder.worker.ts?worker&url";
import type { BuildOrder, RaisedTown, TownOrder } from "./buildOrder.ts";
import type { PackedKit } from "./kitFormat.ts";
import { Kit } from "./kitMesh.ts";
import { openParcel, type Parcel } from "./parcel.ts";
import { takeFromShelf } from "./shelf.ts";
import kitUrl from "./worldKit.ts?carved";

const TOWN_LABEL = import.meta.env.PROD ? `${builderUrl}?town` : null;

let kit: Promise<Kit> | null = null;
let keptTown: Promise<Parcel<RaisedTown> | null> = Promise.resolve(null);
let builder: Worker | null = null;

function callBuilder(): Worker {
  builder ??= new Worker(builderUrl, { type: "module" });
  return builder;
}

function build<Goods>(order: BuildOrder, supplies: readonly Transferable[]): Promise<Goods> {
  const { port1, port2 } = new MessageChannel();
  return new Promise((resolve, reject) => {
    port1.onmessage = ({ data }: MessageEvent<Goods>) => resolve(data);
    callBuilder().addEventListener("error", ({ message }) => reject(new Error(`The world was not built: ${message}`)), { once: true });
    callBuilder().postMessage(order, [port2, ...supplies]);
  });
}

async function fetchKit(): Promise<Kit> {
  callBuilder();
  keptTown = TOWN_LABEL ? takeFromShelf(TOWN_LABEL) : Promise.resolve(null);
  const response = await fetch(kitUrl);
  if (!response.ok) throw new Error(`The world was not delivered: ${response.status}`);
  const delivery = await response.arrayBuffer();
  return new Kit(await build<PackedKit>({ kind: "kit", delivery }, [delivery]));
}

export function orderKit(): Promise<Kit> {
  kit ??= fetchKit().catch((failure: unknown) => {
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
  return openParcel(await build<Parcel<RaisedTown>>({ kind: "town", order, label: TOWN_LABEL }, [])).blocks;
}
