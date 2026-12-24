import type { RaisedBlock } from "./architecture.ts";
import type { Building } from "./plan.ts";

export interface TownOrder {
  readonly buildings: readonly Building[];
  readonly groundY: number;
}

export interface RaisedTown {
  readonly order: string;
  readonly blocks: readonly RaisedBlock[];
}

export type BuildOrder =
  | { readonly kind: "kit"; readonly delivery: ArrayBuffer }
  | { readonly kind: "town"; readonly order: string; readonly label: string | null };
