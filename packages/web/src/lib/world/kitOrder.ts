import type { RaisedBlock } from "./architecture.ts";
import type { Building } from "./plan.ts";
import type { Workshop } from "./workshop.ts";

export interface TownOrder {
  readonly buildings: readonly Building[];
  readonly groundY: number;
}

export interface RaisedTown {
  readonly order: string;
  readonly blocks: readonly RaisedBlock[];
}

export type CarveWork =
  | { readonly kind: "workshop"; readonly workshop: Workshop }
  | { readonly kind: "kit" }
  | { readonly kind: "town"; readonly order: string };

export interface CarveJob {
  readonly work: CarveWork;
  readonly label: string | null;
  readonly isLast: boolean;
}
