import type { SolidShape } from "@t3-office/protocol";
import { orderTextures } from "../world/kit.ts";
import { Kit } from "../world/kitMesh.ts";
import { openParcel, type Parcel } from "../world/parcel.ts";
import type { Venue, VenuePack } from "./venue.ts";

const VENUES = import.meta.glob<{ readonly default: Venue }>("./*/venue.ts");
const PACKS = import.meta.glob<string>("./*/models.ts", { query: "?pack", import: "default", eager: true });
const RETRY_AFTER = 15_000;

export interface OpenVenue {
  readonly venue: Venue;
  readonly kit: Kit;
  readonly solids: Readonly<Record<string, readonly SolidShape[]>>;
}

async function fetchVenue(name: string): Promise<VenuePack & Pick<OpenVenue, "venue">> {
  const [{ default: venue }, response] = await Promise.all([VENUES[`./${name}/venue.ts`]!(), fetch(PACKS[`./${name}/models.ts`]!)]);
  if (!response.ok) throw new Error(`The venue ${name} answered ${response.status}`);
  return { venue, ...openParcel<VenuePack>((await response.arrayBuffer()) as Parcel<VenuePack>) };
}

export class VenuePackage {
  #delivered: Awaited<ReturnType<typeof fetchVenue>> | null = null;
  #opened: OpenVenue | null = null;
  #failedAt = Infinity;

  constructor(name: string) {
    orderTextures();
    void fetchVenue(name).then(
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
    const { venue, kit, solids } = this.#delivered;
    this.#opened = { venue, kit: new Kit(kit), solids };
    return true;
  }

  dispose(): void {
    this.#opened?.kit.geometry.dispose();
  }
}
