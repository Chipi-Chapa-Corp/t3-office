import { raiseBuildings } from "./architecture.ts";
import { drawBlueprint } from "./blueprint.ts";
import { joinKits, type PackedKit } from "./kitFormat.ts";
import type { CarveJob, CarveWork, RaisedTown, Rehearsal, TownOrder } from "./kitOrder.ts";
import { unpackSheet } from "./patterns/patternPack.ts";
import { type Painted, type SheetName, SHEETS } from "./patterns/sheet.ts";
import { openParcel, type Parcel, wrapParcel } from "./parcel.ts";
import { putOnShelf } from "./shelf.ts";
import type { StreetPlan } from "./streets/streets.ts";
import { rehearseTraffic } from "./streets/trafficPlan.ts";
import { openOnApproach, openWorkshop, packModels, WORKSHOPS } from "./workshop.ts";

const ROOM_TO_GROW = 1.6;

function receive(helper: MessagePort): Promise<PackedKit> {
  return new Promise((resolve) => {
    helper.onmessage = ({ data }: MessageEvent<Parcel<PackedKit>>) => resolve(openParcel(data));
  });
}

async function carveKit(helpers: readonly MessagePort[]): Promise<PackedKit> {
  const helped = helpers.map(receive);
  const own = packModels(WORKSHOPS.town());
  return joinKits([...own, ...(await Promise.all(helped))], ROOM_TO_GROW);
}

function raiseTown(order: string): RaisedTown {
  const { buildings, groundY } = JSON.parse(order) as TownOrder;
  return { order, blocks: raiseBuildings(buildings, groundY) };
}

function rehearse(order: string): Rehearsal {
  return { order, log: rehearseTraffic(JSON.parse(order) as StreetPlan) };
}

async function fetchSheet(name: SheetName, url: string): Promise<Uint8ClampedArray<ArrayBuffer>> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The ${name} answered ${response.status}`);
  return unpackSheet(SHEETS[name], new Uint8Array(await response.arrayBuffer()));
}

async function fetchPatterns(urls: Readonly<Record<SheetName, string>>): Promise<Painted> {
  const [weaves, pictures, murals] = await Promise.all([fetchSheet("weaves", urls.weaves), fetchSheet("pictures", urls.pictures), fetchSheet("murals", urls.murals)]);
  return { weaves, pictures, murals };
}

async function carve(work: CarveWork, helpers: readonly MessagePort[]): Promise<unknown> {
  switch (work.kind) {
    case "workshop":
      return openWorkshop(work.workshop);
    case "kit":
      return carveKit(helpers);
    case "patterns":
      return fetchPatterns(work.urls);
    case "models":
      return openOnApproach(work.names);
    case "blueprint":
      return drawBlueprint(work.layout, work.footprint);
    case "town":
      return raiseTown(work.order);
    case "rehearsal":
      return rehearse(work.order);
  }
}

self.addEventListener("unhandledrejection", ({ reason }) => {
  throw reason;
});

self.addEventListener("message", async ({ data: { work, label, isLast }, ports }: MessageEvent<CarveJob>) => {
  const [desk, ...helpers] = ports as [MessagePort, ...MessagePort[]];
  const goods = await carve(work, helpers);
  const parcel = wrapParcel(goods);
  desk.postMessage(parcel, [parcel]);
  if (label) await putOnShelf(label, wrapParcel(goods)).catch(() => undefined);
  if (isLast) self.close();
});
