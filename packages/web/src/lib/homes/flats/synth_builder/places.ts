import type { Elsewhere } from "../../../elsewhere/elsewhere.ts";

export const PLACES = import.meta.glob<{ readonly default: Elsewhere }>("./*/place.ts");
export const PLACE_PACKS = import.meta.glob<string>("./*/models.ts", { query: "?pack", import: "default", eager: true });
