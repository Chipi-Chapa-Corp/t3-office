import type { FurnitureKind } from "@t3-office/protocol";

const OFFICE_MODELS = [
  "agent-claude",
  "agent-codex",
  "agent-gemini",
  "agent-generic",
  "desk",
  "monitor",
  "ergo-chair",
  "furniture/mop_bucket",
  "janitor/bed",
  "janitor/nightstand",
  "janitor/supply_shelf",
  "janitor/mop_held",
  "janitor/janitor_cap",
] as const;

const FURNITURE_KINDS = [
  "sofa",
  "armchair",
  "beanbag",
  "lounge_bench",
  "meeting_table",
  "coffee_table",
  "bookshelf",
  "plant",
  "espresso_bar",
  "arcade",
  "slot_machine",
  "floor_lamp",
  "table_lamp",
  "neon_sign",
  "jukebox",
  "whiteboard",
  "ping_pong",
  "aquarium",
  "fireplace",
  "chess_table",
  "vending_machine",
  "synth_station",
] as const satisfies readonly FurnitureKind[];

export type ModelKey = (typeof OFFICE_MODELS)[number] | `furniture/${FurnitureKind}` | "exterior/robot_cab" | "exterior/robot_bus";

export const MODEL_PACKS = {
  office: OFFICE_MODELS,
  furniture: ["exterior/robot_cab", "exterior/robot_bus", ...FURNITURE_KINDS.map((kind) => `furniture/${kind}` as const)],
} as const satisfies Readonly<Record<string, readonly ModelKey[]>>;

export type PackName = keyof typeof MODEL_PACKS;

const packs = Object.entries(MODEL_PACKS) as readonly (readonly [PackName, readonly ModelKey[]])[];
const packByModel: ReadonlyMap<ModelKey, PackName> = new Map(packs.flatMap(([pack, keys]) => keys.map((key) => [key, pack] as const)));

export function packHolding(key: ModelKey): PackName | null {
  return packByModel.get(key) ?? null;
}
