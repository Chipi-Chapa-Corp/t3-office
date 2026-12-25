import type { OUT } from "../../../homes/flats/outings.ts";
import type { Address } from "../../plan.ts";
import type { HousePlan } from "../housePlan.ts";
import { SECOND_HAND } from "./secondHand.generated.ts";
import { SOUTH_STREET_63 } from "./southStreet63.generated.ts";

export type Tenant = keyof typeof OUT;
export type Tenants = Readonly<Record<string, Tenant>>;

export const HOUSES: Readonly<Record<Address, { readonly plan: HousePlan; readonly tenants: Tenants }>> = {
  second_hand: { plan: SECOND_HAND, tenants: {} },
  south_street_63: { plan: SOUTH_STREET_63, tenants: { "1b": "tram_driver", "2b": "synth_builder" } },
};
