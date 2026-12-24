import type { RaisedBlock } from "./architecture.ts";
import carverUrl from "./carve.worker.ts?worker&url";
import type { PackedKit } from "./kitFormat.ts";
import { Kit } from "./kitMesh.ts";
import type { CarveJob, RaisedTown, TownOrder } from "./kitOrder.ts";
import type { KitTape } from "./kitTape.ts";
import { openParcel, type Parcel } from "./parcel.ts";
import { takeFromShelf } from "./shelf.ts";
import * as tapes from "./worldKit.ts?baked";

const LABELS = import.meta.env.PROD ? { kit: `${carverUrl}?kit&${Object.values(tapes).join("&")}`, town: `${carverUrl}?town` } : { kit: null, town: null };

let kit: Promise<Kit> | null = null;
let keptTown: Promise<Parcel<RaisedTown> | null> = Promise.resolve(null);
let raiser: Worker | null = null;

function hire(): Worker {
  return new Worker(carverUrl, { type: "module" });
}

function callRaiser(): Worker {
  raiser ??= hire();
  return raiser;
}

function assign(worker: Worker, job: CarveJob, supplies: readonly Transferable[], onFailure: (failure: Error) => void): void {
  worker.addEventListener("error", ({ message }) => onFailure(new Error(`The world was not built: ${message}`)), { once: true });
  worker.postMessage(job, [...supplies]);
}

async function fetchTape(url: string): Promise<Parcel<KitTape>> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The world was not delivered: ${response.status}`);
  return response.arrayBuffer();
}

function raiseKit(): Promise<Parcel<PackedKit>> {
  const [desk, shops, fleet] = [new MessageChannel(), new MessageChannel(), new MessageChannel()];
  return new Promise((resolve, reject) => {
    desk.port1.onmessage = ({ data }: MessageEvent<Parcel<PackedKit>>) => resolve(data);
    const raise = (worker: Worker, kind: "part" | "kit", url: string, { label, isLast }: Omit<CarveJob, "work">, ports: readonly MessagePort[]) =>
      fetchTape(url).then((tape) => assign(worker, { work: { kind, tape }, label, isLast }, [...ports, tape], reject), reject);
    void raise(callRaiser(), "part", tapes.shops, { label: null, isLast: false }, [shops.port1]);
    void raise(hire(), "part", tapes.fleet, { label: null, isLast: true }, [fleet.port1]);
    void raise(hire(), "kit", tapes.town, { label: LABELS.kit, isLast: true }, [desk.port2, shops.port2, fleet.port2]);
  });
}

function raiseTown(order: string): Promise<Parcel<RaisedTown>> {
  const { port1, port2 } = new MessageChannel();
  return new Promise((resolve, reject) => {
    port1.onmessage = ({ data }: MessageEvent<Parcel<RaisedTown>>) => resolve(data);
    assign(callRaiser(), { work: { kind: "town", order }, label: LABELS.town, isLast: false }, [port2], reject);
  });
}

async function findKept<T>(label: string | null): Promise<Parcel<T> | null> {
  return label ? takeFromShelf(label) : null;
}

async function assemble(): Promise<Kit> {
  keptTown = findKept(LABELS.town);
  const kept = await findKept<PackedKit>(LABELS.kit);
  return new Kit(openParcel(kept ?? (await raiseKit())));
}

export function orderKit(): Promise<Kit> {
  kit ??= assemble().catch((failure: unknown) => {
    kit = null;
    raiser?.terminate();
    raiser = null;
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
  return openParcel(await raiseTown(order)).blocks;
}
