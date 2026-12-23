import type { FurnitureKind } from "@t3-office/protocol";
import { withBasePath } from "./appUrl.ts";

declare const __ASSET_VERSION__: string | undefined;
const ASSET_QUERY = typeof __ASSET_VERSION__ === "string" && __ASSET_VERSION__.length > 0 ? `?v=${__ASSET_VERSION__}` : "";

export function getAssetVersionQuery(): string {
  return ASSET_QUERY;
}

export type ModelKey =
  | "player"
  | "agent-claude"
  | "agent-codex"
  | "agent-gemini"
  | "agent-generic"
  | "desk"
  | "monitor"
  | "ergo-chair"
  | `furniture/${FurnitureKind}`
  | "exterior/tree_oak"
  | "exterior/tree_pine"
  | "exterior/bush"
  | "exterior/car"
  | "exterior/robot_cab"
  | "exterior/robot_bus"
  | "exterior/bench"
  | "exterior/lamp_post"
  | "exterior/fountain"
  | "exterior/pergola"
  | "exterior/planter"
  | "janitor/bed"
  | "janitor/nightstand"
  | "janitor/supply_shelf"
  | "janitor/mop_held"
  | "janitor/janitor_cap";

export const CORE_MODEL_KEYS: readonly ModelKey[] = [
  "player",
  "agent-claude",
  "agent-codex",
  "agent-gemini",
  "agent-generic",
  "desk",
  "monitor",
  "ergo-chair",
  "furniture/mop_bucket",
  "exterior/tree_oak",
  "exterior/tree_pine",
  "exterior/bush",
  "exterior/car",
  "exterior/bench",
  "exterior/lamp_post",
  "exterior/fountain",
  "exterior/pergola",
  "exterior/planter",
  "janitor/bed",
  "janitor/nightstand",
  "janitor/supply_shelf",
  "janitor/mop_held",
  "janitor/janitor_cap",
];

const startedDownloads = new Map<ModelKey, Promise<ArrayBuffer>>();

async function downloadModel(key: ModelKey): Promise<ArrayBuffer> {
  const response = await fetch(withBasePath(`/models/${key}.glb${ASSET_QUERY}`));
  if (!response.ok) throw new Error(`Model ${key} answered ${response.status}`);
  return response.arrayBuffer();
}

export function startCoreModelDownloads(): void {
  for (const key of CORE_MODEL_KEYS) {
    const download = downloadModel(key);
    download.catch(() => undefined);
    startedDownloads.set(key, download);
  }
}

export function fetchModel(key: ModelKey): Promise<ArrayBuffer> {
  const started = startedDownloads.get(key);
  startedDownloads.delete(key);
  return started ?? downloadModel(key);
}
