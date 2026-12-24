import { getOfficeFootprint, type OfficeLayout } from "@t3-office/protocol";
import type { RaisedBlock } from "./architecture.ts";
import { type Blueprint, type Drafting, drawBlueprint, outlineOf } from "./blueprint.ts";
import { Crew, takeCarving } from "./carving.ts";
import type { PackedKit } from "./kitFormat.ts";
import { Kit } from "./kitMesh.ts";
import type { RaisedTown, Rehearsal, TownOrder } from "./kitOrder.ts";
import { openParcel, type Parcel } from "./parcel.ts";
import { hangPatterns, hangTextures } from "./patterns/patternTextures.ts";
import type { Painted } from "./patterns/sheet.ts";
import { onRelease } from "../releases.ts";

let kit: Promise<Kit> | null = null;
let keptTown: Promise<Parcel<RaisedTown> | null> = Promise.resolve(null);
let keptBlueprint: Promise<Blueprint | null> = Promise.resolve(null);
let blueprint: Blueprint | null = null;
let rehearsal: Promise<Rehearsal | null> = Promise.resolve(null);
let painted: Promise<Parcel<Painted>> | null = null;
let patterns: Promise<void> | null = null;
let textures: Promise<void> | null = null;
let crew = new Crew();

onRelease(() => {
  crew.dismiss();
  kit = null;
  painted = null;
  patterns = null;
  textures = null;
  keptTown = Promise.resolve(null);
  keptBlueprint = Promise.resolve(null);
  blueprint = null;
  rehearsal = Promise.resolve(null);
});

function orderTextures(): void {
  textures ??= crew.paintTextures().then(
    (parcel) => hangTextures(openParcel(parcel)),
    () => void (textures = null),
  );
}

async function carveOnApproach(names: readonly string[]): Promise<PackedKit> {
  orderTextures();
  return openParcel(await crew.carveModels(names));
}

async function assemble(): Promise<Kit> {
  const carving = takeCarving();
  crew = carving.crew;
  painted = carving.patterns;
  keptTown = carving.town;
  keptBlueprint = carving.blueprint.then((kept) => kept && openParcel(kept));
  rehearsal = carving.rehearsal.then((kept) => kept && openParcel(kept));
  return new Kit(openParcel(await carving.kit), carveOnApproach);
}

export function orderPatterns(): Promise<void> {
  patterns ??= (painted ?? crew.paintPatterns()).then((parcel) => hangPatterns(openParcel(parcel)));
  painted = null;
  return patterns;
}

export function orderKit(): Promise<Kit> {
  kit ??= assemble().catch((failure: unknown) => {
    kit = null;
    crew.dismiss();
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
  return openParcel(await crew.raiseTown(order)).blocks;
}

export async function orderBlueprint(layout: OfficeLayout): Promise<void> {
  const footprint = getOfficeFootprint(layout);
  blueprint = await keptBlueprint;
  if (blueprint?.outline === outlineOf(layout, footprint)) return;
  blueprint = openParcel(await crew.drawBlueprint({ layout, footprint }));
}

export const KEPT_DRAFTING: Drafting = {
  draw: (layout, footprint) => (blueprint?.outline === outlineOf(layout, footprint) ? blueprint : drawBlueprint(layout, footprint)),
  rehearse(streets, deliver) {
    const order = JSON.stringify(streets);
    const held = rehearsal.then(async (kept) => (kept?.order === order ? kept : openParcel(await crew.rehearse(order))));
    rehearsal = held;
    void held.then(({ log }) => deliver(log));
  },
};
