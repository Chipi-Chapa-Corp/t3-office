import { getOfficeFootprint, type OfficeLayout } from "@t3-office/protocol";
import type { RaisedBlock } from "./architecture.ts";
import { type Blueprint, type Drafting, drawBlueprint, outlineOf } from "./blueprint.ts";
import carverUrl from "./carve.worker.ts?worker&url";
import type { PackedKit } from "./kitFormat.ts";
import { Kit } from "./kitMesh.ts";
import type { CarveJob, RaisedTown, Rehearsal, TownOrder } from "./kitOrder.ts";
import { openParcel, type Parcel } from "./parcel.ts";
import { publicAssetUrl } from "../appUrl.ts";
import { hangPatterns, hangTextures } from "./patterns/patternTextures.ts";
import { packOf, type Painted, TEXTURE_PACK } from "./patterns/sheet.ts";
import { onRelease } from "../releases.ts";
import { takeFromShelf } from "./shelf.ts";

const LABELS = import.meta.env.PROD
  ? { kit: `${carverUrl}?kit`, town: `${carverUrl}?town`, blueprint: `${carverUrl}?blueprint`, rehearsal: `${carverUrl}?rehearsal` }
  : { kit: null, town: null, blueprint: null, rehearsal: null };

let kit: Promise<Kit> | null = null;
let keptTown: Promise<Parcel<RaisedTown> | null> = Promise.resolve(null);
let keptBlueprint: Promise<Blueprint | null> = Promise.resolve(null);
let blueprint: Blueprint | null = null;
let rehearsal: Promise<Rehearsal | null> = Promise.resolve(null);
let patterns: Promise<void> | null = null;
let textures: Promise<unknown> | null = null;
let raiser: Worker | null = null;

onRelease(() => {
  raiser?.terminate();
  raiser = null;
  kit = null;
  patterns = null;
  textures = null;
  keptTown = Promise.resolve(null);
  keptBlueprint = Promise.resolve(null);
  blueprint = null;
  rehearsal = Promise.resolve(null);
});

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
  const [desk, fleet, greenery] = [new MessageChannel(), new MessageChannel(), new MessageChannel()];
  return new Promise((resolve, reject) => {
    desk.port1.onmessage = ({ data }: MessageEvent<Parcel<PackedKit>>) => resolve(data);
    assign(hire(), { work: { kind: "workshop", workshop: "fleet" }, label: null, isLast: true }, [fleet.port1], reject);
    assign(callRaiser(), { work: { kind: "workshop", workshop: "greenery" }, label: null, isLast: false }, [greenery.port1], reject);
    assign(hire(), { work: { kind: "kit" }, label: LABELS.kit, isLast: true }, [desk.port2, fleet.port2, greenery.port2], reject);
  });
}

function ask<T>(worker: Worker, job: CarveJob): Promise<Parcel<T>> {
  const { port1, port2 } = new MessageChannel();
  return new Promise((resolve, reject) => {
    port1.onmessage = ({ data }: MessageEvent<Parcel<T>>) => resolve(data);
    assign(worker, job, [port2], reject);
  });
}

async function findKept<T>(label: string | null): Promise<Parcel<T> | null> {
  return label ? takeFromShelf(label) : null;
}

async function carveOnApproach(names: readonly string[]): Promise<PackedKit> {
  return openParcel(await ask<PackedKit>(callRaiser(), { work: { kind: "models", names }, label: null, isLast: false }));
}

async function assemble(): Promise<Kit> {
  keptTown = findKept(LABELS.town);
  keptBlueprint = findKept<Blueprint>(LABELS.blueprint).then((kept) => kept && openParcel(kept));
  rehearsal = findKept<Rehearsal>(LABELS.rehearsal).then((kept) => kept && openParcel(kept));
  const kept = await findKept<PackedKit>(LABELS.kit);
  return new Kit(openParcel(kept ?? (await carveKit())), carveOnApproach);
}

export function orderPatterns(): Promise<void> {
  patterns ??= ask<Painted>(hire(), { work: { kind: "patterns", urls: { weaves: publicAssetUrl(`/${packOf("weaves")}`), pictures: publicAssetUrl(`/${packOf("pictures")}`), murals: publicAssetUrl(`/${packOf("murals")}`) } }, label: null, isLast: true }).then((parcel) => hangPatterns(openParcel(parcel)));
  return patterns;
}

export function orderTextures(): void {
  textures ??= ask<Uint8ClampedArray<ArrayBuffer>>(hire(), { work: { kind: "textures", url: publicAssetUrl(`/${TEXTURE_PACK}`) }, label: null, isLast: true }).then(
    (parcel) => hangTextures(openParcel(parcel)),
    () => (textures = null),
  );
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
  return openParcel(await ask<RaisedTown>(callRaiser(), { work: { kind: "town", order }, label: LABELS.town, isLast: false })).blocks;
}

export async function orderBlueprint(layout: OfficeLayout): Promise<void> {
  const footprint = getOfficeFootprint(layout);
  blueprint = await keptBlueprint;
  if (blueprint?.outline === outlineOf(layout, footprint)) return;
  blueprint = openParcel(await ask<Blueprint>(callRaiser(), { work: { kind: "blueprint", layout, footprint }, label: LABELS.blueprint, isLast: false }));
}

export const KEPT_DRAFTING: Drafting = {
  draw: (layout, footprint) => (blueprint?.outline === outlineOf(layout, footprint) ? blueprint : drawBlueprint(layout, footprint)),
  rehearse(streets, deliver) {
    const order = JSON.stringify(streets);
    const held = rehearsal.then(async (kept) => (kept?.order === order ? kept : openParcel(await ask<Rehearsal>(hire(), { work: { kind: "rehearsal", order }, label: LABELS.rehearsal, isLast: true }))));
    rehearsal = held;
    void held.then(({ log }) => deliver(log));
  },
};
