import type { Address } from "../../plan.ts";
import type { HousePlan } from "../housePlan.ts";
import { SOUTH_STREET_63 } from "./southStreet63.generated.ts";

export type Tenants = Readonly<Record<string, string>>;

export const HOUSES: Readonly<Record<Address, { readonly plan: HousePlan; readonly tenants: Tenants }>> = {
  south_street_63: { plan: SOUTH_STREET_63, tenants: { "1b": "tram_driver", "2b": "synth_builder" } },
};
