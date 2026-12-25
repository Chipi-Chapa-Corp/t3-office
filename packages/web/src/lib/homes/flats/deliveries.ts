import type { Venue } from "../../venues/venue.ts";

export const FLATS = import.meta.glob<{ readonly default: Venue }>("./*/venue.ts");
export const FLAT_PACKS = import.meta.glob<string>("./*/models.ts", { query: "?pack", import: "default", eager: true });
