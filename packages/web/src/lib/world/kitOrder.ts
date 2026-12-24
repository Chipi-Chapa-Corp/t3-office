import type { RaisedBlock } from "./architecture.ts";
import type { Building } from "./plan.ts";
import type { Workshop } from "./workshop.ts";

export const BUILDER = "builder";

export interface TownOrder {
  readonly buildings: readonly Building[];
  readonly groundY: number;
}

export interface RaisedTown {
  readonly order: string;
  readonly blocks: readonly RaisedBlock[];
}

export interface CarveJob {
  readonly label: string | null;
  readonly work: { readonly workshop: Workshop } | { readonly order: string };
}
