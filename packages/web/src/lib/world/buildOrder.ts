import type { RaisedBlock } from "./architecture.ts";
import type { Parcel } from "./parcel.ts";
import type { Building } from "./plan.ts";
import type { ThinKit } from "./thinKit.ts";

export interface TownOrder {
  readonly buildings: readonly Building[];
  readonly groundY: number;
}

export interface RaisedTown {
  readonly order: string;
  readonly blocks: readonly RaisedBlock[];
}

export type BuildOrder = { readonly label: string | null } & (
  | { readonly kind: "kit"; readonly delivery: Parcel<ThinKit> }
  | { readonly kind: "town"; readonly order: string }
);
