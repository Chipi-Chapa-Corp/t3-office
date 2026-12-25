import type { OfficeLayout } from "@t3-office/protocol";
import type { RaisedBlock } from "./architecture.ts";
import type { Footprint } from "./place.ts";
import type { SheetName } from "./patterns/sheet.ts";
import type { Building } from "./plan.ts";
import type { TrafficLog } from "./streets/trafficPlan.ts";
import type { Workshop } from "./workshop.ts";

export interface TownOrder {
  readonly buildings: readonly Building[];
  readonly groundY: number;
}

export interface RaisedTown {
  readonly order: string;
  readonly blocks: readonly RaisedBlock[];
}

export interface Rehearsal {
  readonly order: string;
  readonly log: TrafficLog;
}

export type CarveWork =
  | { readonly kind: "workshop"; readonly workshop: Workshop }
  | { readonly kind: "kit" }
  | { readonly kind: "patterns"; readonly urls: Readonly<Record<SheetName, string>> }
  | { readonly kind: "textures"; readonly url: string }
  | { readonly kind: "models"; readonly names: readonly string[] }
  | { readonly kind: "blueprint"; readonly layout: OfficeLayout; readonly footprint: Footprint }
  | { readonly kind: "town" | "rehearsal"; readonly order: string };

export interface CarveJob {
  readonly work: CarveWork;
  readonly label: string | null;
  readonly isLast: boolean;
}
