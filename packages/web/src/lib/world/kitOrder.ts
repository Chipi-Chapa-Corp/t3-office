import type { RaisedBlock } from "./architecture.ts";
import type { KitTape } from "./kitTape.ts";
import type { Parcel } from "./parcel.ts";
import type { Building } from "./plan.ts";

export interface TownOrder {
  readonly buildings: readonly Building[];
  readonly groundY: number;
}

export interface RaisedTown {
  readonly order: string;
  readonly blocks: readonly RaisedBlock[];
}

export type CarveWork =
  | { readonly kind: "part"; readonly tape: Parcel<KitTape> }
  | { readonly kind: "kit"; readonly tape: Parcel<KitTape> }
  | { readonly kind: "town"; readonly order: string };

export interface CarveJob {
  readonly work: CarveWork;
  readonly label: string | null;
  readonly isLast: boolean;
}
