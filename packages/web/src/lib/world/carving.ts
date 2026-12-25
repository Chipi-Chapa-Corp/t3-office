import type { Blueprint } from "./blueprint.ts";
import carverUrl from "./carve.worker.ts?worker&url";
import type { PackedKit } from "./kitFormat.ts";
import type { CarveJob, CarveWork, RaisedTown, Rehearsal } from "./kitOrder.ts";
import { packFile } from "../models/packFiles.ts";
import type { Parcel } from "./parcel.ts";
import type { Painted } from "./patterns/sheet.ts";
import { takeFromShelf } from "./shelf.ts";

const LABELS = import.meta.env.PROD
  ? { kit: `${carverUrl}?kit`, town: `${carverUrl}?town`, blueprint: `${carverUrl}?blueprint`, rehearsal: `${carverUrl}?rehearsal` }
  : { kit: null, town: null, blueprint: null, rehearsal: null };

export interface Carving {
  readonly crew: Crew;
  readonly kit: Promise<Parcel<PackedKit>>;
  readonly patterns: Promise<Parcel<Painted>>;
  readonly town: Promise<Parcel<RaisedTown> | null>;
  readonly blueprint: Promise<Parcel<Blueprint> | null>;
  readonly rehearsal: Promise<Parcel<Rehearsal> | null>;
}

let earlyCarving: Carving | null = null;

function hire(): Worker {
  return new Worker(carverUrl, { type: "module" });
}

function assign(worker: Worker, job: CarveJob, ports: readonly MessagePort[], onFailure: (failure: Error) => void): void {
  worker.addEventListener("error", ({ message }) => onFailure(new Error(`The world was not built: ${message}`)), { once: true });
  worker.postMessage(job, [...ports]);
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

export class Crew {
  #raiser: Worker | null = null;

  carveKit(): Promise<Parcel<PackedKit>> {
    const [desk, fleet, greenery] = [new MessageChannel(), new MessageChannel(), new MessageChannel()];
    return new Promise((resolve, reject) => {
      desk.port1.onmessage = ({ data }: MessageEvent<Parcel<PackedKit>>) => resolve(data);
      assign(hire(), { work: { kind: "workshop", workshop: "fleet" }, label: null, isLast: true }, [fleet.port1], reject);
      assign(this.#callRaiser(), { work: { kind: "workshop", workshop: "greenery" }, label: null, isLast: false }, [greenery.port1], reject);
      assign(hire(), { work: { kind: "kit" }, label: LABELS.kit, isLast: true }, [desk.port2, fleet.port2, greenery.port2], reject);
    });
  }

  paintPatterns(): Promise<Parcel<Painted>> {
    const urls = { weaves: packFile("weaves"), pictures: packFile("pictures"), murals: packFile("murals") };
    return ask(hire(), { work: { kind: "patterns", urls }, label: null, isLast: true });
  }

  paintTextures(): Promise<Parcel<Uint8ClampedArray<ArrayBuffer>>> {
    return ask(hire(), { work: { kind: "textures", url: packFile("textures") }, label: null, isLast: true });
  }

  carveModels(names: readonly string[]): Promise<Parcel<PackedKit>> {
    return this.#raise({ kind: "models", names }, null);
  }

  raiseTown(order: string): Promise<Parcel<RaisedTown>> {
    return this.#raise({ kind: "town", order }, LABELS.town);
  }

  drawBlueprint(plan: Pick<Extract<CarveWork, { kind: "blueprint" }>, "layout" | "footprint">): Promise<Parcel<Blueprint>> {
    return this.#raise({ kind: "blueprint", ...plan }, LABELS.blueprint);
  }

  rehearse(order: string): Promise<Parcel<Rehearsal>> {
    return ask(hire(), { work: { kind: "rehearsal", order }, label: LABELS.rehearsal, isLast: true });
  }

  dismiss(): void {
    this.#raiser?.terminate();
    this.#raiser = null;
  }

  #callRaiser(): Worker {
    this.#raiser ??= hire();
    return this.#raiser;
  }

  #raise<T>(work: CarveWork, label: string | null): Promise<Parcel<T>> {
    return ask(this.#callRaiser(), { work, label, isLast: false });
  }
}

function startCarving(): Carving {
  const crew = new Crew();
  return {
    crew,
    kit: findKept<PackedKit>(LABELS.kit).then((kept) => kept ?? crew.carveKit()),
    patterns: crew.paintPatterns(),
    town: findKept(LABELS.town),
    blueprint: findKept(LABELS.blueprint),
    rehearsal: findKept(LABELS.rehearsal),
  };
}

export function carveEarly(): void {
  earlyCarving = startCarving();
  earlyCarving.kit.catch(() => undefined);
  earlyCarving.patterns.catch(() => undefined);
}

export function takeCarving(): Carving {
  const taken = earlyCarving ?? startCarving();
  earlyCarving = null;
  return taken;
}
