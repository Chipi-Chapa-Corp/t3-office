import type { SolidShape } from "@t3-office/protocol";
import { FLAT_PACKS, FLATS } from "../homes/flats/deliveries.ts";
import { orderTextures } from "../world/kit.ts";
import { Kit } from "../world/kitMesh.ts";
import type { Parcel } from "../world/parcel.ts";
import type { RaisedWalls, Venue, VenuePack } from "./venue.ts";
import { openVenue } from "./venuePack.ts";

const VENUES = import.meta.glob<{ readonly default: Venue }>("./*/venue.ts");
const PACKS = import.meta.glob<string>("./*/models.ts", { query: "?pack", import: "default", eager: true });
const RETRY_AFTER = 15_000;

export type Quarter = "venues" | "flats";

const QUARTERS = { venues: { recipes: VENUES, packs: PACKS }, flats: { recipes: FLATS, packs: FLAT_PACKS } } as const satisfies Readonly<Record<Quarter, unknown>>;

export interface Opened<Plan> {
  readonly plan: Plan;
  readonly kit: Kit;
  readonly solids: Readonly<Record<string, readonly SolidShape[]>>;
  readonly walls: RaisedWalls | null;
}

export interface OpenVenue extends Omit<Opened<Venue>, "plan"> {
  readonly venue: Venue;
}

async function fetchPack<Plan>(loadPlan: () => Promise<{ readonly default: Plan }>, url: string): Promise<VenuePack & { readonly plan: Plan }> {
  const [{ default: plan }, response] = await Promise.all([loadPlan(), fetch(url)]);
  if (!response.ok) throw new Error(`The pack ${url} answered ${response.status}`);
  return { plan, ...openVenue((await response.arrayBuffer()) as Parcel<VenuePack>) };
}

export class Package<Plan> {
  readonly users = new Set<object>();
  #delivered: (VenuePack & { readonly plan: Plan }) | null = null;
  #opened: Opened<Plan> | null = null;
  #failedAt = Infinity;

  constructor(loadPlan: () => Promise<{ readonly default: Plan }>, url: string) {
    orderTextures();
    void fetchPack(loadPlan, url).then(
      (delivered) => {
        this.#delivered = delivered;
      },
      () => {
        this.#failedAt = performance.now();
      },
    );
  }

  get opened(): Opened<Plan> | null {
    return this.#opened;
  }

  get isWorthRetrying(): boolean {
    return performance.now() - this.#failedAt > RETRY_AFTER;
  }

  unpack(): boolean {
    if (!this.#delivered || this.#opened) return false;
    const { plan, kit, solids, walls } = this.#delivered;
    this.#opened = { plan, kit: new Kit(kit), solids, walls };
    return true;
  }

  dispose(): void {
    this.#opened?.kit.geometry.dispose();
    [this.#delivered, this.#opened] = [null, null];
  }
}

export function orderVenue(quarter: Quarter, name: string): Package<Venue> {
  const { recipes, packs } = QUARTERS[quarter];
  return new Package(recipes[`./${name}/venue.ts`]!, packs[`./${name}/models.ts`]!);
}
