import { getOfficeFootprint, type OfficeLayout } from "@t3-office/protocol";
import type { RaisedBlock } from "./architecture.ts";
import { type Blueprint, drawBlueprint, outlineOf } from "./blueprint.ts";
import carverUrl from "./carve.worker.ts?worker&url";
import type { PackedKit } from "./kitFormat.ts";
import { Kit } from "./kitMesh.ts";
import type { CarveJob, CarveWork, RaisedTown, TownOrder } from "./kitOrder.ts";
import { openParcel, type Parcel } from "./parcel.ts";
import type { Footprint } from "./place.ts";
import { takeFromShelf } from "./shelf.ts";

const LABELS = import.meta.env.PROD ? { kit: `${carverUrl}?kit`, town: `${carverUrl}?town`, blueprint: `${carverUrl}?blueprint` } : { kit: null, town: null, blueprint: null };

let kit: Promise<Kit> | null = null;
let keptTown: Promise<Parcel<RaisedTown> | null> = Promise.resolve(null);
let raiser: Worker | null = null;
let awaitedOutline: string | null = null;
let blueprint: Blueprint | null = null;

function hire(): Worker {
  return new Worker(carverUrl, { type: "module" });
}

function callRaiser(): Worker {
  raiser ??= hire();
  return raiser;
}

function assign(worker: Worker, job: CarveJob, ports: readonly MessagePort[], onFailure: (failure: Error) => void): void {
  worker.addEventListener("error", ({ message }) => onFailure(new Error(`The world was not built: ${message}`)), { once: true });
  worker.postMessage(job, [...ports]);
}

function carveKit(): Promise<Parcel<PackedKit>> {
  const [desk, shops, fleet] = [new MessageChannel(), new MessageChannel(), new MessageChannel()];
  return new Promise((resolve, reject) => {
    desk.port1.onmessage = ({ data }: MessageEvent<Parcel<PackedKit>>) => resolve(data);
    assign(callRaiser(), { work: { kind: "workshop", workshop: "shops" }, label: null, isLast: false }, [shops.port1], reject);
    assign(hire(), { work: { kind: "workshop", workshop: "fleet" }, label: null, isLast: true }, [fleet.port1], reject);
    assign(hire(), { work: { kind: "kit" }, label: LABELS.kit, isLast: true }, [desk.port2, shops.port2, fleet.port2], reject);
  });
}

function askRaiser<T>(work: CarveWork, label: string | null): Promise<Parcel<T>> {
  const { port1, port2 } = new MessageChannel();
  return new Promise((resolve, reject) => {
    port1.onmessage = ({ data }: MessageEvent<Parcel<T>>) => resolve(data);
    assign(callRaiser(), { work, label, isLast: false }, [port2], reject);
  });
}

async function findKept<T>(label: string | null): Promise<Parcel<T> | null> {
  return label ? takeFromShelf(label) : null;
}

async function assemble(): Promise<Kit> {
  keptTown = findKept(LABELS.town);
  const kept = await findKept<PackedKit>(LABELS.kit);
  return new Kit(openParcel(kept ?? (await carveKit())));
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
  return openParcel(await askRaiser<RaisedTown>({ kind: "town", order }, LABELS.town)).blocks;
}

export async function orderBlueprint(layout: OfficeLayout): Promise<void> {
  const footprint = getOfficeFootprint(layout);
  const outline = outlineOf(layout, footprint);
  if (outline === awaitedOutline) return;
  awaitedOutline = outline;
  const parcel = await findKept<Blueprint>(LABELS.blueprint);
  const kept = parcel && openParcel(parcel);
  const drawn = kept?.outline === outline ? kept : openParcel(await askRaiser<Blueprint>({ kind: "blueprint", layout, footprint }, LABELS.blueprint));
  if (outline === awaitedOutline) blueprint = drawn;
}

export function takeBlueprint(layout: OfficeLayout, footprint: Footprint): Blueprint {
  return blueprint?.outline === outlineOf(layout, footprint) ? blueprint : drawBlueprint(layout, footprint);
}
