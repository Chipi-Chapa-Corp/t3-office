import type { RaisedBlock } from "./architecture.ts";
import type { Building } from "./plan.ts";
import type { Workshop } from "./workshop.ts";

export const HELPERS = ["shops", "fleet"] as const satisfies readonly Workshop[];

export interface TownOrder {
  readonly buildings: readonly Building[];
  readonly groundY: number;
}

export interface RaisedTown {
  readonly order: string;
  readonly blocks: readonly RaisedBlock[];
}

export type CarveJob =
  | { readonly kind: "workshop"; readonly workshop: Workshop }
  | { readonly kind: "kit"; readonly label: string | null }
  | { readonly kind: "town"; readonly label: string | null; readonly order: string };
