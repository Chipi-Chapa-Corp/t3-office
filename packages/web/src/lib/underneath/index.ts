import type { Elsewhere } from "../elsewhere/elsewhere.ts";

export const CHAPTERS = import.meta.glob<{ readonly default: Elsewhere }>("./*/place.ts");
export const CHAPTER_PACKS = import.meta.glob<string>("./*/models.ts", { query: "?pack", import: "default", eager: true });
