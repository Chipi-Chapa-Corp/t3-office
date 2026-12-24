import type { SolidShape } from "@t3-office/protocol";
import { FLAT_PACKS, FLATS } from "../homes/flats/deliveries.ts";
import { Kit } from "../world/kitMesh.ts";
import { openParcel, type Parcel } from "../world/parcel.ts";
import type { RaisedWalls, Venue, VenuePack } from "./venue.ts";

const VENUES = import.meta.glob<{ readonly default: Venue }>("./*/venue.ts");
const PACKS = import.meta.glob<string>("./*/models.ts", { query: "?pack", import: "default", eager: true });
const RETRY_AFTER = 15_000;

export type Quarter = "venues" | "flats";

const QUARTERS = { venues: { recipes: VENUES, packs: PACKS }, flats: { recipes: FLATS, packs: FLAT_PACKS } } as const satisfies Readonly<Record<Quarter, unknown>>;

export interface OpenVenue {
  readonly venue: Venue;
  readonly kit: Kit;
  readonly solids: Readonly<Record<string, readonly SolidShape[]>>;
  readonly walls: RaisedWalls | null;
}

async function fetchVenue(quarter: Quarter, name: string): Promise<VenuePack & Pick<OpenVenue, "venue">> {
  const { recipes, packs } = QUARTERS[quarter];
  const [{ default: venue }, response] = await Promise.all([recipes[`./${name}/venue.ts`]!(), fetch(packs[`./${name}/models.ts`]!)]);
  if (!response.ok) throw new Error(`The venue ${name} answered ${response.status}`);
  return { venue, ...openParcel<VenuePack>((await response.arrayBuffer()) as Parcel<VenuePack>) };
}

export class VenuePackage {
  #delivered: Awaited<ReturnType<typeof fetchVenue>> | null = null;
  #opened: OpenVenue | null = null;
  #failedAt = Infinity;

  constructor(quarter: Quarter, name: string) {
    void fetchVenue(quarter, name).then(
      (delivered) => {
        this.#delivered = delivered;
      },
      () => {
        this.#failedAt = performance.now();
      },
    );
  }

  get opened(): OpenVenue | null {
    return this.#opened;
  }

  get isWorthRetrying(): boolean {
    return performance.now() - this.#failedAt > RETRY_AFTER;
  }

  unpack(): boolean {
    if (!this.#delivered || this.#opened) return false;
    const { venue, kit, solids, walls } = this.#delivered;
    this.#opened = { venue, kit: new Kit(kit), solids, walls };
    return true;
  }

  dispose(): void {
    this.#opened?.kit.geometry.dispose();
  }
}
